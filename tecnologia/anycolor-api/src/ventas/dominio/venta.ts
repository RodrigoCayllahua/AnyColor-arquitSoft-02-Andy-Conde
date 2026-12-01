// =============================================================
// DOMINIO · Ventas de caja (POS): reglas de totales, descuento, pagos múltiples y vuelto
// =============================================================
import {
  CitaYaAtendidaError,
  ReglaNegocioError,
} from '../../citas/dominio/errores';
import { redondear } from '../../compartido/dinero';

export type MetodoPago =
  | 'efectivo'
  | 'yape'
  | 'plin'
  | 'tarjeta'
  | 'transferencia'
  | 'puntos'
  | 'dolar'
  | 'mercadopago';
export const METODOS_PAGO: MetodoPago[] = [
  'efectivo',
  'yape',
  'plin',
  'tarjeta',
  'transferencia',
  'puntos',
  'dolar',
  'mercadopago',
];

export type EstadoVenta = 'pendiente' | 'finalizada' | 'anulada';

/** Lo que pide la cajera: solo qué y cuánto; los precios los pone el servidor. */
export type ItemPedido =
  | {
      tipo: 'producto';
      productoId: string;
      cantidad: number;
      /** Quien vendió el producto (comisión por productos). */
      estilistaId?: string;
    }
  | {
      tipo: 'servicio';
      servicioId: string;
      cantidad: number;
      /** Quien atendió el servicio (producción y comisión). */
      estilistaId?: string;
    };

export interface PagoPedido {
  metodo: MetodoPago;
  monto: number;
  referencia?: string;
}

export interface DescuentoPedido {
  tipo: 'monto' | 'porcentaje';
  valor: number;
}

export interface PropinaPedido {
  personalId: string;
  monto: number;
}

/** Vale: efectivo que sale de la caja hacia un trabajador (préstamo). */
export interface ValePedido {
  personalId: string;
  monto: number;
}

export interface PedidoVenta {
  sedeId: string;
  cajeroId: string;
  items: ItemPedido[];
  /** Atajo: un solo método que paga todo lo que falta cobrar. */
  metodoPago?: MetodoPago;
  /** Pagos múltiples; deben cubrir el total (el vuelto sale del efectivo). */
  pagos?: PagoPedido[];
  citaId?: string;
  /** Clienta registrada (acumula y canjea puntos). */
  clienteId?: string;
  /** Venta a un trabajador (no acumula puntos). */
  personalClienteId?: string;
  descuento?: DescuentoPedido;
  propinas?: PropinaPedido[];
  vale?: ValePedido;
  notas?: string;
  /** Registrar sin cobrar: se paga después (pagos o pasarela). */
  pendiente?: boolean;
}

export interface ItemVendido {
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  tipo?: 'producto' | 'servicio';
  estilistaId?: string | null;
  estilista?: string | null;
}

export interface PagoAplicado {
  metodo: MetodoPago;
  monto: number;
  recibido: number;
  referencia: string | null;
}

export interface VentaRegistrada {
  id: string;
  correlativo: string;
  estado: EstadoVenta;
  fecha: string;
  subtotal: number;
  descuento: number;
  propinas: number;
  total: number;
  /** Pago adelantado de la cita que se descontó del total (0 si no hubo). */
  adelanto: number;
  /** Lo que falta cobrar en caja: max(total - adelanto, 0). */
  saldo: number;
  vuelto: number;
  metodoPago: MetodoPago | 'mixto';
  items: ItemVendido[];
  pagos: PagoAplicado[];
  propinasDetalle: { personalId: string; personal: string; monto: number }[];
  vale: { personalId: string; personal: string; monto: number } | null;
  cliente: { id: string; nombre: string } | null;
  personalCliente: { id: string; nombre: string } | null;
  cajero: string;
  sede: string;
  sedeId: string;
  citaId: string | null;
  notas: string | null;
  puntosGanados: number;
  puntosCanjeados: number;
  anulacion: { fecha: string; por: string; motivo: string } | null;
}

export interface VentaListada {
  id: string;
  correlativo: string;
  estado: EstadoVenta;
  fecha: string;
  total: number;
  adelanto: number;
  saldo: number;
  metodoPago: string;
  cajero: string;
  sede: string;
  cliente: string | null;
  items: ItemVendido[];
}

export interface FiltroVentas {
  sedeId: string | null;
  desde: string;
  hasta: string;
  cajeroId?: string;
  metodo?: MetodoPago;
  estado?: EstadoVenta;
  q?: string;
  pagina: number;
  limite: number;
}

export interface ResumenCaja {
  fecha: string;
  sedeId: string | null;
  ventas: { finalizadas: number; pendientes: number; anuladas: number };
  totalVendido: number;
  porMetodo: Record<MetodoPago, number>;
  adelantosAplicados: number;
  descuentos: number;
  propinas: {
    total: number;
    porPersonal: { personal: string; monto: number }[];
  };
  vales: {
    total: number;
    detalle: { venta: string; personal: string; monto: number }[];
  };
  vueltos: number;
  /** Efectivo cobrado menos los vales entregados (sin contar el saldo inicial). */
  efectivoNeto: number;
}

export interface CobroPasarela {
  cobroId: string;
  ventaId: string;
  monto: number;
  proveedor: string;
  estado: 'pendiente' | 'aprobado' | 'rechazado';
  urlPago?: string;
}

// ---------- Reglas puras

/** Saldo por cobrar: el adelanto se descuenta del total y nunca queda negativo. */
export function calcularSaldo(total: number, adelanto: number): number {
  return Math.max(redondear(total - adelanto), 0);
}

/** Una cita se atiende (y se cobra) una sola vez. */
export function exigirCitaSinAtender(yaAtendida: boolean): void {
  if (yaAtendida) throw new CitaYaAtendidaError('Esta cita ya fue atendida');
}

/** Descuento en soles: monto fijo o porcentaje, nunca más que el subtotal. */
export function calcularDescuento(
  subtotal: number,
  d?: DescuentoPedido,
): number {
  if (!d || d.valor <= 0) return 0;
  if (d.tipo === 'porcentaje') {
    if (d.valor > 100)
      throw new ReglaNegocioError('El descuento no puede pasar del 100 %');
    return redondear((subtotal * d.valor) / 100);
  }
  return Math.min(subtotal, redondear(d.valor));
}

/** total = subtotal - descuento + propinas (las propinas se cobran junto con la venta). */
export function calcularTotal(
  subtotal: number,
  descuento: number,
  propinas: number,
): number {
  return redondear(Math.max(subtotal - descuento, 0) + propinas);
}

/** Reparte el descuento entre los ítems en proporción a su precio (el último absorbe el redondeo). */
export function repartirDescuento(
  subtotales: number[],
  descuento: number,
): number[] {
  const suma = subtotales.reduce((a, b) => a + b, 0);
  if (suma <= 0 || descuento <= 0) return [...subtotales];
  let restante = descuento;
  return subtotales.map((s, i) => {
    const parte =
      i === subtotales.length - 1
        ? restante
        : redondear((descuento * s) / suma);
    restante = redondear(restante - parte);
    return redondear(s - parte);
  });
}

export interface ResultadoPagos {
  aplicados: PagoAplicado[];
  /** Total aplicado a la venta (sin el vuelto). */
  totalAplicado: number;
  vuelto: number;
}

/**
 * Valida y reparte los pagos contra lo que falta cobrar.
 * - Con `completo` los pagos deben cubrir todo; sin él pueden ser parciales.
 * - Solo el efectivo puede exceder lo que falta (da vuelto); los demás métodos no.
 */
export function resolverPagos(
  pagos: PagoPedido[],
  porCobrar: number,
  completo: boolean,
): ResultadoPagos {
  if (pagos.some((p) => !METODOS_PAGO.includes(p.metodo)))
    throw new ReglaNegocioError('Método de pago no válido');
  if (pagos.some((p) => !(p.monto > 0)))
    throw new ReglaNegocioError('Cada pago debe ser mayor a cero');
  const efectivo = redondear(
    pagos
      .filter((p) => p.metodo === 'efectivo')
      .reduce((s, p) => s + p.monto, 0),
  );
  const otros = redondear(
    pagos
      .filter((p) => p.metodo !== 'efectivo')
      .reduce((s, p) => s + p.monto, 0),
  );
  const recibido = redondear(efectivo + otros);
  const falta = redondear(porCobrar);

  if (otros > falta + 0.001)
    throw new ReglaNegocioError(
      'Los pagos que no son en efectivo no pueden superar lo que falta cobrar',
    );
  if (completo && recibido + 0.001 < falta)
    throw new ReglaNegocioError(
      `Los pagos no cubren el total: faltan S/ ${redondear(falta - recibido).toFixed(2)}`,
    );
  if (!completo && recibido > falta + 0.001 && efectivo === 0)
    throw new ReglaNegocioError('Los pagos superan lo que falta cobrar');

  const vuelto = recibido > falta ? redondear(recibido - falta) : 0;
  if (vuelto > efectivo + 0.001)
    throw new ReglaNegocioError('El vuelto solo puede salir del efectivo');

  // El vuelto se descuenta de la(s) línea(s) de efectivo
  let porDescontar = vuelto;
  const aplicados: PagoAplicado[] = [];
  for (const p of pagos) {
    let monto = redondear(p.monto);
    if (p.metodo === 'efectivo' && porDescontar > 0) {
      const quitar = Math.min(monto, porDescontar);
      monto = redondear(monto - quitar);
      porDescontar = redondear(porDescontar - quitar);
    }
    if (monto > 0)
      aplicados.push({
        metodo: p.metodo,
        monto,
        recibido: redondear(p.monto),
        referencia: p.referencia?.trim() || null,
      });
  }
  return {
    aplicados,
    totalAplicado: redondear(aplicados.reduce((s, p) => s + p.monto, 0)),
    vuelto,
  };
}

/** Método que se guarda en la venta: el único usado, o 'mixto' si hubo varios. */
export function metodoPrincipal(
  pagos: { metodo: MetodoPago }[],
  porDefecto: MetodoPago = 'efectivo',
): MetodoPago | 'mixto' {
  const distintos = new Set(pagos.map((p) => p.metodo));
  if (distintos.size > 1) return 'mixto';
  return pagos[0]?.metodo ?? porDefecto;
}

/** Lo que ve la caja al consultar un código de pago. */
export interface AtencionPorCodigo {
  cita: {
    id: string;
    cliente: string;
    servicio: string;
    servicioId: string;
    estilista: string;
    inicio: string;
    estado: string;
    sede: string;
    sedeId: string;
  };
  pago: { codigo: string; monto: number; estado: string };
  yaAtendida: boolean;
}

/** Puerto: la implementación (PostgreSQL) guarda cada operación en una sola transacción. */
export interface RepositorioVentas {
  registrar(pedido: PedidoVenta): Promise<VentaRegistrada>;
  atencionPorCodigo(codigo: string): Promise<AtencionPorCodigo | null>;
  listar(
    filtro: FiltroVentas,
  ): Promise<{ filas: VentaListada[]; total: number; totalMonto: number }>;
  detalle(id: string, sedeId: string | null): Promise<VentaRegistrada | null>;
  /** Paga una venta pendiente (total o parcialmente). */
  pagar(
    id: string,
    sedeId: string | null,
    pagos: PagoPedido[],
    usuarioId: string,
  ): Promise<VentaRegistrada>;
  anular(
    id: string,
    sedeId: string | null,
    motivo: string,
    usuarioId: string,
  ): Promise<VentaRegistrada>;
  resumenCaja(sedeId: string | null, fecha: string): Promise<ResumenCaja>;
  crearCobro(
    ventaId: string,
    sedeId: string | null,
    usuarioId: string,
    crearEnPasarela: (datos: {
      pagoId: string;
      descripcion: string;
      monto: number;
    }) => Promise<{ urlPago: string }>,
    proveedor: string,
  ): Promise<CobroPasarela>;
  /** Aplica el resultado de la pasarela a un cobro; si se aprueba, paga la venta. */
  resolverCobro(
    cobroId: string,
    sedeId: string | null,
    resultado: {
      estado: 'aprobado' | 'rechazado' | 'pendiente';
      idProveedor?: string | null;
    },
    usuarioId: string | null,
  ): Promise<CobroPasarela>;
  buscarCobro(
    cobroId: string,
    sedeId: string | null,
  ): Promise<CobroPasarela | null>;
}
