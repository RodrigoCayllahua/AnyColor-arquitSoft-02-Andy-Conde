import { numero, resumirPagos, type MontosPago, type Vale } from '@/components/gestion/ventas/modelo';

/** Resumen de pagos y validez del vale de efectivo. */
export function calcularTotalesPago(aPagar: number, montos: MontosPago, vale: Vale | null, valeMonto: string) {
  return {
    resumen: resumirPagos(aPagar, montos),
    valeValido: !vale || (!!vale.personalId && numero(valeMonto) > 0),
  };
}
