import { Module } from '@nestjs/common';
import { RcaAccessService } from './rca-access.service';
import { RcaController } from './rca.controller';
import { RcaService } from './rca.service';

@Module({
  controllers: [RcaController],
  providers: [RcaService, RcaAccessService],
  exports: [RcaService],
})
export class RcaModule {}
