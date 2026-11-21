import { Controller, Get, Param, ParseUUIDPipe, Query, StreamableFile } from '@nestjs/common';
import { ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import { ReportPdfQueryDto, ReportsStatusDto } from './reports.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@Controller()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  /** Tells the UI whether the PDF download is available */
  @Get('reports/status')
  reportsStatus(): ReportsStatusDto {
    return { pdfEnabled: this.reports.pdfEnabled };
  }

  /** The RCA report as an A4 PDF, made by Gotenberg; with or without the AI review appendix */
  @Get('rcas/:id/report.pdf')
  @ApiProduces('application/pdf')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async reportPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ReportPdfQueryDto,
  ): Promise<StreamableFile> {
    const { fileName, content } = await this.reports.pdf(id, query.aiReview ?? false);
    return new StreamableFile(content, {
      type: 'application/pdf',
      disposition: `attachment; filename="${fileName}"`,
      length: content.length,
    });
  }
}
