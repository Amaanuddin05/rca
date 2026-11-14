import { Body, Controller, Delete, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CreateFaultTreeNodeDto,
  CreateFishboneCauseDto,
  CreateTimelineEventDto,
  ReplaceWhyStepsDto,
  UpdateFaultTreeNodeDto,
  UpdateFishboneCauseDto,
  UpdateTimelineEventDto,
} from './dto/rca-input.dto';
import { RcaDetailDto } from './dto/rca.dto';
import { RcaAnalysisService } from './rca-analysis.service';

@ApiTags('rca-analysis')
@Controller('rcas/:id')
export class RcaAnalysisController {
  constructor(private readonly analysisService: RcaAnalysisService) {}

  @Post('timeline')
  addTimelineEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTimelineEventDto,
  ): Promise<RcaDetailDto> {
    return this.analysisService.addTimelineEvent(id, dto);
  }

  @Patch('timeline/:eventId')
  updateTimelineEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body() dto: UpdateTimelineEventDto,
  ): Promise<RcaDetailDto> {
    return this.analysisService.updateTimelineEvent(id, eventId, dto);
  }

  @Delete('timeline/:eventId')
  deleteTimelineEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ): Promise<RcaDetailDto> {
    return this.analysisService.deleteTimelineEvent(id, eventId);
  }

  /** Saves the complete ordered 5 Whys chain */
  @Put('whys')
  replaceWhySteps(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceWhyStepsDto,
  ): Promise<RcaDetailDto> {
    return this.analysisService.replaceWhySteps(id, dto);
  }

  @Post('fishbone')
  addFishboneCause(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateFishboneCauseDto,
  ): Promise<RcaDetailDto> {
    return this.analysisService.addFishboneCause(id, dto);
  }

  @Patch('fishbone/:causeId')
  updateFishboneCause(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('causeId', ParseUUIDPipe) causeId: string,
    @Body() dto: UpdateFishboneCauseDto,
  ): Promise<RcaDetailDto> {
    return this.analysisService.updateFishboneCause(id, causeId, dto);
  }

  @Delete('fishbone/:causeId')
  deleteFishboneCause(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('causeId', ParseUUIDPipe) causeId: string,
  ): Promise<RcaDetailDto> {
    return this.analysisService.deleteFishboneCause(id, causeId);
  }

  @Post('fault-tree')
  addFaultTreeNode(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateFaultTreeNodeDto,
  ): Promise<RcaDetailDto> {
    return this.analysisService.addFaultTreeNode(id, dto);
  }

  @Patch('fault-tree/:nodeId')
  updateFaultTreeNode(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('nodeId', ParseUUIDPipe) nodeId: string,
    @Body() dto: UpdateFaultTreeNodeDto,
  ): Promise<RcaDetailDto> {
    return this.analysisService.updateFaultTreeNode(id, nodeId, dto);
  }

  /** Deletes the event and all events below it */
  @Delete('fault-tree/:nodeId')
  deleteFaultTreeNode(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('nodeId', ParseUUIDPipe) nodeId: string,
  ): Promise<RcaDetailDto> {
    return this.analysisService.deleteFaultTreeNode(id, nodeId);
  }
}
