// =============================================================
// RAÍZ DE COMPOSICIÓN del módulo Citas
// Único lugar donde se eligen las implementaciones concretas (PostgreSQL, Redis o memoria).
// =============================================================
import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { registrarAuditoria } from '../compartido/auditoria';
import { POOL } from '../compartido/base-datos.module';
import { CACHE, type Cache } from '../compartido/cache';
import { REDIS } from '../compartido/redis.module';
import { BloqueoDelClienteCasoUso } from './aplicacion/bloqueo-del-cliente.caso-uso';
import { ServiciosExtraCasoUso } from './aplicacion/servicios-extra.caso-uso';
import { BloquearHorarioCasoUso } from './aplicacion/bloquear-horario.caso-uso';
import { CambiarEstadoCitaCasoUso } from './aplicacion/cambiar-estado-cita.caso-uso';
import { ConfirmarCitaCasoUso } from './aplicacion/confirmar-cita.caso-uso';
import { ConsultarDisponibilidadCasoUso } from './aplicacion/consultar-disponibilidad.caso-uso';
import {
  BUS_EVENTOS,
  NOTIFICADOR,
  REPOSITORIO_CATALOGO,
  REPOSITORIO_CITAS,
  REPOSITORIO_ITEMS,
  SERVICIO_BLOQUEOS,
} from './citas.tokens';
import type {
  BusEventos,
  Notificador,
  RepositorioCatalogo,
  RepositorioCitas,
  RepositorioItemsCita,
  ServicioBloqueos,
} from './dominio/contratos';
import { BusEventosMemoria } from './infraestructura/bus-eventos.memoria';
import { BusEventosRedis } from './infraestructura/bus-eventos.redis';
import { RepositorioItemsPostgres } from './infraestructura/repositorio-items.postgres';
import { NotificadorConsola } from './infraestructura/notificador.consola';
import { RepositorioCatalogoEnCache } from './infraestructura/repositorio-catalogo.cache';
import { RepositorioCatalogoPostgres } from './infraestructura/repositorio-catalogo.postgres';
import { RepositorioCitasPostgres } from './infraestructura/repositorio-citas.postgres';
import { ServicioBloqueosMemoria } from './infraestructura/servicio-bloqueos.memoria';
import { ServicioBloqueosRedis } from './infraestructura/servicio-bloqueos.redis';
import { CitasController } from './presentacion/citas.controller';
import { TiempoRealController } from './presentacion/tiempo-real.controller';

@Module({
  controllers: [CitasController, TiempoRealController],
  exports: [REPOSITORIO_CITAS, BUS_EVENTOS],
  providers: [
    // ---- Contratos del dominio → implementación elegida
    {
      provide: REPOSITORIO_CITAS,
      inject: [POOL],
      useFactory: (pool: Pool) => new RepositorioCitasPostgres(pool),
    },
    {
      provide: REPOSITORIO_CATALOGO,
      inject: [POOL, CACHE],
      // Decorator: el repositorio PostgreSQL envuelto con caché (Redis o memoria)
      useFactory: (pool: Pool, cache: Cache) =>
        new RepositorioCatalogoEnCache(
          new RepositorioCatalogoPostgres(pool),
          cache,
        ),
    },
    {
      provide: SERVICIO_BLOQUEOS,
      inject: [ConfigService, REDIS],
      useFactory: (
        config: ConfigService,
        redis: Redis | null,
      ): ServicioBloqueos => {
        if (config.get('BLOQUEOS') === 'memoria' || !redis) {
          new Logger('Citas').warn(
            'Bloqueos EN MEMORIA: solo para desarrollo con una instancia',
          );
          return new ServicioBloqueosMemoria();
        }
        return new ServicioBloqueosRedis(redis);
      },
    },
    { provide: NOTIFICADOR, useClass: NotificadorConsola },
    {
      provide: REPOSITORIO_ITEMS,
      inject: [POOL],
      useFactory: (pool: Pool) => new RepositorioItemsPostgres(pool),
    },
    {
      // Con Redis: pub/sub (todas las réplicas difunden a sus clientes). Sin Redis: en memoria.
      provide: BUS_EVENTOS,
      inject: [ConfigService, REDIS],
      useFactory: (config: ConfigService, redis: Redis | null): BusEventos =>
        config.get('BLOQUEOS') === 'memoria' || !redis
          ? new BusEventosMemoria()
          : new BusEventosRedis(redis),
    },

    // ---- Casos de uso: reciben contratos, nunca clases concretas (inversión de dependencias)
    {
      provide: ConsultarDisponibilidadCasoUso,
      inject: [REPOSITORIO_CITAS, REPOSITORIO_CATALOGO, SERVICIO_BLOQUEOS],
      useFactory: (
        c: RepositorioCitas,
        cat: RepositorioCatalogo,
        b: ServicioBloqueos,
      ) => new ConsultarDisponibilidadCasoUso(c, cat, b),
    },
    {
      provide: BloquearHorarioCasoUso,
      inject: [
        REPOSITORIO_CITAS,
        REPOSITORIO_CATALOGO,
        SERVICIO_BLOQUEOS,
        BUS_EVENTOS,
      ],
      useFactory: (
        c: RepositorioCitas,
        cat: RepositorioCatalogo,
        b: ServicioBloqueos,
        e: BusEventos,
      ) => new BloquearHorarioCasoUso(c, cat, b, e),
    },
    {
      provide: ConfirmarCitaCasoUso,
      inject: [
        REPOSITORIO_CITAS,
        REPOSITORIO_CATALOGO,
        SERVICIO_BLOQUEOS,
        NOTIFICADOR,
        BUS_EVENTOS,
      ],
      useFactory: (
        c: RepositorioCitas,
        cat: RepositorioCatalogo,
        b: ServicioBloqueos,
        n: Notificador,
        e: BusEventos,
      ) => new ConfirmarCitaCasoUso(c, cat, b, n, e),
    },
    {
      provide: CambiarEstadoCitaCasoUso,
      inject: [REPOSITORIO_CITAS, POOL, BUS_EVENTOS, SERVICIO_BLOQUEOS],
      useFactory: (
        c: RepositorioCitas,
        pool: Pool,
        ev: BusEventos,
        b: ServicioBloqueos,
      ) =>
        new CambiarEstadoCitaCasoUso(
          c,
          (e) =>
            registrarAuditoria(pool, {
              sedeId: e.sedeId,
              usuarioId: e.usuarioId,
              accion: 'cita.estado',
              entidad: 'cita',
              entidadId: e.citaId,
              detalle: { accion: e.accion, estado: e.estado },
            }),
          ev,
          b,
        ),
    },
    {
      provide: BloqueoDelClienteCasoUso,
      inject: [REPOSITORIO_CITAS, SERVICIO_BLOQUEOS, BUS_EVENTOS],
      useFactory: (c: RepositorioCitas, b: ServicioBloqueos, e: BusEventos) =>
        new BloqueoDelClienteCasoUso(c, b, e),
    },
    {
      provide: ServiciosExtraCasoUso,
      inject: [
        REPOSITORIO_CITAS,
        REPOSITORIO_ITEMS,
        REPOSITORIO_CATALOGO,
        SERVICIO_BLOQUEOS,
        POOL,
        BUS_EVENTOS,
      ],
      useFactory: (
        c: RepositorioCitas,
        i: RepositorioItemsCita,
        cat: RepositorioCatalogo,
        b: ServicioBloqueos,
        pool: Pool,
        e: BusEventos,
      ) =>
        new ServiciosExtraCasoUso(
          c,
          i,
          cat,
          b,
          (x) =>
            registrarAuditoria(pool, {
              sedeId: x.sedeId,
              usuarioId: x.usuarioId,
              accion: 'cita.servicio_' + x.accion,
              entidad: 'cita',
              entidadId: x.citaId,
              detalle: { servicioId: x.servicioId, precio: x.precio },
            }),
          e,
        ),
    },
  ],
})
export class CitasModule {}
