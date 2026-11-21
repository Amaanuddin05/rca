import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Longer than Gotenberg's own API_TIMEOUT (30s), so its error arrives first */
const REQUEST_TIMEOUT_MS = 35_000;

export interface HtmlFile {
  name: string;
  content: string;
}

/** Chromium options sent with every conversion */
export const PDF_OPTIONS: Record<string, string> = {
  paperSize: 'A4',
  marginTop: '16mm',
  marginBottom: '18mm',
  marginLeft: '15mm',
  marginRight: '15mm',
  printBackground: 'true',
};

/** Builds the multipart form for Gotenberg's HTML route. */
export function buildConversionForm(files: HtmlFile[]): FormData {
  const form = new FormData();
  for (const file of files) {
    form.append('files', new Blob([file.content], { type: 'text/html' }), file.name);
  }
  for (const [name, value] of Object.entries(PDF_OPTIONS)) {
    form.append(name, value);
  }
  return form;
}

/**
 * Converts HTML to PDF with a Gotenberg container (Chromium route,
 * https://gotenberg.dev/docs/chromium/convert-html). Turned off when
 * GOTENBERG_URL is not set.
 */
@Injectable()
export class GotenbergService {
  private readonly logger = new Logger(GotenbergService.name);
  private readonly baseUrl: string | null;

  constructor(config: ConfigService) {
    this.baseUrl = config.get<string>('GOTENBERG_URL')?.trim().replace(/\/+$/, '') || null;
    if (!this.baseUrl) {
      this.logger.log('GOTENBERG_URL is not set. PDF reports are turned off.');
    }
  }

  get enabled(): boolean {
    return this.baseUrl !== null;
  }

  /** `files` must contain index.html; footer.html is used as the page footer. */
  async htmlToPdf(files: HtmlFile[]): Promise<Buffer> {
    if (!this.baseUrl) {
      throw new ServiceUnavailableException('PDF reports are not configured.');
    }
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/forms/chromium/convert/html`, {
        method: 'POST',
        body: buildConversionForm(files),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.warn(`Gotenberg is not reachable: ${(error as Error).name}`);
      throw new ServiceUnavailableException(
        'The PDF service is not available. Start it with: docker compose up -d gotenberg',
      );
    }
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 200);
      this.logger.warn(`Gotenberg answered ${response.status}: ${detail}`);
      throw new ServiceUnavailableException('The PDF service could not create the report.');
    }
    return Buffer.from(await response.arrayBuffer());
  }
}
