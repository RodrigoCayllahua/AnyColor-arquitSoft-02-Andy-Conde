// =============================================================
// RAÍZ DE COMPOSICIÓN del módulo Ventas
// =============================================================
import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POOL } from '../compartido/base-datos.module';
import { ConsultarAtencionCasoUso } from './aplicacion/consultar-atencion.caso-uso';
import { RegistrarVentaCasoUso } from './aplicacion/registrar-venta.caso-uso';
import type { RepositorioVentas } from './dominio/venta';
import { RepositorioVentasPostgres } from './infraestructura/repositorio-ventas.postgres';
import { VentasController } from './presentacion/ventas.controller';
import { REPOSITORIO_VENTAS } from './ventas.tokens';

@Module({
  controllers: [VentasController],
  providers: [
    {
      provide: REPOSITORIO_VENTAS,
      inject: [POOL],
      useFactory: (pool: Pool) => new RepositorioVentasPostgres(pool),
    },
    {
      provide: RegistrarVentaCasoUso,
      inject: [REPOSITORIO_VENTAS],
      useFactory: (r: RepositorioVentas) => new RegistrarVentaCasoUso(r),
    },
    {
      provide: ConsultarAtencionCasoUso,
      inject: [REPOSITORIO_VENTAS],
      useFactory: (r: RepositorioVentas) => new ConsultarAtencionCasoUso(r),
    },
  ],
})
export class VentasModule {}
