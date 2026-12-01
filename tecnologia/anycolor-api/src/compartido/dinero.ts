// Utilidades de dinero: todo en soles con 2 decimales.
export const redondear = (n: number): number =>
  Math.round((n + Number.EPSILON) * 100) / 100;
