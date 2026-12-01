// =============================================================
// RAÍZ DE COMPOSICIÓN del módulo Personal: trabajadores de las sedes (sin clientas)
// =============================================================
import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POOL } from '../compartido/base-datos.module';
import { GestionarPersonalCasoUso } from './aplicacion/personal.casos-uso';
import type { RepositorioPersonal } from './dominio/personal';
import { RepositorioPersonalPostgres } from './infraestructura/repositorio-personal.postgres';
import { REPOSITORIO_PERSONAL } from './personal.tokens';
import { PersonalController } from './presentacion/personal.controller';

@Module({
  controllers: [PersonalController],
  providers: [
    {
      provide: REPOSITORIO_PERSONAL,
      inject: [POOL],
      useFactory: (pool: Pool) => new RepositorioPersonalPostgres(pool),
    },
    {
      provide: GestionarPersonalCasoUso,
      inject: [REPOSITORIO_PERSONAL],
      useFactory: (r: RepositorioPersonal) => new GestionarPersonalCasoUso(r),
    },
  ],
})
export class PersonalModule {}
