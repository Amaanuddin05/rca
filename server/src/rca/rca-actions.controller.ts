import { Body, Controller, Delete, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CreateCapaActionDto, UpdateCapaActionDto } from './dto/rca-input.dto';
import { RcaDetailDto } from './dto/rca.dto';
import { RcaActionsService } from './rca-actions.service';

@ApiTags('rca-actions')
@Controller('rcas/:id/actions')
export class RcaActionsController {
  constructor(private readonly actionsService: RcaActionsService) {}

  @Post()
  addAction(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCapaActionDto,
  ): Promise<RcaDetailDto> {
    return this.actionsService.add(id, dto);
  }

  @Patch(':actionId')
  updateAction(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('actionId', ParseUUIDPipe) actionId: string,
    @Body() dto: UpdateCapaActionDto,
  ): Promise<RcaDetailDto> {
    return this.actionsService.update(id, actionId, dto);
  }

  @Delete(':actionId')
  deleteAction(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('actionId', ParseUUIDPipe) actionId: string,
  ): Promise<RcaDetailDto> {
    return this.actionsService.delete(id, actionId);
  }
}
