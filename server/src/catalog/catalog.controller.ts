import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AssetClassDto, FailureCodeDto, FailureCodeQueryDto } from './catalog.dto';
import { CatalogService } from './catalog.service';

@ApiTags('catalog')
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('asset-classes')
  listAssetClasses(): Promise<AssetClassDto[]> {
    return this.catalogService.listAssetClasses();
  }

  @Get('failure-codes')
  listFailureCodes(@Query() query: FailureCodeQueryDto): Promise<FailureCodeDto[]> {
    return this.catalogService.listFailureCodes(query.assetClassId);
  }
}
