import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkOrderDto, WorkOrderQueryDto } from './work-orders.dto';
import { WorkOrdersService } from './work-orders.service';

@ApiTags('work-orders')
@Controller('work-orders')
export class WorkOrdersController {
  constructor(private readonly workOrdersService: WorkOrdersService) {}

  @Get()
  listWorkOrders(@Query() query: WorkOrderQueryDto): Promise<WorkOrderDto[]> {
    return this.workOrdersService.list(query);
  }

  @Get(':id')
  getWorkOrder(@Param('id', ParseUUIDPipe) id: string): Promise<WorkOrderDto> {
    return this.workOrdersService.get(id);
  }
}
