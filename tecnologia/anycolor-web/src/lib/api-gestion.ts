// =============================================================
// Cliente de la API de gestión (fase 1): personal, clientas, puntos, ventas, caja, asistencia y reportes.
// Contrato: docs/06-sprint3-integracion-despliegue/04-api-fase1-gestion.md
// =============================================================
import { pedir, type Rol } from './api';

export type MetodoVenta = 'efectivo' | 'yape' | 'plin' | 'tarjeta' | 'transferencia' | 'puntos' | 'dolar' | 'mercadopago';
export type EstadoVenta = 'pendiente' | 'finalizada' | 'anulada';

export const METODOS_VENTA: { valor: MetodoVenta; texto: string }[] = [
  { valor: 'efectivo', texto: 'Efectivo' },
  { valor: 'yape', texto: 'Yape' },
  { valor: 'plin', texto: 'Plin' },
  { valor: 'tarjeta', texto: 'Tarjeta' },
  { valor: 'transferencia', texto: 'Transferencia' },
  { valor: 'puntos', texto: 'Puntos' },
  { valor: 'dolar', texto: 'Dólar' },
  { valor: 'mercadopago', texto: 'Mercado Pago' },
];
export const nombreMetodo = (m: string) =>
  METODOS_VENTA.find((x) => x.valor === m)?.texto ?? (m === 'mixto' ? 'Mixto' : m === 'adelanto' ? 'Adelanto' : m);

export interface Trabajador {
  id: string; alias: string | null; nombres: string | null; apellidos: string | null; nombre: string; dni: string | null; email: string;
  rol: Rol; sedeId: string | null; sede: string | null; porcentajeComision: number; porcentajeComisionProductos: number;
  horaEntrada: string | null; horaSalida: string | null; diaDescanso: number | null; telefono: string | null;
}
export interface DatosTrabajador {
  alias: string; nombres: string; apellidos: string; dni: string; rol: Rol; sedeId?: string;
  porcentajeComision: number; porcentajeComisionProductos: number;
  horaEntrada?: string; horaSalida?: string; diaDescanso?: number | null; telefono?: string;
}
export interface MiembroEquipo { id: string; alias: string | null; nombre: string; rol: Rol; sedeId: string | null }

export interface ClientaLista {
  id: string; nombre: string; dni: string | null; email: string; telefono: string | null; puntos: number;
  totalCitas?: number; ultimaVisita?: string | null; totalPagado?: number; servicioFavorito?: string | null;
}
export interface FichaClienta extends ClientaLista {
  puntosEnSoles: number; qrToken: string;
  ultimasCitas: { id: string; inicio: string; estado: string; servicio?: string; estilista?: string }[];
  ultimasCompras: { id: string; correlativo?: string; fecha: string; total: number; estado?: string; metodoPago?: string }[];
}
export interface MovimientoPuntos {
  id: string; tipo: 'bono' | 'acumulado' | 'canje' | 'anulacion' | 'ajuste'; puntos: number; saldoDespues: number;
  detalle: string | null; ventaId: string | null; fecha: string;
}
export interface DatosClienta { nombre: string; email: string; dni?: string; telefono?: string; clave?: string }

export interface ItemVentaDetalle {
  descripcion: string; cantidad: number; precioUnitario: number; subtotal: number; tipo?: 'servicio' | 'producto';
  estilistaId?: string | null; estilista?: string | null;
}
export interface PagoVenta { metodo: MetodoVenta; monto: number; recibido?: number | null; referencia?: string | null }
export interface VentaDetalle {
  id: string; correlativo: string; estado: EstadoVenta; fecha: string;
  subtotal: number; descuento: number; propinas: number; total: number; adelanto: number; saldo: number; vuelto: number;
  metodoPago: string; items: ItemVentaDetalle[]; pagos: PagoVenta[];
  propinasDetalle: { personalId: string; personal: string; monto: number }[];
  vale: { personalId: string; personal: string; monto: number } | null;
  cliente: { id: string; nombre: string } | null; personalCliente: { id?: string; nombre: string } | null;
  cajero: string; sede: string; sedeId: string; citaId: string | null; notas: string | null;
  puntosGanados: number; puntosCanjeados: number;
  anulacion: { motivo: string; fecha?: string; por?: string } | null;
}
export interface VentaFila {
  id: string; correlativo: string; estado: EstadoVenta; fecha: string; total: number; adelanto: number; saldo: number;
  metodoPago: string; cajero: string; sede: string; cliente: string | null; items: { descripcion: string; cantidad: number }[];
}
export interface PaginaVentas { items: VentaFila[]; total: number; pagina: number; limite: number; paginas: number; totalMonto: number }
export interface FiltroVentas {
  desde?: string; hasta?: string; sedeId?: string; cajeroId?: string; metodo?: string; estado?: string; q?: string; pagina?: number; limite?: number;
}

export interface CuerpoVenta {
  sedeId?: string; citaId?: string; clienteId?: string; personalClienteId?: string;
  items: { tipo: 'servicio' | 'producto'; servicioId?: string; productoId?: string; cantidad: number; estilistaId?: string }[];
  descuento?: { tipo: 'monto' | 'porcentaje'; valor: number };
  propinas?: { personalId: string; monto: number }[];
  pagos?: { metodo: MetodoVenta; monto: number; referencia?: string }[];
  vale?: { personalId: string; monto: number };
  notas?: string; pendiente?: boolean;
}
export interface Cobro { cobroId: string; ventaId: string; monto: number; proveedor: string; estado: 'pendiente' | 'aprobado' | 'rechazado'; urlPago: string }

export interface ResumenCaja {
  fecha: string; sedeId: string | null; ventas: { finalizadas: number; pendientes: number; anuladas: number };
  totalVendido: number; porMetodo: Record<string, number>; adelantosAplicados: number; descuentos: number;
  propinas: { total: number; porPersonal: { personalId?: string; personal: string; monto: number }[] };
  vales: { total: number; detalle: { venta: string; personal: string; monto: number }[] };
  vueltos: number; efectivoNeto: number;
}

export interface FilaAsistencia {
  id: string; personalId: string; personal: string; alias: string | null; sedeId: string | null; fecha: string;
  entrada: string | null; salida: string | null; tardanzaMin: number; tardanzaMayor: boolean;
  horasProgramadas: number; horasTrabajadas: number; horasExtra: number; observacion: string | null;
}
export interface PersonaHorasExtra {
  personalId: string; personal: string; alias: string | null; sedeId: string | null; diasAsistidos: number; tardanzas: number;
  tardanzasMayores: number; minutosTarde: number; horasProgramadas: number; horasTrabajadas: number; horasExtra: number; saldoHoras: number;
}

export interface ProduccionPersona {
  personalId: string; nombre: string; alias: string | null; sede: string | null; porcentajeComision: number; porcentajeComisionProductos: number;
  servicios: { cantidad: number; monto: number }; productos: { unidades: number; monto: number }; produccion: number;
  comisionServicios: number; comisionProductos: number; comisionTotal: number; propinas: number;
  porDia: { fecha: string; monto: number }[]; porServicio: { nombre: string; cantidad: number; monto: number }[];
}
export interface ReporteProduccion {
  desde: string; hasta: string; sedeId: string | null;
  totales: { servicios: number; productos: number; produccion: number; comision: number; propinas: number };
  personal: ProduccionPersona[];
}
export interface Ranking { nombre: string; cantidad?: number; monto?: number; ingresos?: number }
export interface ReporteAdmin {
  ventas: { finalizadas: number; anuladas: number; pendientes: number }; ingresos: number; ticketPromedio: number; descuentos: number; propinas: number;
  porMetodo: Record<string, number>; porSede: { sedeId: string; sede: string; ventas: number; ingresos: number }[];
  porDia: { fecha: string; ventas: number; ingresos: number }[];
  topServicios: Ranking[]; topProductos: Ranking[]; topEstilistas: Ranking[];
}
export interface MiReporte {
  rol: Rol; produccion: ProduccionPersona;
  caja: { ventas: number; anuladas: number; total: number; porMetodo: Record<string, number> } | null;
  asistencia: { diasAsistidos: number; tardanzas: number; tardanzasMayores: number; horasExtra: number; saldoHoras: number };
}

function qs(params: Record<string, string | number | undefined | null>) {
  const limpio = Object.entries(params).filter((p): p is [string, string | number] => p[1] !== undefined && p[1] !== null && p[1] !== '');
  return limpio.length ? `?${new URLSearchParams(limpio.map(([k, v]) => [k, String(v)]))}` : '';
}
const id = encodeURIComponent;
type Marca = { personalId?: string; hora?: string; fecha?: string };

export const gestion = {
  // Auth
  cambiarClave: (claveActual: string, claveNueva: string) => pedir<{ ok: true }>('PATCH', '/auth/clave', { claveActual, claveNueva }),

  // Personal
  personal: (p: { sedeId?: string; q?: string } = {}) => pedir<Trabajador[]>('GET', `/personal${qs(p)}`),
  equipo: (sedeId?: string) => pedir<MiembroEquipo[]>('GET', `/personal/equipo${qs({ sedeId })}`),
  crearPersonal: (d: DatosTrabajador) => pedir<Trabajador>('POST', '/personal', d),
  editarPersonal: (i: string, d: Partial<DatosTrabajador>) => pedir<Trabajador>('PATCH', `/personal/${id(i)}`, d),
  eliminarPersonal: (i: string) => pedir<void>('DELETE', `/personal/${id(i)}`),
  papeleraPersonal: (sedeId?: string) => pedir<Trabajador[]>('GET', `/personal/papelera${qs({ sedeId })}`),
  restaurarPersonal: (i: string) => pedir<Trabajador>('POST', `/personal/${id(i)}/restaurar`),

  // Clientas
  clientas: (q?: string) => pedir<ClientaLista[]>('GET', `/clientas${qs({ q: q?.trim() })}`),
  crearClienta: (d: DatosClienta) => pedir<ClientaLista & { claveTemporal?: string }>('POST', '/clientas', d),
  editarClienta: (i: string, d: Partial<DatosClienta>) => pedir<ClientaLista>('PATCH', `/clientas/${id(i)}`, d),
  eliminarClienta: (i: string) => pedir<void>('DELETE', `/clientas/${id(i)}`),
  papeleraClientas: () => pedir<ClientaLista[]>('GET', '/clientas/papelera'),
  restaurarClienta: (i: string) => pedir<ClientaLista>('POST', `/clientas/${id(i)}/restaurar`),
  restablecerClave: (i: string) => pedir<{ claveTemporal: string }>('POST', `/clientas/${id(i)}/restablecer-clave`),
  fichaClienta: (i: string) => pedir<FichaClienta>('GET', `/clientas/${id(i)}`),
  fichaPorQr: (token: string) => pedir<FichaClienta>('GET', `/clientas/qr/${id(token.trim())}`),
  puntosClienta: (i: string) => pedir<MovimientoPuntos[]>('GET', `/clientas/${id(i)}/puntos`),
  miQr: () => pedir<{ qrToken: string; nombre: string; puntos: number; puntosEnSoles: number }>('GET', '/clientas/mi-qr'),

  // Ventas y caja
  crearVenta: (c: CuerpoVenta) => pedir<VentaDetalle>('POST', '/ventas', c),
  venta: (i: string) => pedir<VentaDetalle>('GET', `/ventas/${id(i)}`),
  ventas: (f: FiltroVentas) => pedir<PaginaVentas>('GET', `/ventas${qs({ ...f, pagina: f.pagina ?? 1 })}`),
  pagarVenta: (i: string, pagos: { metodo: MetodoVenta; monto: number; referencia?: string }[]) => pedir<VentaDetalle>('POST', `/ventas/${id(i)}/pagos`, { pagos }),
  anularVenta: (i: string, motivo: string) => pedir<VentaDetalle>('POST', `/ventas/${id(i)}/anular`, { motivo }),
  cobroPasarela: (i: string) => pedir<Cobro>('POST', `/ventas/${id(i)}/cobro-pasarela`),
  estadoCobro: (cobroId: string) => pedir<Cobro>('GET', `/ventas/cobros/${id(cobroId)}`),
  simularCobro: (cobroId: string, resultado: 'aprobado' | 'rechazado') =>
    pedir<Cobro>('POST', `/ventas/cobros/${id(cobroId)}/simular`, { resultado }),
  resumenCaja: (fecha: string, sedeId?: string) => pedir<ResumenCaja>('GET', `/caja/resumen${qs({ fecha, sedeId })}`),

  // Asistencia
  marcarEntrada: (d: Marca = {}) => pedir<FilaAsistencia>('POST', '/asistencia/entrada', Object.keys(d).length ? d : undefined),
  marcarSalida: (d: Marca = {}) => pedir<FilaAsistencia>('POST', '/asistencia/salida', Object.keys(d).length ? d : undefined),
  asistencia: (p: { desde?: string; hasta?: string; sedeId?: string; personal?: string }) => pedir<FilaAsistencia[]>('GET', `/asistencia${qs(p)}`),
  horasExtra: (p: { periodo: string; sedeId?: string; personal?: string }) =>
    pedir<{ periodo: string; personas: PersonaHorasExtra[] }>('GET', `/asistencia/horas-extra${qs(p)}`),

  // Reportes
  reporteProduccion: (p: { desde?: string; hasta?: string; sedeId?: string; personal?: string }) => pedir<ReporteProduccion>('GET', `/reportes/produccion${qs(p)}`),
  reporteAdmin: (p: { desde?: string; hasta?: string; sedeId?: string }) => pedir<ReporteAdmin>('GET', `/reportes/admin${qs(p)}`),
  miReporte: (p: { desde?: string; hasta?: string }) => pedir<MiReporte>('GET', `/reportes/mi-reporte${qs(p)}`),
};

// Aviso de "cambiar la clave" tras ingresar con una clave temporal: vive solo en esta pestaña.
const MARCA_CLAVE = 'anycolor.cambiarClave';
export function exigirCambioClave(si: boolean) {
  try {
    if (si) window.sessionStorage.setItem(MARCA_CLAVE, '1');
    else window.sessionStorage.removeItem(MARCA_CLAVE);
  } catch { /* almacenamiento bloqueado */ }
}
export function cambioClavePendiente() {
  try { return typeof window !== 'undefined' && window.sessionStorage.getItem(MARCA_CLAVE) === '1'; } catch { return false; }
}
