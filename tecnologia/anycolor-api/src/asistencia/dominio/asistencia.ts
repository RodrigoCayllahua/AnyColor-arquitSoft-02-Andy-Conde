// =============================================================
// DOMINIO · Asistencia, tardanzas y horas extra (reglas del sistema anterior)
//  - Tardanza: minutos pasados de la hora de entrada. "Mayor" si pasa de 10 minutos.
//  - Almuerzo: 1 hora que se descuenta cuando el turno es de 5 horas o más.
//  - Las horas se cuentan desde la hora programada (llegar antes no suma).
//  - Hora extra del día = horas trabajadas - horas programadas (si es positivo).
//  - Saldo del periodo = total trabajadas - total programadas (puede ser negativo).
// =============================================================
import { redondear } from '../../compartido/dinero';

export const UMBRAL_TARDANZA_MAYOR = 10;
export const HORAS_ALMUERZO = 1;
const HORARIO_POR_DEFECTO = { entrada: '10:00', salida: '19:00' };

export interface Horario {
  entrada: string;
  salida: string;
}

export interface Jornada {
  tardanzaMin: number;
  horasProgramadas: number;
  horasTrabajadas: number;
  horasExtra: number;
}

export interface MarcaAsistencia {
  id: string;
  personalId: string;
  personal: string;
  alias: string | null;
  sedeId: string;
  fecha: string;
  entrada: string | null;
  salida: string | null;
  tardanzaMin: number;
  tardanzaMayor: boolean;
  horasProgramadas: number;
  horasTrabajadas: number;
  horasExtra: number;
  observacion: string | null;
}

export interface PersonalMarcable {
  id: string;
  nombre: string;
  sedeId: string;
  horaEntrada: string | null;
  horaSalida: string | null;
  diaDescanso: number | null;
}

export interface ResumenHorasExtra {
  personalId: string;
  personal: string;
  alias: string | null;
  sedeId: string;
  diasAsistidos: number;
  tardanzas: number;
  tardanzasMayores: number;
  minutosTarde: number;
  horasProgramadas: number;
  horasTrabajadas: number;
  horasExtra: number;
  /** trabajadas - programadas; negativo si debe horas. */
  saldoHoras: number;
}

export interface RepositorioAsistencia {
  personal(id: string): Promise<PersonalMarcable | null>;
  marca(personalId: string, fecha: string): Promise<MarcaAsistencia | null>;
  registrarEntrada(
    p: PersonalMarcable,
    fecha: string,
    entrada: string,
    tardanzaMin: number,
    horasProgramadas: number,
    actorId: string,
  ): Promise<MarcaAsistencia>;
  registrarSalida(
    p: PersonalMarcable,
    fecha: string,
    salida: string,
    jornada: Jornada,
    actorId: string,
  ): Promise<MarcaAsistencia>;
  listar(f: {
    sedeId: string | null;
    desde: string;
    hasta: string;
    personalId?: string;
  }): Promise<MarcaAsistencia[]>;
  horasExtra(f: {
    sedeId: string | null;
    desde: string;
    hasta: string;
    personalId?: string;
  }): Promise<ResumenHorasExtra[]>;
}

/** 'HH:MM' o 'HH:MM:SS' -> minutos desde las 00:00. */
export function aMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** Fecha (AAAA-MM-DD) y hora (HH:MM) actuales en Lima. */
export function ahoraEnLima(ahora: Date): { fecha: string; hora: string } {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ahora);
  const v = (t: string) => partes.find((p) => p.type === t)!.value;
  return {
    fecha: `${v('year')}-${v('month')}-${v('day')}`,
    hora: `${v('hour')}:${v('minute')}`,
  };
}

/** Día de la semana (0 = domingo) de una fecha AAAA-MM-DD. */
export function diaDeSemana(fecha: string): number {
  return new Date(`${fecha}T12:00:00Z`).getUTCDay();
}

/** Horario del día: el del trabajador (o 10:00-19:00) y si es su día de descanso. */
export function horarioDelDia(
  p: Pick<PersonalMarcable, 'horaEntrada' | 'horaSalida' | 'diaDescanso'>,
  fecha: string,
): Horario & { descanso: boolean } {
  return {
    entrada: p.horaEntrada ?? HORARIO_POR_DEFECTO.entrada,
    salida: p.horaSalida ?? HORARIO_POR_DEFECTO.salida,
    descanso: p.diaDescanso !== null && p.diaDescanso === diaDeSemana(fecha),
  };
}

/** Horas programadas de un horario: turno menos el almuerzo si es de 5 horas o más. */
export function horasProgramadas(h: Horario): number {
  const turno = Math.max(0, aMinutos(h.salida) - aMinutos(h.entrada)) / 60;
  return redondear(turno >= 5 ? turno - HORAS_ALMUERZO : turno);
}

/**
 * Calcula la jornada de un día. Sin salida solo se conoce la tardanza.
 * En el día de descanso no hay tardanza ni horas programadas: todo lo trabajado es extra.
 */
export function calcularJornada(
  horario: Horario & { descanso?: boolean },
  entrada: string,
  salida: string | null,
): Jornada {
  const prog = horario.descanso ? 0 : horasProgramadas(horario);
  const inicioProg = aMinutos(horario.entrada);
  const inicioReal = aMinutos(entrada);
  const tardanzaMin = horario.descanso
    ? 0
    : Math.max(0, inicioReal - inicioProg);
  if (salida === null)
    return {
      tardanzaMin,
      horasProgramadas: prog,
      horasTrabajadas: 0,
      horasExtra: 0,
    };
  const inicioEfectivo = horario.descanso
    ? inicioReal
    : Math.max(inicioProg, inicioReal);
  const bruto = Math.max(0, aMinutos(salida) - inicioEfectivo) / 60;
  const trabajadas = Math.max(0, bruto >= 5 ? bruto - HORAS_ALMUERZO : bruto);
  return {
    tardanzaMin,
    horasProgramadas: prog,
    horasTrabajadas: redondear(trabajadas),
    horasExtra: redondear(Math.max(0, trabajadas - prog)),
  };
}

export const esTardanzaMayor = (min: number) => min > UMBRAL_TARDANZA_MAYOR;
