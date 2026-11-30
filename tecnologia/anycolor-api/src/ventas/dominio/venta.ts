// =============================================================
// DOMINIO · Ventas de caja (POS)
// =============================================================
import { CitaYaAtendidaError } from '../../citas/dominio/errores';

export type MetodoPago = 'efectivo' | 'tarjeta' | 'yape';
export const METODOS_PAGO: MetodoPago[] = ['efectivo', 'tarjeta', 'yape'];

/** Lo que pide la cajera: solo qué y cuánto; los precios los pone el servidor. */
export type ItemPedido =
  | { tipo: 'producto'; productoId: string; cantidad: number }
  | { tipo: 'servicio'; servicioId: string; cantidad: number };

export interface PedidoVenta {
  sedeId: string;
  cajeroId: string;
  items: ItemPedido[];
  metodoPago: MetodoPago;
  citaId?: string;
}

export interface ItemVendido {
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface VentaRegistrada {
  id: string;
  fecha: string;
  total: number;
  /** Pago adelantado de la cita que se descontó del total (0 si no hubo). */
  adelanto: number;
  /** Lo que falta cobrar en caja: max(total - adelanto, 0). */
  saldo: number;
  metodoPago: MetodoPago;
  items: ItemVendido[];
}

export interface VentaListada extends VentaRegistrada {
  cajero: string;
  sede: string;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Saldo por cobrar: el adelanto se descuenta del total y nunca queda negativo. */
export function calcularSaldo(total: number, adelanto: number): number {
  return Math.max(redondear(total - adelanto), 0);
}

/** Una cita se atiende (y se cobra) una sola vez. */
export function exigirCitaSinAtender(yaAtendida: boolean): void {
  if (yaAtendida) throw new CitaYaAtendidaError('Esta cita ya fue atendida');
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

/** Puerto: la implementación (PostgreSQL) guarda todo en una sola transacción. */
export interface RepositorioVentas {
  registrar(pedido: PedidoVenta): Promise<VentaRegistrada>;
  atencionPorCodigo(codigo: string): Promise<AtencionPorCodigo | null>;
  listar(filtro: {
    sedeId: string | null;
    fecha: string;
  }): Promise<VentaListada[]>;
}
