// =============================================================
// PRESENTACIÓN · Resumen del dashboard (todo se calcula en SQL, filtrado por sede)
// =============================================================
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Pool } from 'pg';
import { Roles, UsuarioActual, type UsuarioToken } from '../auth/autorizacion';
import {
  FechaSedeQuery,
  hoyEnLima,
  sedeParaLeer,
} from '../compartido/alcance-sede';
import { POOL } from '../compartido/base-datos.module';

// Inicio y fin del día en hora de Lima, a partir de $2 (fecha AAAA-MM-DD)
const DIA_INICIO = `($2::date)::timestamp AT TIME ZONE 'America/Lima'`;
const DIA_FIN = `($2::date + 1)::timestamp AT TIME ZONE 'America/Lima'`;

@ApiTags('Reportes')
@ApiBearerAuth()
@Controller('reportes')
export class ReportesController {
  constructor(@Inject(POOL) private readonly pool: Pool) {}

  /** Resumen del día para el dashboard: citas, ingresos, stock bajo, estilistas y gráficos */
  @Get('resumen')
  @Roles('ADMIN_SEDE', 'CAJERO', 'SUPER_ADMIN')
  async resumen(@Query() q: FechaSedeQuery, @UsuarioActual() u: UsuarioToken) {
    const sedeId = sedeParaLeer(u, q.sedeId);
    const fecha = q.fecha ?? hoyEnLima();
    const args = [sedeId, fecha];

    const [citas, ventas, pagos, bajo, estilistas, dias, top] =
      await Promise.all([
        this.pool.query<{ estado: string; n: number }>(
          `SELECT estado, count(*)::int AS n FROM citas
           WHERE ($1::uuid IS NULL OR sede_id = $1)
             AND inicio >= ${DIA_INICIO} AND inicio < ${DIA_FIN}
           GROUP BY estado`,
          args,
        ),
        this.pool.query<{ n: number; total: number }>(
          `SELECT count(*)::int AS n, COALESCE(sum(total), 0)::float AS total FROM ventas
           WHERE ($1::uuid IS NULL OR sede_id = $1)
             AND creado_en >= ${DIA_INICIO} AND creado_en < ${DIA_FIN}`,
          args,
        ),
        this.pool.query<{ total: number }>(
          `SELECT COALESCE(sum(p.monto), 0)::float AS total
           FROM pagos p JOIN citas c ON c.id = p.cita_id
           WHERE p.estado = 'aprobado' AND ($1::uuid IS NULL OR c.sede_id = $1)
             AND p.actualizado_en >= ${DIA_INICIO} AND p.actualizado_en < ${DIA_FIN}`,
          args,
        ),
        this.pool.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM inventario i JOIN productos p ON p.id = i.producto_id
           WHERE ($1::uuid IS NULL OR i.sede_id = $1) AND p.activo AND i.stock <= i.stock_minimo`,
          [sedeId],
        ),
        this.pool.query(
          `SELECT u.id, u.nombre,
                  (SELECT count(*)::int FROM citas c
                   WHERE c.estilista_id = u.id AND c.estado <> 'cancelada'
                     AND c.inicio >= ${DIA_INICIO} AND c.inicio < ${DIA_FIN}) AS "citasHoy"
           FROM usuarios u
           WHERE u.rol = 'ESTILISTA' AND ($1::uuid IS NULL OR u.sede_id = $1)
           ORDER BY "citasHoy" DESC, u.nombre`,
          args,
        ),
        // Últimos 7 días (hasta la fecha pedida): ventas de caja + pagos online aprobados
        this.pool.query<{ fecha: string; total: number }>(
          `SELECT to_char(d.dia, 'YYYY-MM-DD') AS fecha,
                  (COALESCE((SELECT sum(v.total) FROM ventas v
                             WHERE ($1::uuid IS NULL OR v.sede_id = $1)
                               AND (v.creado_en AT TIME ZONE 'America/Lima')::date = d.dia), 0)
                 + COALESCE((SELECT sum(p.monto) FROM pagos p JOIN citas c ON c.id = p.cita_id
                             WHERE p.estado = 'aprobado' AND ($1::uuid IS NULL OR c.sede_id = $1)
                               AND (p.actualizado_en AT TIME ZONE 'America/Lima')::date = d.dia), 0))::float AS total
           FROM generate_series($2::date - 6, $2::date, interval '1 day') AS g(dia),
                LATERAL (SELECT g.dia::date AS dia) d
           ORDER BY d.dia`,
          args,
        ),
        this.pool.query(
          `SELECT i.descripcion AS nombre, sum(i.cantidad)::int AS cantidad
           FROM venta_items i JOIN ventas v ON v.id = i.venta_id
           WHERE i.tipo = 'servicio' AND ($1::uuid IS NULL OR v.sede_id = $1)
             AND v.creado_en >= (($2::date - 6)::timestamp AT TIME ZONE 'America/Lima')
             AND v.creado_en < ${DIA_FIN}
           GROUP BY i.descripcion ORDER BY cantidad DESC, nombre LIMIT 5`,
          args,
        ),
      ]);

    const citasPorEstado = {
      pendiente: 0,
      confirmada: 0,
      en_atencion: 0,
      finalizada: 0,
      cancelada: 0,
    };
    for (const f of citas.rows)
      citasPorEstado[f.estado as keyof typeof citasPorEstado] = f.n;
    const pagosOnlineHoy = pagos.rows[0].total;

    return {
      fecha,
      citasHoy:
        Object.values(citasPorEstado).reduce((a, b) => a + b, 0) -
        citasPorEstado.cancelada,
      citasPorEstado,
      ingresosHoy:
        Math.round((ventas.rows[0].total + pagosOnlineHoy) * 100) / 100,
      ventasHoy: ventas.rows[0].n,
      pagosOnlineHoy,
      productosBajoStock: bajo.rows[0].n,
      estilistas: estilistas.rows,
      ingresos7Dias: dias.rows,
      serviciosTop: top.rows,
    };
  }
}
