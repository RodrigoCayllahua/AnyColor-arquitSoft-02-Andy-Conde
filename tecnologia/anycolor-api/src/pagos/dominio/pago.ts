// =============================================================
// DOMINIO · Pagos de citas. Reglas y contratos: no conoce Mercado Pago ni PostgreSQL.
// =============================================================

export type EstadoPago = 'pendiente' | 'aprobado' | 'rechazado';
export type Proveedor = 'simulado' | 'mercadopago';

export interface Pago {
  id: string;
  citaId: string;
  clienteId: string;
  monto: number;
  proveedor: Proveedor;
  estado: EstadoPago;
  idProveedor: string | null;
}

/** Lo que se necesita saber de una cita para cobrarla. */
export interface CitaPorPagar {
  id: string;
  clienteId: string;
  estado: string;
  servicio: string;
  precio: number;
}

/** Estados de cita que se pueden pagar. */
export const ESTADOS_PAGABLES = ['pendiente', 'confirmada'];

/** Respuesta de la pasarela al consultar un pago. */
export interface ResultadoPasarela {
  pagoId: string; // nuestra referencia (external_reference)
  estado: EstadoPago;
  idProveedor: string | null;
  monto: number;
}

// ---- Puertos (los implementa la infraestructura)

export interface RepositorioPagos {
  citaPorPagar(citaId: string): Promise<CitaPorPagar | null>;
  tienePagoAprobado(citaId: string): Promise<boolean>;
  crear(pago: Pago): Promise<void>;
  buscar(id: string): Promise<Pago | null>;
  actualizarEstado(
    id: string,
    estado: EstadoPago,
    idProveedor: string | null,
  ): Promise<void>;
}

/** Adapter de la pasarela: hoy simulada o Mercado Pago; mañana otra sin tocar las reglas. */
export interface PasarelaPagos {
  readonly nombre: Proveedor;
  crearCobro(datos: {
    pagoId: string;
    descripcion: string;
    monto: number;
  }): Promise<{ urlPago: string }>;
  /** null = la pasarela aún no tiene información de ese pago. */
  consultar(datos: {
    pagoId?: string;
    idPagoProveedor?: string;
  }): Promise<ResultadoPasarela | null>;
}

/** Vista pública de un pago (lo que se devuelve por la API). */
export const vistaPago = (p: Pago) => ({
  pagoId: p.id,
  citaId: p.citaId,
  monto: p.monto,
  estado: p.estado,
});
