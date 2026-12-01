// =============================================================
// Alta, edición y baja de servicios (solo SUPER_ADMIN) y estilistas habilitadas.
// Separado del catálogo público porque aquel es @Publico() en toda la clase.
// Cada cambio invalida la caché del catálogo.
// =============================================================
import {
  Body,
  Controller,
  Delete,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { Pool } from 'pg';
import { Roles, UsuarioActual, type UsuarioToken } from '../auth/autorizacion';
import { NoEncontradoError, ReglaNegocioError } from '../citas/dominio/errores';
import { registrarAuditoria } from '../compartido/auditoria';
import { POOL } from '../compartido/base-datos.module';
import { CACHE, type Cache } from '../compartido/cache';

export class ServicioDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nombre!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  categoria!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  descripcion?: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  precio!: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  precioOferta?: number | null;

  @IsInt()
  @Min(5)
  @Max(480)
  duracionMin!: number;

  @IsOptional()
  @IsBoolean()
  destacado?: boolean;
}

export class EditarServicioDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nombre?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  categoria?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  descripcion?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  precio?: number;

  /** null quita la oferta */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  precioOferta?: number | null;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(480)
  duracionMin?: number;

  @IsOptional()
  @IsBoolean()
  destacado?: boolean;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class EstilistasServicioDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  estilistaIds!: string[];
}

const COLUMNAS = `id, nombre, categoria, descripcion, duracion_min AS "duracionMin",
  precio::float AS precio, precio_oferta::float AS "precioOferta", destacado, activo`;

// Columnas editables: campo del DTO → columna
const EDITABLES: Record<string, string> = {
  nombre: 'nombre',
  categoria: 'categoria',
  descripcion: 'descripcion',
  precio: 'precio',
  precioOferta: 'precio_oferta',
  duracionMin: 'duracion_min',
  destacado: 'destacado',
  activo: 'activo',
};

@ApiTags('Catálogo')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('catalogo/servicios')
export class ServiciosAdminController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(CACHE) private readonly cache: Cache,
  ) {}

  /** Crear un servicio */
  @Post()
  async crear(@Body() dto: ServicioDto, @UsuarioActual() u: UsuarioToken) {
    const fila = await this.ejecutar(
      `INSERT INTO servicios (nombre, categoria, descripcion, precio, precio_oferta, duracion_min, destacado)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNAS}`,
      [
        dto.nombre,
        dto.categoria,
        dto.descripcion ?? null,
        dto.precio,
        dto.precioOferta ?? null,
        dto.duracionMin,
        dto.destacado ?? false,
      ],
    );
    await this.registrar(u, 'servicio.crear', fila.id, {
      nombre: dto.nombre,
      precio: dto.precio,
    });
    return fila;
  }

  /** Editar un servicio (solo los campos enviados) */
  @Patch(':id')
  async editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarServicioDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    const campos = Object.keys(EDITABLES).filter(
      (k) => (dto as Record<string, unknown>)[k] !== undefined,
    );
    if (campos.length === 0)
      throw new ReglaNegocioError('No hay campos para actualizar');
    const valores = campos.map((k) => (dto as Record<string, unknown>)[k]);
    const fila = await this.ejecutar(
      `UPDATE servicios SET ${campos.map((k, i) => `${EDITABLES[k]} = $${i + 2}`).join(', ')}
       WHERE id = $1 RETURNING ${COLUMNAS}`,
      [id, ...valores],
    );
    await this.registrar(u, 'servicio.editar', id, { ...dto });
    return fila;
  }

  /** Dar de baja un servicio (activo = false): las citas anteriores lo conservan */
  @Delete(':id')
  async eliminar(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    const fila = await this.ejecutar(
      `UPDATE servicios SET activo = false WHERE id = $1 RETURNING ${COLUMNAS}`,
      [id],
    );
    await this.registrar(u, 'servicio.baja', id, {});
    return fila;
  }

  /** Reemplazar la lista de estilistas habilitadas para el servicio */
  @Put(':id/estilistas')
  async estilistas(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EstilistasServicioDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    const existe = await this.pool.query(
      'SELECT 1 FROM servicios WHERE id = $1',
      [id],
    );
    if (!existe.rowCount) throw new NoEncontradoError('El servicio no existe');
    if (dto.estilistaIds.length) {
      const { rows } = await this.pool.query<{ n: string }>(
        `SELECT count(*) AS n FROM usuarios WHERE rol = 'ESTILISTA' AND id = ANY($1::uuid[])`,
        [dto.estilistaIds],
      );
      if (Number(rows[0].n) !== dto.estilistaIds.length)
        throw new ReglaNegocioError('Alguna estilista no existe');
    }
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      await db.query('DELETE FROM servicio_estilista WHERE servicio_id = $1', [
        id,
      ]);
      if (dto.estilistaIds.length)
        await db.query(
          `INSERT INTO servicio_estilista (servicio_id, estilista_id)
           SELECT $1, unnest($2::uuid[])`,
          [id, dto.estilistaIds],
        );
      await db.query('COMMIT');
    } catch (e) {
      await db.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      db.release();
    }
    await this.registrar(u, 'servicio.estilistas', id, {
      estilistaIds: dto.estilistaIds,
    });
    return { servicioId: id, estilistaIds: dto.estilistaIds };
  }

  private async ejecutar(sql: string, params: unknown[]) {
    try {
      const { rows } = await this.pool.query(sql, params);
      if (!rows[0]) throw new NoEncontradoError('El servicio no existe');
      return rows[0];
    } catch (e) {
      // 23514: el precio de oferta debe ser menor al precio normal
      if ((e as { code?: string }).code === '23514')
        throw new ReglaNegocioError(
          'El precio de oferta debe ser menor al precio normal',
        );
      throw e;
    }
  }

  private async registrar(
    u: UsuarioToken,
    accion: string,
    id: string,
    detalle: Record<string, unknown>,
  ) {
    await registrarAuditoria(this.pool, {
      sedeId: null,
      usuarioId: u.sub,
      accion,
      entidad: 'servicio',
      entidadId: id,
      detalle,
    });
    await this.cache.borrarPrefijo('catalogo:');
  }
}
