// Modelo y cálculos de la pantalla de venta (el servidor vuelve a calcular todo; esto es solo la vista previa).
import type { MetodoVenta } from '@/lib/api-gestion';

export interface LineaVenta {
  clave: string;
  tipo: 'servicio' | 'producto';
  id: string;
  nombre: string;
  categoria: string;
  precio: number;
  cantidad: number;
  maximo: number;
  estilistaId: string;
  /** Servicio de la cita: lo carga el servidor, aquí solo se muestra. */
  deCita?: boolean;
  /** Estilista de la cita, solo para mostrar. */
  estilistaCita?: string;
}

export interface Descuento { tipo: 'monto' | 'porcentaje'; valor: number }
export interface Propina { personalId: string; monto: number }
export interface Vale { personalId: string; monto: number }
export type MontosPago = Partial<Record<MetodoVenta, string>>;

export const redondear = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const numero = (t: string | undefined) => {
  const n = Number((t ?? '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function calcularTotales(lineas: LineaVenta[], descuento: Descuento | null, propinas: Propina[], adelanto: number) {
  const subtotal = redondear(lineas.reduce((t, l) => t + l.precio * l.cantidad, 0));
  const descuentoMonto = !descuento ? 0
    : redondear(Math.min(subtotal, descuento.tipo === 'porcentaje' ? (subtotal * Math.min(100, descuento.valor)) / 100 : descuento.valor));
  const totalPropinas = redondear(propinas.reduce((t, p) => t + p.monto, 0));
  const total = redondear(subtotal - descuentoMonto + totalPropinas);
  const aPagar = Math.max(0, redondear(total - adelanto));
  return { subtotal, descuentoMonto, totalPropinas, total, aPagar };
}

export type EstadoPagos = 'cuadra' | 'falta' | 'sobra';
/** Compara lo ingresado con lo que se debe cobrar. Solo el efectivo puede pasarse (esa diferencia es el vuelto). */
export function resumirPagos(aPagar: number, montos: MontosPago) {
  const suma = redondear(Object.values(montos).reduce((t, v) => t + numero(v), 0));
  const efectivo = numero(montos.efectivo);
  const otros = redondear(suma - efectivo);
  const diferencia = redondear(suma - aPagar);
  const vuelto = diferencia > 0 ? Math.min(efectivo, diferencia) : 0;
  let estado: EstadoPagos = 'cuadra';
  if (diferencia < -0.004) estado = 'falta';
  else if (diferencia > 0.004 && (diferencia > efectivo + 0.004 || otros > aPagar + 0.004)) estado = 'sobra';
  return { suma, efectivo, otros, diferencia, vuelto, estado, falta: Math.max(0, -diferencia) };
}
