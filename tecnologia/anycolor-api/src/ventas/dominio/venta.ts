// =============================================================
// DOMINIO · Ventas de caja (POS)
// =============================================================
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
  metodoPago: MetodoPago;
  items: ItemVendido[];
}

export interface VentaListada extends VentaRegistrada {
  cajero: string;
  sede: string;
}

/** Puerto: la implementación (PostgreSQL) guarda todo en una sola transacción. */
export interface RepositorioVentas {
  registrar(pedido: PedidoVenta): Promise<VentaRegistrada>;
  listar(filtro: {
    sedeId: string | null;
    fecha: string;
  }): Promise<VentaListada[]>;
}
