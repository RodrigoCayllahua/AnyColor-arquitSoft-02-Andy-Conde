// =============================================================
// RAÍZ DE COMPOSICIÓN del módulo Clientas: CRM, CRUD con papelera, puntos y QR
// =============================================================
import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POOL } from '../compartido/base-datos.module';
import { GestionarClientasCasoUso } from './aplicacion/clientas.casos-uso';
import { ClientasController } from './clientas.controller';
import { REPOSITORIO_CLIENTAS } from './clientas.tokens';
import type { RepositorioClientas } from './dominio/clienta';
import { RepositorioClientasPostgres } from './infraestructura/repositorio-clientas.postgres';

@Module({
  controllers: [ClientasController],
  providers: [
    {
      provide: REPOSITORIO_CLIENTAS,
      inject: [POOL],
      useFactory: (pool: Pool) => new RepositorioClientasPostgres(pool),
    },
    {
      provide: GestionarClientasCasoUso,
      inject: [REPOSITORIO_CLIENTAS],
      useFactory: (r: RepositorioClientas) => new GestionarClientasCasoUso(r),
    },
  ],
})
export class ClientasModule {}
