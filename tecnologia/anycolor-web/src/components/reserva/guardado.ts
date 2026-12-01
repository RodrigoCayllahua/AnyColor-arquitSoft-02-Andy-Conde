// Progreso de la reserva en sessionStorage: al refrescar la página se retoma en el mismo punto.
import type { Estilista } from '@/lib/api';

const CLAVE = 'anycolor.reserva';

export interface ProgresoReserva {
  paso: number;
  seleccion: string[];
  estilista: Estilista | null;
  fecha: string;
  turno: string | null;
  /** Vencimiento del horario guardado (si lo había). */
  expiraEn: string | null;
}

export function leerProgreso(): ProgresoReserva | null {
  try {
    const t = sessionStorage.getItem(CLAVE);
    return t ? (JSON.parse(t) as ProgresoReserva) : null;
  } catch {
    return null;
  }
}

export function guardarProgreso(p: ProgresoReserva) {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(p));
  } catch {
    /* sin almacenamiento disponible: la reserva igual funciona */
  }
}

export function borrarProgreso() {
  try {
    sessionStorage.removeItem(CLAVE);
  } catch {
    /* nada que borrar */
  }
}
