// =============================================================
// APLICACIÓN · Casos de uso de reportes (producción, administración y "mi reporte")
// =============================================================
import type { UsuarioToken } from '../../auth/autorizacion';
import { redondear } from '../../compartido/dinero';
import {
  validarRango,
  type ProduccionPersonal,
  type ReporteAdmin,
  type ReporteMio,
  type ReporteProduccion,
  type RepositorioReportes,
} from '../dominio/reportes';

export class ReportesCasoUso {
  constructor(private readonly repo: RepositorioReportes) {}

  async produccion(f: {
    desde: string;
    hasta: string;
    sedeId: string | null;
    personalId?: string;
  }): Promise<ReporteProduccion> {
    validarRango(f.desde, f.hasta);
    const personal = await this.repo.produccion(f);
    const suma = (fn: (p: ProduccionPersonal) => number) =>
      redondear(personal.reduce((s, p) => s + fn(p), 0));
    return {
      desde: f.desde,
      hasta: f.hasta,
      sedeId: f.sedeId,
      totales: {
        servicios: suma((p) => p.servicios.monto),
        productos: suma((p) => p.productos.monto),
        produccion: suma((p) => p.produccion),
        comision: suma((p) => p.comisionTotal),
        propinas: suma((p) => p.propinas),
      },
      personal,
    };
  }

  admin(f: {
    desde: string;
    hasta: string;
    sedeId: string | null;
  }): Promise<ReporteAdmin> {
    validarRango(f.desde, f.hasta);
    return this.repo.admin(f);
  }

  /** Lo propio: producción y comisión, caja (si vende) y asistencia. */
  async miReporte(
    u: UsuarioToken,
    rango: { desde: string; hasta: string },
  ): Promise<ReporteMio> {
    validarRango(rango.desde, rango.hasta);
    const [prod, asistencia, caja] = await Promise.all([
      this.repo.produccion({ ...rango, sedeId: null, personalId: u.sub }),
      this.repo.asistencia(u.sub, rango),
      u.rol === 'ESTILISTA' ? null : this.repo.caja(u.sub, rango),
    ]);
    const vacio: ProduccionPersonal = {
      personalId: u.sub,
      nombre: u.nombre,
      alias: null,
      sede: null,
      porcentajeComision: 0,
      porcentajeComisionProductos: 0,
      servicios: { cantidad: 0, monto: 0 },
      productos: { unidades: 0, monto: 0 },
      produccion: 0,
      comisionServicios: 0,
      comisionProductos: 0,
      comisionTotal: 0,
      propinas: 0,
      porDia: [],
      porServicio: [],
    };
    return {
      ...rango,
      rol: u.rol,
      produccion: prod[0] ?? vacio,
      caja,
      asistencia,
    };
  }
}
