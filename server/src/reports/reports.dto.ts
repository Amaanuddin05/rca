import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

export class ReportsStatusDto {
  /** False when GOTENBERG_URL is not set; the report page still works without PDF */
  pdfEnabled!: boolean;
}

export class ReportPdfQueryDto {
  /** true adds the latest AI quality check as an appendix; otherwise the PDF holds the RCA only */
  @ApiPropertyOptional({ type: Boolean, default: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  aiReview?: boolean;
}
