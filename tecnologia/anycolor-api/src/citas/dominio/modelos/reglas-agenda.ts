// =============================================================
// DOMINIO · Reglas de la agenda del salón
// Si el negocio cambia una regla, se cambia SOLO aquí.
// =============================================================

/** RF07: el horario elegido queda bloqueado 5 minutos mientras la clienta confirma. */
export const DURACION_BLOQUEO_MS = 5 * 60 * 1000;

/** Cada cuánto se ofrecen turnos (los turnos empiezan en punto). */
export const INTERVALO_TURNOS_MIN = 60;

/** Una cita puede juntar hasta 4 servicios y durar como máximo 3 horas. */
export const MAX_SERVICIOS_POR_CITA = 4;
export const MAX_DURACION_CITA_MIN = 180;

/** Horario de atención: lunes a sábado 10:00-20:00 y domingo 10:00-17:00. */
export const HORA_APERTURA = 10;
export const HORA_CIERRE_SEMANA = 20;
export const HORA_CIERRE_DOMINGO = 17;

/** Apertura y cierre (en horas) del día indicado, con la fecha "AAAA-MM-DD". */
export function horarioDelDia(fecha: string): {
  apertura: number;
  cierre: number;
} {
  // A mediodía en Lima el día en UTC es el mismo, así que getUTCDay() es el día local.
  const dia = new Date(`${fecha}T12:00:00-05:00`).getUTCDay();
  return {
    apertura: HORA_APERTURA,
    cierre: dia === 0 ? HORA_CIERRE_DOMINGO : HORA_CIERRE_SEMANA,
  };
}

/** Zona horaria de las sedes (Perú, UTC-5). */
export const ZONA_HORARIA = '-05:00';

/** Turnos (horas en punto) que toca un rango: un rango de 10:00 a 11:45 toca 10:00 y 11:00. */
export function turnosDelRango(inicio: Date, fin: Date): Date[] {
  const paso = INTERVALO_TURNOS_MIN * 60_000;
  const turnos: Date[] = [];
  for (
    let t = Math.floor(inicio.getTime() / paso) * paso;
    t < fin.getTime();
    t += paso
  )
    turnos.push(new Date(t));
  return turnos;
}

/**
 * La clave identifica el recurso bloqueado en UN turno: un estilista o un sillón.
 * Se bloquea turno por turno para que reservas de distinta duración se detecten entre sí.
 */
export function claveBloqueo(
  tipo: 'estilista' | 'sillon',
  recursoId: string,
  turno: Date,
): string {
  return `bloqueo:${tipo}:${recursoId}:${turno.toISOString()}`;
}

/** Claves (estilista y sillón) de todos los turnos que toca un rango. */
export function clavesDelRango(
  estilistaId: string,
  sillonId: string,
  inicio: Date,
  fin: Date,
): string[] {
  return turnosDelRango(inicio, fin).flatMap((t) => [
    claveBloqueo('estilista', estilistaId, t),
    claveBloqueo('sillon', sillonId, t),
  ]);
}

/** Fecha "AAAA-MM-DD" en hora de Lima. */
export function fechaLima(instante: Date): string {
  return new Date(instante.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
}

/** Convierte "2026-11-10" y 9 → la fecha y hora en Perú. */
export function fechaHoraLocal(fecha: string, hora: number, minuto = 0): Date {
  const hh = String(hora).padStart(2, '0');
  const mm = String(minuto).padStart(2, '0');
  return new Date(`${fecha}T${hh}:${mm}:00${ZONA_HORARIA}`);
}
