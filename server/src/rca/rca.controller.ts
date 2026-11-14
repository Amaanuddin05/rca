import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CreateRcaDto, RcaQueryDto, UpdateRcaDto } from './dto/rca-input.dto';
import { RcaDetailDto, RcaListItemDto } from './dto/rca.dto';
import { RcaService } from './rca.service';

@ApiTags('rcas')
@Controller('rcas')
export class RcaController {
  constructor(private readonly rcaService: RcaService) {}

  @Get()
  listRcas(@Query() query: RcaQueryDto): Promise<RcaListItemDto[]> {
    return this.rcaService.list(query);
  }

  /** Starts an RCA for a work order */
  @Post()
  createRca(@Body() dto: CreateRcaDto): Promise<RcaDetailDto> {
    return this.rcaService.create(dto);
  }

  @Get(':id')
  getRca(@Param('id', ParseUUIDPipe) id: string): Promise<RcaDetailDto> {
    return this.rcaService.get(id);
  }

  @Patch(':id')
  updateRca(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRcaDto,
  ): Promise<RcaDetailDto> {
    return this.rcaService.update(id, dto);
  }
}
