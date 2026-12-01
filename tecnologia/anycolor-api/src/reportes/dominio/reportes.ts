// =============================================================
// DOMINIO · Reportes de producción y administración
//  - Producción de una estilista = lo vendido en los ítems que ella atendió (precio con su parte
//    del descuento), solo de ventas finalizadas.
//  - Comisión de servicios = % de comisión de la estilista (usuarios.porcentaje_comision).
//  - Comisión de productos = % de comisión de productos (por defecto 10 %) sobre lo que vendió.
// =============================================================
import { ReglaNegocioError } from '../../citas/dominio/errores';
import { redondear } from '../../compartido/dinero';

export const MAX_DIAS_REPORTE = 366;

export interface Rango {
  desde: string;
  hasta: string;
}

export interface FiltroReporte extends Rango {
  sedeId: string | null;
  personalId?: string;
}

export interface ProduccionPersonal {
  personalId: string;
  nombre: string;
  alias: string | null;
  sede: string | null;
  porcentajeComision: number;
  porcentajeComisionProductos: number;
  servicios: { cantidad: number; monto: number };
  productos: { unidades: number; monto: number };
  /** servicios + productos */
  produccion: number;
  comisionServicios: number;
  comisionProductos: number;
  comisionTotal: number;
  propinas: number;
  porDia: { fecha: string; monto: number }[];
  porServicio: { nombre: string; cantidad: number; monto: number }[];
}

export interface ReporteProduccion {
  desde: string;
  hasta: string;
  sedeId: string | null;
  totales: {
    servicios: number;
    productos: number;
    produccion: number;
    comision: number;
    propinas: number;
  };
  personal: ProduccionPersonal[];
}

export interface ReporteAdmin {
  desde: string;
  hasta: string;
  sedeId: string | null;
  ventas: { finalizadas: number; anuladas: number; pendientes: number };
  ingresos: number;
  ticketPromedio: number;
  descuentos: number;
  propinas: number;
  /** Cobros aplicados por método (incluye puntos) + adelantos pagados online. */
  porMetodo: Record<string, number>;
  porSede: { sedeId: string; sede: string; ventas: number; ingresos: number }[];
  porDia: { fecha: string; ventas: number; ingresos: number }[];
  topServicios: { nombre: string; cantidad: number; monto: number }[];
  topProductos: { nombre: string; cantidad: number; monto: number }[];
  topEstilistas: { personalId: string; nombre: string; monto: number }[];
}

export interface ReporteMio {
  desde: string;
  hasta: string;
  rol: string;
  produccion: ProduccionPersonal;
  caja: {
    ventas: number;
    anuladas: number;
    total: number;
    porMetodo: Record<string, number>;
  } | null;
  asistencia: {
    diasAsistidos: number;
    tardanzas: number;
    tardanzasMayores: number;
    horasExtra: number;
    saldoHoras: number;
  };
}

export interface RepositorioReportes {
  produccion(f: FiltroReporte): Promise<ProduccionPersonal[]>;
  admin(f: FiltroReporte): Promise<ReporteAdmin>;
  caja(cajeroId: string, f: Rango): Promise<NonNullable<ReporteMio['caja']>>;
  asistencia(personalId: string, f: Rango): Promise<ReporteMio['asistencia']>;
}

/** Comisiones de una estilista a partir de lo producido. */
export function calcularComisiones(
  montoServicios: number,
  montoProductos: number,
  pctServicios: number,
  pctProductos: number,
) {
  const comisionServicios = redondear((montoServicios * pctServicios) / 100);
  const comisionProductos = redondear((montoProductos * pctProductos) / 100);
  return {
    comisionServicios,
    comisionProductos,
    comisionTotal: redondear(comisionServicios + comisionProductos),
  };
}

/** El rango debe ser coherente y no abarcar más de un año (protege la base de datos). */
export function validarRango(desde: string, hasta: string): Rango {
  if (hasta < desde)
    throw new ReglaNegocioError('"hasta" no puede ser anterior a "desde"');
  const dias =
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) /
    86_400_000;
  if (dias > MAX_DIAS_REPORTE)
    throw new ReglaNegocioError(
      `El rango no puede pasar de ${MAX_DIAS_REPORTE} días`,
    );
  return { desde, hasta };
}
