import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CloseRcaDto, CreateReviewDto, SubmitRcaDto } from './dto/rca-input.dto';
import { RcaDetailDto } from './dto/rca.dto';
import { RcaWorkflowService } from './rca-workflow.service';

@ApiTags('rca-workflow')
@Controller('rcas/:id')
export class RcaWorkflowController {
  constructor(private readonly workflowService: RcaWorkflowService) {}

  /** Sends a complete draft to review */
  @Post('submit')
  @HttpCode(HttpStatus.OK)
  submitRca(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitRcaDto,
  ): Promise<RcaDetailDto> {
    return this.workflowService.submit(id, dto);
  }

  /** Approves the RCA or sends it back to draft with comments */
  @Post('reviews')
  reviewRca(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateReviewDto,
  ): Promise<RcaDetailDto> {
    return this.workflowService.review(id, dto);
  }

  /** Closes an approved RCA after its actions were verified as effective */
  @Post('close')
  @HttpCode(HttpStatus.OK)
  closeRca(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseRcaDto,
  ): Promise<RcaDetailDto> {
    return this.workflowService.close(id, dto);
  }
}
