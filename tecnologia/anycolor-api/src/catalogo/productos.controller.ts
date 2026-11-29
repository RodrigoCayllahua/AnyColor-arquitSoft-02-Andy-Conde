// =============================================================
// Alta y edición de productos (solo SUPER_ADMIN). Separado del catálogo público
// porque aquel es @Publico() en toda la clase. Cada cambio invalida la caché.
// =============================================================
import {
  Body,
  Controller,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { Pool } from 'pg';
import { Roles, UsuarioActual, type UsuarioToken } from '../auth/autorizacion';
import { NoEncontradoError } from '../citas/dominio/errores';
import { registrarAuditoria } from '../compartido/auditoria';
import { POOL } from '../compartido/base-datos.module';
import { CACHE, type Cache } from '../compartido/cache';

export class ProductoDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nombre!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  categoria!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  precio!: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  descripcion?: string;
}

export class EditarProductoDto {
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
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  precio?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  descripcion?: string;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

const COLUMNAS = `id, nombre, categoria, precio::float AS precio, descripcion, activo`;

@ApiTags('Catálogo')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('catalogo/productos')
export class ProductosController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(CACHE) private readonly cache: Cache,
  ) {}

  /** Crear un producto del catálogo */
  @Post()
  async crear(@Body() dto: ProductoDto, @UsuarioActual() u: UsuarioToken) {
    const { rows } = await this.pool.query(
      `INSERT INTO productos (nombre, categoria, precio, descripcion)
       VALUES ($1, $2, $3, $4) RETURNING ${COLUMNAS}`,
      [dto.nombre, dto.categoria, dto.precio, dto.descripcion ?? null],
    );
    await registrarAuditoria(this.pool, {
      sedeId: null,
      usuarioId: u.sub,
      accion: 'producto.crear',
      entidad: 'producto',
      entidadId: rows[0].id,
      detalle: { nombre: dto.nombre, precio: dto.precio },
    });
    await this.cache.borrarPrefijo('catalogo:');
    return rows[0];
  }

  /** Editar datos de un producto (precio, nombre, activo...) */
  @Patch(':id')
  async editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarProductoDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    const { rows } = await this.pool.query(
      `UPDATE productos SET
         nombre = COALESCE($2, nombre), categoria = COALESCE($3, categoria),
         precio = COALESCE($4, precio), descripcion = COALESCE($5, descripcion),
         activo = COALESCE($6, activo)
       WHERE id = $1 RETURNING ${COLUMNAS}`,
      [
        id,
        dto.nombre ?? null,
        dto.categoria ?? null,
        dto.precio ?? null,
        dto.descripcion ?? null,
        dto.activo ?? null,
      ],
    );
    if (!rows[0]) throw new NoEncontradoError('El producto no existe');
    await registrarAuditoria(this.pool, {
      sedeId: null,
      usuarioId: u.sub,
      accion: 'producto.editar',
      entidad: 'producto',
      entidadId: id,
      detalle: { ...dto },
    });
    await this.cache.borrarPrefijo('catalogo:');
    return rows[0];
  }
}
