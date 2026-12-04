import { Module } from '@nestjs/common';
import { AsistenteController } from './asistente.controller';
import { AsistenteService } from './asistente.service';
import { VozService } from './voz.service';

@Module({
  controllers: [AsistenteController],
  providers: [AsistenteService, VozService],
})
export class AsistenteModule {}
