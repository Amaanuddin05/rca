import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** How long a download link stays valid */
const SIGNED_URL_SECONDS = 300;

interface R2Settings {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

/**
 * Stores files in Cloudflare R2 through its S3-compatible API, as described in
 * the R2 documentation for the AWS SDK v3. The browser never gets credentials:
 * uploads go through this server and downloads use short-lived signed URLs.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client | null;
  private readonly bucket: string;

  constructor(config: ConfigService) {
    const settings = readSettings(config);
    this.bucket = settings?.bucket ?? '';
    if (!settings) {
      this.logger.log('R2 settings are not complete. Attachments are turned off.');
      this.client = null;
      return;
    }
    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${settings.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: settings.accessKeyId,
        secretAccessKey: settings.secretAccessKey,
      },
      // Send checksums only where the API requires them, as R2's docs recommend.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  get enabled(): boolean {
    return this.client !== null;
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.requireClient().send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
    );
  }

  /**
   * Deletes objects without failing the caller. The database row is the source
   * of truth, so a leftover object is logged instead of blocking the user.
   */
  async deleteQuietly(keys: string[]): Promise<void> {
    if (!this.client || keys.length === 0) {
      return;
    }
    try {
      await this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: keys.map((key) => ({ Key: key })), Quiet: true },
        }),
      );
    } catch (error) {
      this.logger.warn(
        `Could not delete ${keys.length} object(s) from R2: ${(error as Error).name}`,
      );
    }
  }

  /** Short-lived download link that shows the file in the browser under its own name */
  signedDownloadUrl(key: string, fileName: string, contentType: string): Promise<string> {
    return getSignedUrl(
      this.requireClient(),
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentType: contentType,
        ResponseContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      }),
      { expiresIn: SIGNED_URL_SECONDS },
    );
  }

  private requireClient(): S3Client {
    if (!this.client) {
      throw new ServiceUnavailableException('File storage is not configured.');
    }
    return this.client;
  }
}

function readSettings(config: ConfigService): R2Settings | null {
  const value = (name: string) => config.get<string>(name)?.trim() ?? '';
  const settings: R2Settings = {
    accountId: value('R2_ACCOUNT_ID'),
    accessKeyId: value('R2_ACCESS_KEY_ID'),
    secretAccessKey: value('R2_SECRET_ACCESS_KEY'),
    bucket: value('R2_BUCKET'),
  };
  const { accountId, accessKeyId, secretAccessKey, bucket } = settings;
  return [accountId, accessKeyId, secretAccessKey, bucket].every((part) => part.length > 0)
    ? settings
    : null;
}
