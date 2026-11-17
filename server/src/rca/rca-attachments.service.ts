import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_TYPES,
  ATTACHMENTS_PER_EVENT,
  attachmentStorageKey,
} from './attachment-rules';
import { AttachmentStatusDto, RcaDetailDto } from './dto/rca.dto';
import { RcaAccessService } from './rca-access.service';
import { RcaService } from './rca.service';

/** Evidence files on timeline events, stored in Cloudflare R2. */
@Injectable()
export class RcaAttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RcaAccessService,
    private readonly rcaService: RcaService,
    private readonly storage: StorageService,
  ) {}

  status(): AttachmentStatusDto {
    return {
      enabled: this.storage.enabled,
      maxBytes: ATTACHMENT_MAX_BYTES,
      maxPerEvent: ATTACHMENTS_PER_EVENT,
      allowedTypes: ATTACHMENT_TYPES,
    };
  }

  /**
   * Stores the file first and then the row. If the row cannot be written, the
   * stored object is removed again so the bucket has no unknown files.
   */
  async upload(rcaId: string, eventId: string, file: Express.Multer.File): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    const event = await this.prisma.timelineEvent.findFirst({
      where: { id: eventId, rcaId },
      select: { _count: { select: { attachments: true } } },
    });
    if (!event) {
      throw new NotFoundException(`Timeline event ${eventId} not found`);
    }
    if (event._count.attachments >= ATTACHMENTS_PER_EVENT) {
      throw new BadRequestException(
        `A timeline event can hold at most ${ATTACHMENTS_PER_EVENT} files.`,
      );
    }

    const storageKey = attachmentStorageKey(rcaId, eventId, file.originalname);
    await this.storage.put(storageKey, file.buffer, file.mimetype);
    try {
      await this.prisma.attachment.create({
        data: {
          timelineEventId: eventId,
          fileName: file.originalname,
          contentType: file.mimetype,
          sizeBytes: file.size,
          storageKey,
        },
      });
    } catch (error) {
      await this.storage.deleteQuietly([storageKey]);
      throw error;
    }
    return this.rcaService.get(rcaId);
  }

  async remove(rcaId: string, eventId: string, attachmentId: string): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    const attachment = await this.prisma.attachment.findFirst({
      where: { id: attachmentId, timelineEventId: eventId, timelineEvent: { rcaId } },
      select: { storageKey: true },
    });
    if (!attachment) {
      throw new NotFoundException(`Attachment ${attachmentId} not found`);
    }
    await this.prisma.attachment.delete({ where: { id: attachmentId } });
    await this.storage.deleteQuietly([attachment.storageKey]);
    return this.rcaService.get(rcaId);
  }

  /** Fresh signed link to the file. Reading is allowed in every RCA status. */
  async downloadUrl(attachmentId: string): Promise<string> {
    const attachment = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
      select: { storageKey: true, fileName: true, contentType: true },
    });
    if (!attachment) {
      throw new NotFoundException(`Attachment ${attachmentId} not found`);
    }
    return this.storage.signedDownloadUrl(
      attachment.storageKey,
      attachment.fileName,
      attachment.contentType,
    );
  }
}
