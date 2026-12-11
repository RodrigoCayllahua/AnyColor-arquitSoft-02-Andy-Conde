// =============================================================
// Módulo Catálogo (sprint 2: solo lectura). Lo que la clienta ve antes de reservar.
// Es lo más consultado del sistema: se sirve desde la caché (Redis) por 5 minutos.
// =============================================================
import {
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Publico } from '../auth/autorizacion';
import type { Pool } from 'pg';
import { POOL_LECTURA } from '../compartido/base-datos.module';
import { CACHE, leerConCache, type Cache } from '../compartido/cache';

const TTL_SEG = 300; // el catálogo cambia poco: 5 minutos en caché

/**
 * Caché HTTP (segunda capa, antes de Redis): el navegador guarda la respuesta 1 minuto y
 * una CDN (Vercel/Cloudflare) 5 minutos; luego la sirve "vieja" mientras la refresca.
 * Así muchas visitas ni siquiera llegan a la API.
 */
const CACHE_HTTP =
  'public, max-age=60, s-maxage=300, stale-while-revalidate=600';

@ApiTags('Catálogo')
@Publico() // el catálogo es información pública: se ve antes de iniciar sesión
@Controller('catalogo')
export class CatalogoController {
  constructor(
    @Inject(POOL_LECTURA) private readonly pool: Pool, // réplica de lectura si existe
    @Inject(CACHE) private readonly cache: Cache,
  ) {}

  /** Lista de sedes */
  @Get('sedes')
  @Header('Cache-Control', CACHE_HTTP)
  sedes() {
    return leerConCache(this.cache, 'catalogo:sedes', TTL_SEG, async () => {
      const { rows } = await this.pool.query(
        `SELECT id, nombre, direccion, distrito, maps_url AS "mapsUrl", telefono
         FROM sedes ORDER BY (telefono IS NULL), nombre`,
      );
      return rows;
    });
  }

  /** Servicios activos con precio y duración */
  @Get('servicios')
  @Header('Cache-Control', CACHE_HTTP)
  servicios() {
    return leerConCache(this.cache, 'catalogo:servicios', TTL_SEG, async () => {
      const { rows } = await this.pool.query(
        `SELECT id, nombre, categoria, duracion_min AS "duracionMin", precio::float AS precio,
                precio_oferta::float AS "precioOferta", destacado, descripcion
         FROM servicios WHERE activo ORDER BY categoria, nombre`,
      );
      return rows;
    });
  }

  /** Productos activos a la venta */
  @Get('productos')
  @Header('Cache-Control', CACHE_HTTP)
  productos() {
    return leerConCache(this.cache, 'catalogo:productos', TTL_SEG, async () => {
      const { rows } = await this.pool.query(
        `SELECT id, nombre, categoria, precio::float AS precio, descripcion
         FROM productos WHERE activo ORDER BY categoria, nombre`,
      );
      return rows;
    });
  }

  /** Estilistas que pueden hacer un servicio */
  @Get('servicios/:id/estilistas')
  @Header('Cache-Control', CACHE_HTTP)
  estilistas(@Param('id', ParseUUIDPipe) servicioId: string) {
    return leerConCache(
      this.cache,
      `catalogo:estilistas:${servicioId}`,
      TTL_SEG,
      async () => {
        const { rows } = await this.pool.query(
          `SELECT u.id, u.nombre, s.nombre AS sede
           FROM servicio_estilista se
           JOIN usuarios u ON u.id = se.estilista_id
           JOIN sedes s ON s.id = u.sede_id
           WHERE se.servicio_id = $1 ORDER BY s.nombre, u.nombre`,
          [servicioId],
        );
        return rows;
      },
    );
  }
}
