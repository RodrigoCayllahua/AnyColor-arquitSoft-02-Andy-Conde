// =============================================================
// DOMINIO · Pagos de citas. Reglas y contratos: no conoce Mercado Pago ni PostgreSQL.
// =============================================================
import { randomInt } from 'node:crypto';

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
  /** Código corto para caja (AC-XXXXXX); null hasta que el pago se aprueba. */
  codigo: string | null;
}

/** Alfabeto del código: sin 0, O, 1 ni I para que se lea y dicte sin confundirse. */
const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Genera un código de pago corto y legible, por ejemplo AC-7K3M9Q. */
export function generarCodigoPago(): string {
  let c = '';
  for (let i = 0; i < 6; i++)
    c += ALFABETO_CODIGO[randomInt(ALFABETO_CODIGO.length)];
  return `AC-${c}`;
}

/** Formato válido de un código de pago (incluye códigos fijos de demostración). */
export const FORMATO_CODIGO_PAGO = /^AC-[A-Z0-9]{6}$/;

/** Comprobante de pago para la clienta. */
export interface ReciboPago {
  pagoId: string;
  codigo: string | null;
  monto: number;
  fecha: string;
  estado: EstadoPago;
  cita: {
    id: string;
    servicio: string;
    estilista: string;
    sede: string;
    inicio: string;
  };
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
  /** Por qué se rechazó (solo cobro con tarjeta), para mostrarlo a la clienta. */
  motivo?: string;
}

// ---- Puertos (los implementa la infraestructura)

export interface RepositorioPagos {
  citaPorPagar(citaId: string): Promise<CitaPorPagar | null>;
  tienePagoAprobado(citaId: string): Promise<boolean>;
  crear(pago: Pago): Promise<void>;
  buscar(id: string): Promise<Pago | null>;
  /** Recibo del pago junto con la dueña (para validar el permiso). */
  recibo(id: string): Promise<(ReciboPago & { clienteId: string }) | null>;
  /** Correo de la clienta (se envía a la pasarela como pagador). */
  correoCliente(clienteId: string): Promise<string | null>;
  actualizarEstado(
    id: string,
    estado: EstadoPago,
    idProveedor: string | null,
  ): Promise<void>;
}

/** Datos que entrega el formulario de tarjeta (Card Payment Brick de Mercado Pago). */
export interface DatosTarjeta {
  /** Token de un solo uso que representa la tarjeta. Nunca se guarda ni se registra. */
  token: string;
  metodoPago: string; // payment_method_id, por ejemplo "master"
  emisorId?: string; // issuer_id
  cuotas: number; // installments
  documento: { tipo: string; numero: string }; // identification
}

/** Lo que necesita la pasarela para cobrar con tarjeta. El monto y el correo salen de la base de datos. */
export interface CobroTarjeta extends DatosTarjeta {
  pagoId: string;
  descripcion: string;
  monto: number;
  correo: string;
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
  /**
   * Checkout API: cobra con el token de tarjeta del formulario propio.
   * Lo implementan la pasarela simulada (pruebas) y Mercado Pago Checkout API.
   */
  pagarConTarjeta?(datos: CobroTarjeta): Promise<ResultadoPasarela>;
  /**
   * Si existe, el pago de citas se hace en el formulario de tarjeta de la web
   * (Card Payment Brick) en lugar de redirigir a la pasarela.
   */
  urlFormularioTarjeta?(pagoId: string): string;
}

/** Vista pública de un pago (lo que se devuelve por la API). */
export const vistaPago = (p: Pago) => ({
  pagoId: p.id,
  citaId: p.citaId,
  monto: p.monto,
  estado: p.estado,
  codigo: p.codigo ?? null,
});
