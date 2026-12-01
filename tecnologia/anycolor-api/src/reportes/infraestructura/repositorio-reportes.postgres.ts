// =============================================================
// INFRAESTRUCTURA · Reportes en PostgreSQL (todo se agrega en SQL, por sede y rango de fechas)
// =============================================================
import type { Pool } from 'pg';
import { redondear } from '../../compartido/dinero';
import {
  calcularComisiones,
  type FiltroReporte,
  type ProduccionPersonal,
  type Rango,
  type ReporteAdmin,
  type ReporteMio,
  type RepositorioReportes,
} from '../dominio/reportes';

const LIMA = `'America/Lima'`;
// $2 = desde, $3 = hasta (fechas de Lima, inclusive)
const EN_RANGO = `v.creado_en >= ($2::date)::timestamp AT TIME ZONE ${LIMA}
  AND v.creado_en < ($3::date + 1)::timestamp AT TIME ZONE ${LIMA}`;
const EN_SEDE = `($1::uuid IS NULL OR v.sede_id = $1)`;
// Precio del ítem con su parte proporcional del descuento de la venta
const NETO = `COALESCE(i.subtotal * (v.subtotal - v.descuento) / NULLIF(v.subtotal, 0), 0)`;

export class RepositorioReportesPostgres implements RepositorioReportes {
  constructor(private readonly pool: Pool) {}

  async produccion(f: FiltroReporte): Promise<ProduccionPersonal[]> {
    const args = [f.sedeId, f.desde, f.hasta, f.personalId ?? null];
    const [items, propinas] = await Promise.all([
      this.pool.query(
        `SELECT u.id, u.nombre, u.alias, s.nombre AS sede,
                u.porcentaje_comision::float AS pct_serv,
                u.porcentaje_comision_productos::float AS pct_prod,
                i.tipo, i.descripcion,
                to_char((v.creado_en AT TIME ZONE ${LIMA})::date, 'YYYY-MM-DD') AS dia,
                sum(i.cantidad)::int AS cantidad, sum(${NETO})::float AS monto
         FROM venta_items i
         JOIN ventas v ON v.id = i.venta_id
         JOIN usuarios u ON u.id = i.estilista_id
         LEFT JOIN sedes s ON s.id = u.sede_id
         WHERE v.estado = 'finalizada' AND ${EN_SEDE} AND ${EN_RANGO}
           AND ($4::uuid IS NULL OR i.estilista_id = $4)
         GROUP BY u.id, u.nombre, u.alias, s.nombre, u.porcentaje_comision,
                  u.porcentaje_comision_productos, i.tipo, i.descripcion, dia`,
        args,
      ),
      this.pool.query<{ personal_id: string; monto: number }>(
        `SELECT pr.personal_id, sum(pr.monto)::float AS monto
         FROM venta_propinas pr JOIN ventas v ON v.id = pr.venta_id
         WHERE v.estado = 'finalizada' AND ${EN_SEDE} AND ${EN_RANGO}
           AND ($4::uuid IS NULL OR pr.personal_id = $4)
         GROUP BY pr.personal_id`,
        args,
      ),
    ]);

    const mapa = new Map<string, ProduccionPersonal>();
    const dias = new Map<string, Map<string, number>>();
    const servs = new Map<
      string,
      Map<string, { cantidad: number; monto: number }>
    >();
    const nuevo = (r: {
      id: string;
      nombre: string;
      alias: string | null;
      sede: string | null;
      pct_serv: number;
      pct_prod: number;
    }): ProduccionPersonal => ({
      personalId: r.id,
      nombre: r.nombre,
      alias: r.alias,
      sede: r.sede,
      porcentajeComision: r.pct_serv,
      porcentajeComisionProductos: r.pct_prod,
      servicios: { cantidad: 0, monto: 0 },
      productos: { unidades: 0, monto: 0 },
      produccion: 0,
      comisionServicios: 0,
      comisionProductos: 0,
      comisionTotal: 0,
      propinas: 0,
      porDia: [],
      porServicio: [],
    });

    for (const r of items.rows) {
      const p = mapa.get(r.id) ?? nuevo(r);
      mapa.set(r.id, p);
      if (r.tipo === 'servicio') {
        p.servicios.cantidad += r.cantidad;
        p.servicios.monto += r.monto;
        const s = servs.get(r.id) ?? new Map();
        const x = s.get(r.descripcion) ?? { cantidad: 0, monto: 0 };
        x.cantidad += r.cantidad;
        x.monto += r.monto;
        s.set(r.descripcion, x);
        servs.set(r.id, s);
      } else {
        p.productos.unidades += r.cantidad;
        p.productos.monto += r.monto;
      }
      const d = dias.get(r.id) ?? new Map();
      d.set(r.dia, (d.get(r.dia) ?? 0) + r.monto);
      dias.set(r.id, d);
    }
    for (const pr of propinas.rows) {
      const p = mapa.get(pr.personal_id);
      if (p) p.propinas = redondear(pr.monto);
    }

    for (const [id, p] of mapa) {
      p.servicios.monto = redondear(p.servicios.monto);
      p.productos.monto = redondear(p.productos.monto);
      p.produccion = redondear(p.servicios.monto + p.productos.monto);
      Object.assign(
        p,
        calcularComisiones(
          p.servicios.monto,
          p.productos.monto,
          p.porcentajeComision,
          p.porcentajeComisionProductos,
        ),
      );
      p.porDia = [...(dias.get(id) ?? [])]
        .map(([fecha, monto]) => ({ fecha, monto: redondear(monto) }))
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
      p.porServicio = [...(servs.get(id) ?? [])]
        .map(([nombre, x]) => ({
          nombre,
          cantidad: x.cantidad,
          monto: redondear(x.monto),
        }))
        .sort((a, b) => b.monto - a.monto);
    }
    return [...mapa.values()].sort((a, b) => b.produccion - a.produccion);
  }

  async admin(f: FiltroReporte): Promise<ReporteAdmin> {
    const args = [f.sedeId, f.desde, f.hasta];
    const [
      estados,
      total,
      metodos,
      sedes,
      dias,
      servicios,
      productos,
      estilistas,
    ] = await Promise.all([
      this.pool.query<{ estado: string; n: number }>(
        `SELECT v.estado, count(*)::int AS n FROM ventas v WHERE ${EN_SEDE} AND ${EN_RANGO} GROUP BY v.estado`,
        args,
      ),
      this.pool.query(
        `SELECT COALESCE(sum(v.total), 0)::float AS ingresos, COALESCE(sum(v.descuento), 0)::float AS descuentos,
                  COALESCE(sum(v.propinas), 0)::float AS propinas, COALESCE(sum(v.adelanto), 0)::float AS adelantos
           FROM ventas v WHERE v.estado = 'finalizada' AND ${EN_SEDE} AND ${EN_RANGO}`,
        args,
      ),
      this.pool.query<{ metodo: string; monto: number }>(
        `SELECT p.metodo, sum(p.monto)::float AS monto FROM venta_pagos p JOIN ventas v ON v.id = p.venta_id
           WHERE v.estado <> 'anulada' AND ${EN_SEDE}
             AND p.creado_en >= ($2::date)::timestamp AT TIME ZONE ${LIMA}
             AND p.creado_en < ($3::date + 1)::timestamp AT TIME ZONE ${LIMA}
           GROUP BY p.metodo`,
        args,
      ),
      this.pool.query(
        `SELECT s.id AS "sedeId", s.nombre AS sede, count(*)::int AS ventas, sum(v.total)::float AS ingresos
           FROM ventas v JOIN sedes s ON s.id = v.sede_id
           WHERE v.estado = 'finalizada' AND ${EN_SEDE} AND ${EN_RANGO}
           GROUP BY s.id, s.nombre ORDER BY ingresos DESC`,
        args,
      ),
      this.pool.query(
        `SELECT to_char((v.creado_en AT TIME ZONE ${LIMA})::date, 'YYYY-MM-DD') AS fecha,
                  count(*)::int AS ventas, sum(v.total)::float AS ingresos
           FROM ventas v WHERE v.estado = 'finalizada' AND ${EN_SEDE} AND ${EN_RANGO}
           GROUP BY fecha ORDER BY fecha`,
        args,
      ),
      this.tops('servicio', args),
      this.tops('producto', args),
      this.pool.query(
        `SELECT u.id AS "personalId", u.nombre, sum(${NETO})::float AS monto
           FROM venta_items i JOIN ventas v ON v.id = i.venta_id JOIN usuarios u ON u.id = i.estilista_id
           WHERE v.estado = 'finalizada' AND ${EN_SEDE} AND ${EN_RANGO}
           GROUP BY u.id, u.nombre ORDER BY monto DESC LIMIT 5`,
        args,
      ),
    ]);

    const conteo = { finalizadas: 0, anuladas: 0, pendientes: 0 };
    for (const e of estados.rows)
      conteo[
        e.estado === 'finalizada'
          ? 'finalizadas'
          : e.estado === 'anulada'
            ? 'anuladas'
            : 'pendientes'
      ] = e.n;
    const t = total.rows[0];
    const porMetodo: Record<string, number> = {};
    for (const m of metodos.rows) porMetodo[m.metodo] = redondear(m.monto);
    if (t.adelantos > 0) porMetodo['adelanto'] = redondear(t.adelantos);
    return {
      desde: f.desde,
      hasta: f.hasta,
      sedeId: f.sedeId,
      ventas: conteo,
      ingresos: redondear(t.ingresos),
      ticketPromedio: conteo.finalizadas
        ? redondear(t.ingresos / conteo.finalizadas)
        : 0,
      descuentos: redondear(t.descuentos),
      propinas: redondear(t.propinas),
      porMetodo,
      porSede: sedes.rows,
      porDia: dias.rows,
      topServicios: servicios.rows,
      topProductos: productos.rows,
      topEstilistas: estilistas.rows,
    };
  }

  private tops(tipo: 'servicio' | 'producto', args: unknown[]) {
    return this.pool.query(
      `SELECT i.descripcion AS nombre, sum(i.cantidad)::int AS cantidad, sum(${NETO})::float AS monto
       FROM venta_items i JOIN ventas v ON v.id = i.venta_id
       WHERE i.tipo = '${tipo}' AND v.estado = 'finalizada' AND ${EN_SEDE} AND ${EN_RANGO}
       GROUP BY i.descripcion ORDER BY cantidad DESC, monto DESC LIMIT 5`,
      args,
    );
  }

  async caja(cajeroId: string, f: Rango) {
    const args = [null, f.desde, f.hasta, cajeroId];
    const [v, m] = await Promise.all([
      this.pool.query(
        `SELECT count(*) FILTER (WHERE v.estado = 'finalizada')::int AS ventas,
                count(*) FILTER (WHERE v.estado = 'anulada')::int AS anuladas,
                COALESCE(sum(v.total) FILTER (WHERE v.estado = 'finalizada'), 0)::float AS total
         FROM ventas v WHERE ${EN_SEDE} AND ${EN_RANGO} AND v.cajero_id = $4`,
        args,
      ),
      this.pool.query<{ metodo: string; monto: number }>(
        `SELECT p.metodo, sum(p.monto)::float AS monto FROM venta_pagos p JOIN ventas v ON v.id = p.venta_id
         WHERE v.estado <> 'anulada' AND v.cajero_id = $4 AND ${EN_SEDE}
           AND p.creado_en >= ($2::date)::timestamp AT TIME ZONE ${LIMA}
           AND p.creado_en < ($3::date + 1)::timestamp AT TIME ZONE ${LIMA}
         GROUP BY p.metodo`,
        args,
      ),
    ]);
    const porMetodo: Record<string, number> = {};
    for (const x of m.rows) porMetodo[x.metodo] = redondear(x.monto);
    return {
      ventas: v.rows[0].ventas,
      anuladas: v.rows[0].anuladas,
      total: redondear(v.rows[0].total),
      porMetodo,
    };
  }

  async asistencia(personalId: string, f: Rango) {
    const { rows } = await this.pool.query(
      `SELECT count(*)::int AS dias,
              count(*) FILTER (WHERE tardanza_min > 0)::int AS tardanzas,
              count(*) FILTER (WHERE tardanza_min > 10)::int AS mayores,
              COALESCE(sum(horas_extra), 0)::float AS extra,
              COALESCE(sum(horas_trabajadas - horas_programadas), 0)::float AS saldo
       FROM asistencia WHERE personal_id = $1 AND fecha BETWEEN $2::date AND $3::date AND salida IS NOT NULL`,
      [personalId, f.desde, f.hasta],
    );
    const r = rows[0];
    return {
      diasAsistidos: r.dias,
      tardanzas: r.tardanzas,
      tardanzasMayores: r.mayores,
      horasExtra: redondear(r.extra),
      saldoHoras: redondear(r.saldo),
    } satisfies ReporteMio['asistencia'];
  }
}
