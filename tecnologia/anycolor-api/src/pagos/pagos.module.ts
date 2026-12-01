// =============================================================
// RAÍZ DE COMPOSICIÓN del módulo Pagos: aquí se elige la pasarela.
// PAGOS=simulado (por defecto)  → sandbox propio, sin cuentas externas
// PAGOS=mercadopago             → Mercado Pago Checkout Pro (redirige a Mercado Pago)
// PAGOS=mercadopago_api         → Mercado Pago Checkout API (tarjeta en nuestra web, Card Payment Brick)
// =============================================================
import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Pool } from 'pg';
import { POOL } from '../compartido/base-datos.module';
import {
  DatosTarjetaCasoUso,
  IniciarPagoCasoUso,
  ObtenerReciboCasoUso,
  PagarConTarjetaCasoUso,
  SimularPagoCasoUso,
  VerificarPagoCasoUso,
} from './aplicacion/pagos.casos-uso';
import type { PasarelaPagos, RepositorioPagos } from './dominio/pago';
import {
  PasarelaMercadoPago,
  PasarelaMercadoPagoApi,
  PasarelaSimulada,
} from './infraestructura/pasarelas';
import { RepositorioPagosPostgres } from './infraestructura/repositorio-pagos.postgres';
import { PagosController } from './presentacion/pagos.controller';

import {
  PASARELA_PAGOS as PASARELA,
  REPOSITORIO_PAGOS as REPOSITORIO,
} from './pagos.tokens';

@Module({
  controllers: [PagosController],
  exports: [PASARELA, REPOSITORIO], // la caja reutiliza la pasarela y el repositorio de pagos
  providers: [
    {
      provide: REPOSITORIO,
      inject: [POOL],
      useFactory: (pool: Pool) => new RepositorioPagosPostgres(pool),
    },
    {
      provide: PASARELA,
      inject: [ConfigService],
      useFactory: (config: ConfigService): PasarelaPagos => {
        const urlWeb = (
          config.get<string>('URL_WEB') ??
          config.get<string>('URL_FRONTEND') ??
          'http://localhost:3000'
        )
          .split(',')[0]
          .trim();
        const modo = config.get<string>('PAGOS', 'simulado');
        new Logger('Pagos').log(`Pasarela de pagos: ${modo}`);
        if (modo === 'mercadopago_api') {
          return new PasarelaMercadoPagoApi(
            config.getOrThrow<string>('MP_ACCESS_TOKEN'),
            urlWeb,
            config.get<string>('URL_API_PUBLICA'),
            config.get<string>('MP_CORREO_PAGADOR')?.trim() || undefined,
          );
        }
        if (modo === 'mercadopago') {
          return new PasarelaMercadoPago(
            config.getOrThrow<string>('MP_ACCESS_TOKEN'),
            urlWeb,
            config.get<string>('URL_API_PUBLICA'),
          );
        }
        return new PasarelaSimulada(urlWeb);
      },
    },
    {
      provide: IniciarPagoCasoUso,
      inject: [REPOSITORIO, PASARELA],
      useFactory: (r: RepositorioPagos, p: PasarelaPagos) =>
        new IniciarPagoCasoUso(r, p),
    },
    {
      provide: VerificarPagoCasoUso,
      inject: [REPOSITORIO, PASARELA],
      useFactory: (r: RepositorioPagos, p: PasarelaPagos) =>
        new VerificarPagoCasoUso(r, p),
    },
    {
      provide: ObtenerReciboCasoUso,
      inject: [REPOSITORIO],
      useFactory: (r: RepositorioPagos) => new ObtenerReciboCasoUso(r),
    },
    {
      provide: DatosTarjetaCasoUso,
      inject: [REPOSITORIO, PASARELA],
      useFactory: (r: RepositorioPagos, p: PasarelaPagos) =>
        new DatosTarjetaCasoUso(r, p),
    },
    {
      provide: PagarConTarjetaCasoUso,
      inject: [REPOSITORIO, PASARELA],
      useFactory: (r: RepositorioPagos, p: PasarelaPagos) =>
        new PagarConTarjetaCasoUso(r, p),
    },
    {
      provide: SimularPagoCasoUso,
      inject: [REPOSITORIO, PASARELA],
      useFactory: (r: RepositorioPagos, p: PasarelaPagos) =>
        new SimularPagoCasoUso(r, p),
    },
  ],
})
export class PagosModule {}
