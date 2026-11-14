import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AssetDetailDto, AssetListItemDto } from './assets.dto';
import { AssetsService } from './assets.service';

@ApiTags('assets')
@Controller('assets')
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Get()
  listAssets(): Promise<AssetListItemDto[]> {
    return this.assetsService.list();
  }

  @Get(':id')
  getAsset(@Param('id', ParseUUIDPipe) id: string): Promise<AssetDetailDto> {
    return this.assetsService.get(id);
  }
}
