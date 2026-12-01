// =============================================================
// PRESENTACIÓN · Reportes de gestión: producción, administración y "mi reporte"
// =============================================================
import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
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
import { ReportesCasoUso } from '../aplicacion/reportes.casos-uso';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class RangoQuery extends SedeQuery {
  @IsOptional()
  @Matches(FECHA, { message: 'desde debe tener el formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  desde?: string;

  @IsOptional()
  @Matches(FECHA, { message: 'hasta debe tener el formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  hasta?: string;
}

export class ProduccionQuery extends RangoQuery {
  @IsOptional()
  @IsUUID('4', { message: 'personal no es válido' })
  personal?: string;
}

/** Por defecto: del primero del mes a hoy (hora de Lima). */
function rango(q: RangoQuery) {
  const hoy = hoyEnLima();
  return { desde: q.desde ?? `${hoy.slice(0, 8)}01`, hasta: q.hasta ?? hoy };
}

@ApiTags('Reportes')
@ApiBearerAuth()
@Controller('reportes')
export class ReportesGestionController {
  constructor(private readonly casos: ReportesCasoUso) {}

  /** Producción por estilista: servicios, productos, montos y comisión */
  @Get('produccion')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  produccion(@Query() q: ProduccionQuery, @UsuarioActual() u: UsuarioToken) {
    return this.casos.produccion({
      ...rango(q),
      sedeId: sedeParaLeer(u, q.sedeId),
      personalId: q.personal,
    });
  }

  /** Reporte administrativo: ingresos por método y sede, ticket promedio y tops */
  @Get('admin')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  admin(@Query() q: RangoQuery, @UsuarioActual() u: UsuarioToken) {
    return this.casos.admin({ ...rango(q), sedeId: sedeParaLeer(u, q.sedeId) });
  }

  /** Mi reporte: la estilista o la cajera ve su producción, su caja y su asistencia */
  @Get('mi-reporte')
  @Roles('ESTILISTA', 'CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  miReporte(@Query() q: RangoQuery, @UsuarioActual() u: UsuarioToken) {
    return this.casos.miReporte(u, rango(q));
  }
}
