// =============================================================
// RAÍZ DE COMPOSICIÓN del módulo Reportes: dashboard, producción, administración y "mi reporte"
// =============================================================
import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POOL } from '../compartido/base-datos.module';
import { ReportesCasoUso } from './aplicacion/reportes.casos-uso';
import type { RepositorioReportes } from './dominio/reportes';
import { RepositorioReportesPostgres } from './infraestructura/repositorio-reportes.postgres';
import { ReportesGestionController } from './presentacion/reportes-gestion.controller';
import { ReportesController } from './reportes.controller';

const REPOSITORIO_REPORTES = Symbol('RepositorioReportes');

@Module({
  controllers: [ReportesController, ReportesGestionController],
  providers: [
    {
      provide: REPOSITORIO_REPORTES,
      inject: [POOL],
      useFactory: (pool: Pool) => new RepositorioReportesPostgres(pool),
    },
    {
      provide: ReportesCasoUso,
      inject: [REPOSITORIO_REPORTES],
      useFactory: (r: RepositorioReportes) => new ReportesCasoUso(r),
    },
  ],
})
export class ReportesModule {}
