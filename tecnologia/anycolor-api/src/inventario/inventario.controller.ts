// =============================================================
// PRESENTACIÓN · Rutas HTTP de inventario (por sede)
// =============================================================
import { Body, Controller, Get, Inject, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  NotEquals,
  Max,
  Min,
} from 'class-validator';
import type { Pool } from 'pg';
import { Roles, UsuarioActual, type UsuarioToken } from '../auth/autorizacion';
import {
  SedeQuery,
  sedeParaEscribir,
  sedeParaLeer,
} from '../compartido/alcance-sede';
import { registrarAuditoria } from '../compartido/auditoria';
import { POOL } from '../compartido/base-datos.module';
import {
  NoEncontradoError,
  StockInsuficienteError,
} from '../citas/dominio/errores';

export class MovimientoDto {
  @IsOptional()
  @IsUUID('4', { message: 'sedeId no es válido' })
  sedeId?: string; // obligatorio solo para el SUPER_ADMIN

  @IsUUID('4', { message: 'productoId no es válido' })
  productoId!: string;

  @IsInt()
  @NotEquals(0, { message: 'La cantidad no puede ser 0' })
  @Min(-10000)
  @Max(10000)
  cantidad!: number; // + entrada, - salida

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  motivo!: string;
}

@ApiTags('Inventario')
@ApiBearerAuth()
@Controller('inventario')
export class InventarioController {
  constructor(@Inject(POOL) private readonly pool: Pool) {}

  /** Stock de los productos de la sede, con la alerta de stock bajo */
  @Get()
  @Roles('ADMIN_SEDE', 'CAJERO', 'SUPER_ADMIN')
  async stock(@Query() q: SedeQuery, @UsuarioActual() u: UsuarioToken) {
    const { rows } = await this.pool.query(
      `SELECT p.id AS "productoId", p.nombre, s.nombre AS sede, p.categoria, p.precio::float AS precio,
              i.stock, i.stock_minimo AS "stockMinimo", (i.stock <= i.stock_minimo) AS bajo
       FROM inventario i
       JOIN productos p ON p.id = i.producto_id
       JOIN sedes s ON s.id = i.sede_id
       WHERE ($1::uuid IS NULL OR i.sede_id = $1) AND p.activo
       ORDER BY s.nombre, p.categoria, p.nombre`,
      [sedeParaLeer(u, q.sedeId)],
    );
    return rows;
  }

  /** Registrar una entrada (+) o salida (-) de stock; 409 si quedaría negativo */
  @Post('movimientos')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  async registrarMovimiento(
    @Body() dto: MovimientoDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    const sedeId = sedeParaEscribir(u, dto.sedeId);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Si no existe la fila de inventario se crea (solo para entradas); el CHECK frena los negativos
      await client.query(
        `INSERT INTO inventario (sede_id, producto_id, stock)
         SELECT $1, p.id, 0 FROM productos p WHERE p.id = $2
         ON CONFLICT (sede_id, producto_id) DO NOTHING`,
        [sedeId, dto.productoId],
      );
      const { rows } = await client.query<{ stock: number }>(
        `UPDATE inventario SET stock = stock + $3
         WHERE sede_id = $1 AND producto_id = $2 AND stock + $3 >= 0
         RETURNING stock`,
        [sedeId, dto.productoId, dto.cantidad],
      );
      if (!rows[0]) {
        const existe = await client.query(
          'SELECT 1 FROM inventario WHERE sede_id = $1 AND producto_id = $2',
          [sedeId, dto.productoId],
        );
        if (!existe.rowCount)
          throw new NoEncontradoError('El producto no existe');
        throw new StockInsuficienteError(
          'El stock no puede quedar en negativo',
        );
      }
      await client.query(
        `INSERT INTO movimientos_inventario (sede_id, producto_id, usuario_id, cantidad, motivo)
         VALUES ($1, $2, $3, $4, $5)`,
        [sedeId, dto.productoId, u.sub, dto.cantidad, dto.motivo],
      );
      await registrarAuditoria(client, {
        sedeId,
        usuarioId: u.sub,
        accion: 'inventario.movimiento',
        entidad: 'producto',
        entidadId: dto.productoId,
        detalle: { cantidad: dto.cantidad, motivo: dto.motivo },
      });
      await client.query('COMMIT');
      return { productoId: dto.productoId, stock: rows[0].stock };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  /** Últimos 50 movimientos de inventario (kardex) */
  @Get('movimientos')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  async movimientos(@Query() q: SedeQuery, @UsuarioActual() u: UsuarioToken) {
    const { rows } = await this.pool.query(
      `SELECT m.id, m.creado_en AS fecha, p.nombre AS producto, m.cantidad, m.motivo,
              us.nombre AS usuario
       FROM movimientos_inventario m
       JOIN productos p ON p.id = m.producto_id
       LEFT JOIN usuarios us ON us.id = m.usuario_id
       WHERE ($1::uuid IS NULL OR m.sede_id = $1)
       ORDER BY m.creado_en DESC, m.id LIMIT 50`,
      [sedeParaLeer(u, q.sedeId)],
    );
    return rows;
  }
}
