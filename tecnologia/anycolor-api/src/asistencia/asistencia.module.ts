// =============================================================
// RAÍZ DE COMPOSICIÓN del módulo Asistencia
// =============================================================
import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POOL } from '../compartido/base-datos.module';
import { MarcarAsistenciaCasoUso } from './aplicacion/asistencia.casos-uso';
import { REPOSITORIO_ASISTENCIA } from './asistencia.tokens';
import type { RepositorioAsistencia } from './dominio/asistencia';
import { RepositorioAsistenciaPostgres } from './infraestructura/repositorio-asistencia.postgres';
import { AsistenciaController } from './presentacion/asistencia.controller';

@Module({
  controllers: [AsistenciaController],
  providers: [
    {
      provide: REPOSITORIO_ASISTENCIA,
      inject: [POOL],
      useFactory: (pool: Pool) => new RepositorioAsistenciaPostgres(pool),
    },
    {
      provide: MarcarAsistenciaCasoUso,
      inject: [REPOSITORIO_ASISTENCIA],
      useFactory: (r: RepositorioAsistencia) => new MarcarAsistenciaCasoUso(r),
    },
  ],
})
export class AsistenciaModule {}
