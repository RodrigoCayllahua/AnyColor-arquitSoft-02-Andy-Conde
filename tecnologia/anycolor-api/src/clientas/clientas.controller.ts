// =============================================================
// PRESENTACIÓN · Clientas: CRM (visitas, gasto, favorito), CRUD con papelera, puntos y QR
// =============================================================
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Pool } from 'pg';
import { Roles, UsuarioActual, type UsuarioToken } from '../auth/autorizacion';
import { sedeParaLeer } from '../compartido/alcance-sede';
import { POOL } from '../compartido/base-datos.module';
import { GestionarClientasCasoUso } from './aplicacion/clientas.casos-uso';
import { REPOSITORIO_CLIENTAS } from './clientas.tokens';
import type { RepositorioClientas } from './dominio/clienta';

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const vacioANulo = ({ value }: { value: unknown }) =>
  value === '' ? null : recortar({ value });

export class ClientasQuery {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;
}

export class CrearClientaDto {
  @Transform(recortar)
  @IsString()
  @MinLength(3, { message: 'Escribe el nombre completo' })
  @MaxLength(80)
  @Matches(/^[\p{L}\p{N} .'-]+$/u, {
    message: "El nombre solo puede tener letras, números, espacios y . ' -",
  })
  nombre!: string;

  @Transform(vacioANulo)
  @IsOptional()
  @Matches(/^\d{8}$/, { message: 'El DNI debe tener 8 dígitos' })
  dni?: string | null;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'El correo no es válido' })
  @MaxLength(254)
  email!: string;

  @Transform(vacioANulo)
  @IsOptional()
  @Matches(/^\+?[\d\s-]{6,20}$/, { message: 'El celular no es válido' })
  telefono?: string | null;

  /** Clave inicial (opcional): si falta se genera una temporal que se devuelve una vez. */
  @Transform(vacioANulo)
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'La clave debe tener al menos 8 caracteres' })
  @MaxLength(72)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d)/, {
    message: 'La clave debe tener letras y números',
  })
  clave?: string;
}

export class ActualizarClientaDto extends PartialType(CrearClientaDto) {}

// Filtro de sede para las subconsultas: $2 es null cuando el SUPER_ADMIN ve todas las sedes
const EN_SEDE = `($2::uuid IS NULL OR c.sede_id = $2)`;

@ApiTags('Clientas')
@ApiBearerAuth()
@Controller('clientas')
export class ClientasController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    private readonly casos: GestionarClientasCasoUso,
    @Inject(REPOSITORIO_CLIENTAS) private readonly repo: RepositorioClientas,
  ) {}

  /** Clientas con su resumen. ADMIN_SEDE solo ve a quienes tienen citas en su sede */
  @Get()
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  async listar(@Query() q: ClientasQuery, @UsuarioActual() u: UsuarioToken) {
    // la cajera busca en toda la cadena (DNI o nombre) para cobrar a cualquier clienta
    const sedeId = u.rol === 'CAJERO' ? null : sedeParaLeer(u);
    // se escapan \, % y _ para que la búsqueda sea literal; el valor va parametrizado
    const texto = q.q?.trim();
    const patron = texto ? `%${texto.replace(/[\\%_]/g, '\\$&')}%` : null;
    const { rows } = await this.pool.query(
      `SELECT u.id, u.nombre, u.dni, u.email, u.telefono, u.puntos,
         (SELECT count(*)::int FROM citas c
           WHERE c.cliente_id = u.id AND c.estado <> 'cancelada' AND ${EN_SEDE}) AS "totalCitas",
         (SELECT max(c.inicio) FROM citas c
           WHERE c.cliente_id = u.id AND c.estado = 'finalizada' AND ${EN_SEDE}) AS "ultimaVisita",
         (SELECT COALESCE(sum(p.monto), 0)::float FROM pagos p JOIN citas c ON c.id = p.cita_id
           WHERE p.cliente_id = u.id AND p.estado = 'aprobado' AND ${EN_SEDE}) AS "totalPagado",
         (SELECT s.nombre FROM citas c JOIN servicios s ON s.id = c.servicio_id
           WHERE c.cliente_id = u.id AND c.estado <> 'cancelada' AND ${EN_SEDE}
           GROUP BY s.nombre ORDER BY count(*) DESC, s.nombre LIMIT 1) AS "servicioFavorito"
       FROM usuarios u
       WHERE u.rol = 'CLIENTE' AND u.eliminado_en IS NULL
         AND ($1::text IS NULL OR u.nombre ILIKE $1 OR u.email ILIKE $1 OR u.telefono ILIKE $1 OR u.dni ILIKE $1)
         AND ($2::uuid IS NULL OR EXISTS
              (SELECT 1 FROM citas c WHERE c.cliente_id = u.id AND c.sede_id = $2))
       ORDER BY "ultimaVisita" DESC NULLS LAST, u.nombre
       LIMIT 100`,
      [patron, sedeId],
    );
    return rows;
  }

  /** Crear clienta (bono de 200 puntos). Si no se envía clave, devuelve una temporal una sola vez */
  @Post()
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  crear(@Body() dto: CrearClientaDto, @UsuarioActual() u: UsuarioToken) {
    return this.casos.crear(
      {
        nombre: dto.nombre,
        dni: dto.dni ?? null,
        email: dto.email,
        telefono: dto.telefono ?? null,
        clave: dto.clave ?? undefined,
      },
      u,
    );
  }

  /** Clientas eliminadas en los últimos 30 días */
  @Get('papelera')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  papelera() {
    return this.repo.papelera();
  }

  /** Mi código QR (la clienta lo muestra en caja). Incluye mi saldo de puntos */
  @Get('mi-qr')
  @Roles('CLIENTE')
  miQr(@UsuarioActual() u: UsuarioToken) {
    return this.casos.miQr(u.sub);
  }

  /** Ficha al escanear el QR: datos, puntos, últimas citas y compras */
  @Get('qr/:token')
  @Roles('ESTILISTA', 'CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  porQr(@Param('token') token: string, @UsuarioActual() u: UsuarioToken) {
    return this.casos.fichaPorQr(token.slice(0, 64), sedeParaLeer(u));
  }

  /** Ficha de una clienta por id */
  @Get(':id')
  @Roles('ESTILISTA', 'CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  ficha(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.casos.fichaPorId(id, sedeParaLeer(u));
  }

  /** Movimientos de puntos (bono, acumulado, canje, anulación) */
  @Get(':id/puntos')
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  puntos(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.repo.movimientos(id);
  }

  /** Editar datos de la clienta */
  @Patch(':id')
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  editar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ActualizarClientaDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    const { nombre, dni, email, telefono } = dto;
    return this.casos.actualizar(id, { nombre, dni, email, telefono }, u);
  }

  /** Eliminar = ocultar: 30 días en la papelera y su historial no se borra */
  @Delete(':id')
  @HttpCode(204)
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  async eliminar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    await this.casos.ocultar(id, u);
  }

  /** Restaurar desde la papelera (solo dentro de los 30 días) */
  @Post(':id/restaurar')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  restaurar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.casos.restaurar(id, u);
  }

  /** Genera una clave temporal y la devuelve UNA sola vez; la clienta debe cambiarla al ingresar */
  @Post(':id/restablecer-clave')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  restablecerClave(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.casos.restablecerClave(id, u);
  }
}
