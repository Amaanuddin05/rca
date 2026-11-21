import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiInteractionsService } from '../ai/ai-interactions.service';
import { RcaService } from '../rca/rca.service';
import { GotenbergService } from './gotenberg.service';
import { buildFooterHtml, buildReportHtml } from './report-html';

export interface ReportPdf {
  fileName: string;
  content: Buffer;
}

const FOOTER_TITLE_LENGTH = 70;

/** Builds the RCA report as HTML and has Gotenberg turn it into a PDF. */
@Injectable()
export class ReportsService {
  private readonly timeZone: string;

  constructor(
    private readonly rcaService: RcaService,
    private readonly interactions: AiInteractionsService,
    private readonly gotenberg: GotenbergService,
    config: ConfigService,
  ) {
    this.timeZone = config.getOrThrow<string>('SITE_TIME_ZONE');
  }

  get pdfEnabled(): boolean {
    return this.gotenberg.enabled;
  }

  /** `withAiReview` adds the latest AI quality check as an appendix; otherwise only the RCA. */
  async pdf(rcaId: string, withAiReview: boolean): Promise<ReportPdf> {
    const [rca, { latest }] = await Promise.all([
      this.rcaService.get(rcaId),
      withAiReview
        ? this.interactions.latestQualityCheck(rcaId)
        : Promise.resolve({ latest: null }),
    ]);
    const check = latest
      ? { checkedAt: new Date(latest.checkedAt), suggestion: latest.suggestion }
      : null;
    const title =
      rca.title.length > FOOTER_TITLE_LENGTH
        ? `${rca.title.slice(0, FOOTER_TITLE_LENGTH - 1)}…`
        : rca.title;
    const content = await this.gotenberg.htmlToPdf([
      { name: 'index.html', content: buildReportHtml(rca, check, new Date(), this.timeZone) },
      { name: 'footer.html', content: buildFooterHtml(rca.number, title) },
    ]);
    const fileName = check ? `${rca.number}-with-AI-review.pdf` : `${rca.number}.pdf`;
    return { fileName, content };
  }
}
