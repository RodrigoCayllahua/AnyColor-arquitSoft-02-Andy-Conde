// =============================================================
// PRESENTACIÓN · Rutas HTTP de asistencia y horas extra
// =============================================================
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';
import {
  Roles,
  UsuarioActual,
  type UsuarioToken,
} from '../../auth/autorizacion';
import {
  hoyEnLima,
  SedeQuery,
  sedeParaLeer,
} from '../../compartido/alcance-sede';
import { MarcarAsistenciaCasoUso } from '../aplicacion/asistencia.casos-uso';
import type { RepositorioAsistencia } from '../dominio/asistencia';
import { REPOSITORIO_ASISTENCIA } from '../asistencia.tokens';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class MarcarDto {
  /** Solo un administrador puede marcar a otra persona. */
  @IsOptional()
  @IsUUID('4', { message: 'personalId no es válido' })
  personalId?: string;

  /** Solo administradores: hora manual (HH:MM) para corregir un olvido. */
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Usa el formato HH:MM' })
  hora?: string;

  /** Solo administradores: fecha manual. */
  @IsOptional()
  @Matches(FECHA, { message: 'fecha debe tener el formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  fecha?: string;
}

export class AsistenciaQuery extends SedeQuery {
  @IsOptional()
  @Matches(FECHA, { message: 'desde debe tener el formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  desde?: string;

  @IsOptional()
  @Matches(FECHA, { message: 'hasta debe tener el formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  hasta?: string;

  @IsOptional()
  @IsUUID('4', { message: 'personal no es válido' })
  @Transform(({ value }: { value: unknown }) => value || undefined)
  personal?: string;
}

export class HorasExtraQuery extends SedeQuery {
  /** Mes AAAA-MM (por defecto el mes actual). */
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'periodo debe ser AAAA-MM' })
  periodo?: string;

  @IsOptional()
  @IsUUID('4', { message: 'personal no es válido' })
  personal?: string;
}

/** Primer y último día de un mes AAAA-MM. */
export function rangoDelPeriodo(periodo: string): {
  desde: string;
  hasta: string;
} {
  const [a, m] = periodo.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return {
    desde: `${periodo}-01`,
    hasta: `${periodo}-${String(ultimo).padStart(2, '0')}`,
  };
}

@ApiTags('Asistencia')
@ApiBearerAuth()
@Controller('asistencia')
export class AsistenciaController {
  constructor(
    private readonly marcador: MarcarAsistenciaCasoUso,
    @Inject(REPOSITORIO_ASISTENCIA)
    private readonly repo: RepositorioAsistencia,
  ) {}

  /** Marcar entrada (calcula la tardanza según el horario del trabajador) */
  @Post('entrada')
  @HttpCode(201)
  @Roles('ESTILISTA', 'CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  entrada(@Body() dto: MarcarDto, @UsuarioActual() u: UsuarioToken) {
    return this.marcador.marcar('entrada', u, dto);
  }

  /** Marcar salida (calcula horas trabajadas y horas extra del día) */
  @Post('salida')
  @HttpCode(201)
  @Roles('ESTILISTA', 'CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  salida(@Body() dto: MarcarDto, @UsuarioActual() u: UsuarioToken) {
    return this.marcador.marcar('salida', u, dto);
  }

  /** Registros por día. Estilistas y cajeros solo ven los suyos */
  @Get()
  @Roles('ESTILISTA', 'CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  listar(@Query() q: AsistenciaQuery, @UsuarioActual() u: UsuarioToken) {
    const hoy = hoyEnLima();
    const admin = u.rol === 'ADMIN_SEDE' || u.rol === 'SUPER_ADMIN';
    const desde = q.desde ?? `${hoy.slice(0, 8)}01`;
    return this.repo.listar({
      sedeId: admin ? sedeParaLeer(u, q.sedeId) : (u.sedeId ?? null),
      desde,
      hasta: q.hasta && q.hasta >= desde ? q.hasta : hoy,
      personalId: admin ? q.personal : u.sub,
    });
  }

  /** Horas extra, saldo de horas y tardanzas por persona en un mes */
  @Get('horas-extra')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  horasExtra(@Query() q: HorasExtraQuery, @UsuarioActual() u: UsuarioToken) {
    const periodo = q.periodo ?? hoyEnLima().slice(0, 7);
    return this.repo
      .horasExtra({
        sedeId: sedeParaLeer(u, q.sedeId),
        ...rangoDelPeriodo(periodo),
        personalId: q.personal,
      })
      .then((personas) => ({ periodo, personas }));
  }
}
