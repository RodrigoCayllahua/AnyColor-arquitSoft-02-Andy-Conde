// =============================================================
// RAÍZ DE COMPOSICIÓN del módulo Ventas
// La pasarela de pagos (simulada o Mercado Pago) se reutiliza desde PagosModule.
// =============================================================
import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POOL } from '../compartido/base-datos.module';
import type { PasarelaPagos } from '../pagos/dominio/pago';
import { PagosModule } from '../pagos/pagos.module';
import { PASARELA_PAGOS } from '../pagos/pagos.tokens';
import { ConsultarAtencionCasoUso } from './aplicacion/consultar-atencion.caso-uso';
import { GestionarVentasCasoUso } from './aplicacion/gestion-ventas.casos-uso';
import { RegistrarVentaCasoUso } from './aplicacion/registrar-venta.caso-uso';
import type { RepositorioVentas } from './dominio/venta';
import { RepositorioVentasPostgres } from './infraestructura/repositorio-ventas.postgres';
import {
  CajaController,
  VentasController,
} from './presentacion/ventas.controller';
import { REPOSITORIO_VENTAS } from './ventas.tokens';

@Module({
  imports: [PagosModule],
  controllers: [VentasController, CajaController],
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
    {
      provide: GestionarVentasCasoUso,
      inject: [REPOSITORIO_VENTAS, PASARELA_PAGOS],
      useFactory: (r: RepositorioVentas, p: PasarelaPagos) =>
        new GestionarVentasCasoUso(r, p),
    },
  ],
})
export class VentasModule {}
