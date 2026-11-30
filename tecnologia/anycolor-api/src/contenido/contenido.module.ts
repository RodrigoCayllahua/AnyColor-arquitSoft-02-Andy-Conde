// =============================================================
// RAÍZ DE COMPOSICIÓN del módulo Contenido: aquí se elige dónde se guardan los medios.
// Hoy: en la base (AlmacenMediosBaseDatos). Para pasar a un almacén de objetos
// (Vercel Blob, S3) se escribe otro adaptador de AlmacenMedios y se cambia solo esta línea.
// =============================================================
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Pool } from 'pg';
import { registrarAuditoria } from '../compartido/auditoria';
import { POOL } from '../compartido/base-datos.module';
import { CACHE, type Cache } from '../compartido/cache';
import { ContenidoCasosUso } from './aplicacion/contenido.casos-uso';
import { SubirMedioCasoUso } from './aplicacion/subir-medio.caso-uso';
import type {
  AlmacenMedios,
  Auditar,
  RepositorioContenido,
} from './dominio/contenido';
import { AlmacenMediosBaseDatos } from './infraestructura/almacen-medios.base-datos';
import { RepositorioContenidoPostgres } from './infraestructura/repositorio-contenido.postgres';
import { ContenidoController } from './presentacion/contenido.controller';

const REPOSITORIO = Symbol('RepositorioContenido');
const ALMACEN = Symbol('AlmacenMedios');
const AUDITAR = Symbol('AuditarContenido');

@Module({
  controllers: [ContenidoController],
  providers: [
    {
      provide: REPOSITORIO,
      inject: [POOL],
      useFactory: (pool: Pool) => new RepositorioContenidoPostgres(pool),
    },
    { provide: ALMACEN, useFactory: () => new AlmacenMediosBaseDatos() },
    {
      provide: AUDITAR,
      inject: [POOL],
      useFactory:
        (pool: Pool): Auditar =>
        (e) =>
          registrarAuditoria(pool, { sedeId: null, ...e }),
    },
    {
      provide: ContenidoCasosUso,
      inject: [REPOSITORIO, CACHE, AUDITAR, ConfigService],
      useFactory: (
        r: RepositorioContenido,
        c: Cache,
        a: Auditar,
        config: ConfigService,
      ) =>
        new ContenidoCasosUso(
          r,
          c,
          a,
          // origen público de la API; si no existe, las rutas quedan relativas
          (config.get<string>('URL_API_PUBLICA') ?? '')
            .trim()
            .replace(/\/+$/, '')
            .replace(/\/api\/v1$/, ''),
        ),
    },
    {
      provide: SubirMedioCasoUso,
      inject: [REPOSITORIO, ALMACEN, CACHE, AUDITAR],
      useFactory: (
        r: RepositorioContenido,
        al: AlmacenMedios,
        c: Cache,
        a: Auditar,
      ) => new SubirMedioCasoUso(r, al, c, a),
    },
  ],
})
export class ContenidoModule {}
