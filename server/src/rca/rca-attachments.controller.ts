import {
  BadRequestException,
  Controller,
  Delete,
  FileTypeValidator,
  Get,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  ParseUUIDPipe,
  Post,
  Redirect,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiFoundResponse, ApiTags } from '@nestjs/swagger';
import { ATTACHMENT_MAX_BYTES, ATTACHMENT_TYPE_PATTERN } from './attachment-rules';
import { AttachmentStatusDto, RcaDetailDto } from './dto/rca.dto';
import { RcaAttachmentsService } from './rca-attachments.service';

@ApiTags('rca-attachments')
@Controller()
export class RcaAttachmentsController {
  constructor(private readonly attachments: RcaAttachmentsService) {}

  /** Tells the UI whether file upload is available and what it accepts */
  @Get('attachments/status')
  attachmentStatus(): AttachmentStatusDto {
    return this.attachments.status();
  }

  /** Adds an evidence file (photo or PDF, up to 10 MB) to a timeline event */
  @Post('rcas/:id/timeline/:eventId/attachments')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: ATTACHMENT_MAX_BYTES, files: 1 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  uploadAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: ATTACHMENT_MAX_BYTES }),
          new FileTypeValidator({ fileType: ATTACHMENT_TYPE_PATTERN }),
        ],
        exceptionFactory: () =>
          new BadRequestException(
            'Attach a JPEG, PNG or WebP photo or a PDF of up to 10 MB. The file content is checked, not only its name.',
          ),
      }),
    )
    file: Express.Multer.File,
  ): Promise<RcaDetailDto> {
    return this.attachments.upload(id, eventId, file);
  }

  @Delete('rcas/:id/timeline/:eventId/attachments/:attachmentId')
  deleteAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ): Promise<RcaDetailDto> {
    return this.attachments.remove(id, eventId, attachmentId);
  }

  /**
   * Redirects to a short-lived signed R2 link, so pages can use this stable
   * address in links and image tags.
   */
  @Get('attachments/:attachmentId/content')
  @Redirect()
  @ApiFoundResponse({ description: 'Redirect to the file in storage' })
  async attachmentContent(
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ): Promise<{ url: string }> {
    return { url: await this.attachments.downloadUrl(attachmentId) };
  }
}
