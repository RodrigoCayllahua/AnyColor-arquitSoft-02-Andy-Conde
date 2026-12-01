// =============================================================
// DOMINIO · Club de puntos de las clientas (reglas del sistema anterior)
//  - Servicios: 10 puntos por S/ pagado. Productos: 5 puntos por S/.
//  - Lo pagado con tarjeta rinde sobre el 95 % (comisión del POS).
//  - Canje: 100 puntos = S/ 1.00, con tope por ítem: servicio general 50 %,
//    servicio químico 30 %, producto 20 %, ítem en oferta 0 %.
//  - Bono de bienvenida: 200 puntos al registrarse.
// =============================================================
import { redondear } from '../../compartido/dinero';

export const BONO_BIENVENIDA = 200;
export const PUNTOS_POR_SOL_SERVICIO = 10;
export const PUNTOS_POR_SOL_PRODUCTO = 5;
export const PUNTOS_POR_SOL_CANJE = 100;
export const FACTOR_TARJETA = 0.95;

export interface ItemParaPuntos {
  nombre: string;
  tipo: 'servicio' | 'producto';
  /** Precio del ítem ya con su parte del descuento. */
  neto: number;
  enOferta: boolean;
}

export const puntosASoles = (puntos: number) =>
  redondear(puntos / PUNTOS_POR_SOL_CANJE);
export const solesAPuntos = (soles: number) =>
  Math.round(soles * PUNTOS_POR_SOL_CANJE);

const PALABRAS_QUIMICAS = [
  'tinte',
  'color',
  'mecha',
  'balayage',
  'ilumin',
  'babylight',
  'decolora',
  'alisad',
  'keratina',
  'queratina',
  'botox',
  'matiz',
  'ondula',
  'permanente',
  'quimic',
];

/** Servicios químicos (tintes, mechas, alisados...) tienen un tope de canje menor. */
export function esServicioQuimico(nombre: string): boolean {
  const n = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return PALABRAS_QUIMICAS.some((p) => n.includes(p));
}

/** Parte del precio de un ítem que se puede pagar con puntos. */
export function topeCanjeItem(i: ItemParaPuntos): number {
  if (i.enOferta || i.neto <= 0) return 0;
  const pct =
    i.tipo === 'producto' ? 0.2 : esServicioQuimico(i.nombre) ? 0.3 : 0.5;
  return redondear(i.neto * pct);
}

/** Máximo en soles que la clienta puede canjear en esta venta. */
export function maximoCanjeableSoles(
  items: ItemParaPuntos[],
  saldoPuntos: number,
  totalAPagar: number,
): number {
  const porItems = redondear(items.reduce((s, i) => s + topeCanjeItem(i), 0));
  return Math.max(
    0,
    Math.min(porItems, puntosASoles(saldoPuntos), totalAPagar),
  );
}

/**
 * Puntos que gana la clienta por una venta ya pagada.
 * @param pagos soles aplicados por método (incluye 'puntos', que no genera puntos)
 */
export function calcularPuntosGanados(
  items: ItemParaPuntos[],
  pagos: Record<string, number>,
): number {
  const totalNeto = items.reduce((s, i) => s + i.neto, 0);
  const puntosSoles = pagos['puntos'] ?? 0;
  const realPagado = Math.max(0, totalNeto - puntosSoles);
  if (totalNeto <= 0 || realPagado <= 0) return 0;

  const reales = Object.entries(pagos)
    .filter(([m]) => m !== 'puntos')
    .reduce((s, [, v]) => s + v, 0);
  const fraccionTarjeta = reales > 0 ? (pagos['tarjeta'] ?? 0) / reales : 0;
  const factor = 1 - fraccionTarjeta + fraccionTarjeta * FACTOR_TARJETA;
  const proporcion = realPagado / totalNeto;

  const base = items.reduce(
    (s, i) =>
      s +
      i.neto *
        proporcion *
        (i.tipo === 'producto'
          ? PUNTOS_POR_SOL_PRODUCTO
          : PUNTOS_POR_SOL_SERVICIO),
    0,
  );
  return Math.round(base * factor);
}
