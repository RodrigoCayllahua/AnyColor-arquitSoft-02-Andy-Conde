// =============================================================
// API de reservas con varios servicios, agenda conectada y catálogo de servicios.
// Contrato: docs/06-sprint3-integracion-despliegue/03-api-fase1-reservas.md
// =============================================================
import { pedir, type CitaVista, type Estilista, type Personal, type Servicio, type Turno } from './api';
import { obtenerSesion } from './sesion';

export const URL_API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

/** Reglas de agenda que la interfaz necesita conocer de antemano. */
export const MAX_SERVICIOS = 4;
export const MAX_MINUTOS_COMBINADOS = 180;
export const DIAS_RESERVABLES = 14;

export type EstadoPagoServicio = 'adelantado' | 'por_cobrar' | 'cobrado';
export type EstadoAgenda =
  | 'pagado_adelantado' | 'espera_por_cobrar' | 'en_atencion' | 'finalizada' | 'cobrada' | 'pendiente' | 'cancelada';

export interface ServicioDeCita {
  id: string; servicioId: string; nombre: string; precio: number;
  origen: 'reserva' | 'agregado'; estadoPago: EstadoPagoServicio;
}

/** Cita con sus servicios, el adelanto y lo que falta cobrar. */
export interface CitaDetalle extends CitaVista {
  servicios?: ServicioDeCita[];
  adelanto?: number;
  porCobrar?: number;
  estadoAgenda?: EstadoAgenda;
}

export interface Bloqueo { inicio: string; fin: string; expiraEn: string }
export interface BloqueoMio extends Bloqueo { servicioIds: string[]; estilistaId: string }

export interface Disponibilidad {
  servicio: string;
  servicios: { id: string; nombre: string; duracionMin: number; precio: number }[];
  duracionMin: number; total: number; estilista: string; fecha: string;
  turnos: Turno[];
}

export interface ServicioAdmin extends Servicio { activo?: boolean }
export interface DatosServicio {
  nombre: string; categoria: string; descripcion?: string | null; precio: number;
  precioOferta?: number | null; duracionMin: number; destacado?: boolean;
}

const ruta = (id: string) => encodeURIComponent(id);

// Estilistas por servicio: se guardan en memoria mientras dura la página
const estilistasPorServicio = new Map<string, Promise<Estilista[]>>();

function estilistasDe(servicioId: string) {
  let p = estilistasPorServicio.get(servicioId);
  if (!p) {
    p = pedir<Estilista[]>('GET', `/catalogo/servicios/${ruta(servicioId)}/estilistas`);
    p.catch(() => estilistasPorServicio.delete(servicioId));
    estilistasPorServicio.set(servicioId, p);
  }
  return p;
}

export const reservas = {
  servicios: () => pedir<Servicio[]>('GET', '/catalogo/servicios'),

  /** Estilistas habilitadas para TODOS los servicios elegidos (intersección). */
  async estilistasPara(servicioIds: string[]): Promise<Estilista[]> {
    if (!servicioIds.length) return [];
    const listas = await Promise.all(servicioIds.map(estilistasDe));
    const [primera, ...resto] = listas;
    return primera.filter((e) => resto.every((l) => l.some((x) => x.id === e.id)));
  },

  disponibilidad: (servicioIds: string[], estilistaId: string, fecha: string) =>
    pedir<Disponibilidad>('GET', `/citas/disponibilidad?${new URLSearchParams({ servicioIds: servicioIds.join(','), estilistaId, fecha })}`),

  bloquear: (servicioIds: string[], estilistaId: string, inicio: string) =>
    pedir<Bloqueo>('POST', '/citas/bloqueos', { servicioIds, estilistaId, inicio }),
  miBloqueo: () => pedir<BloqueoMio | null>('GET', '/citas/bloqueos/mio'),
  liberar: () => pedir<{ liberado: boolean }>('DELETE', '/citas/bloqueos/mio'),
  confirmar: (servicioIds: string[], estilistaId: string, inicio: string) =>
    pedir<{ id: string; estado: string; inicio: string; fin: string; servicios: { servicioId: string; nombre: string; precio: number }[]; total: number }>(
      'POST', '/citas', { servicioIds, estilistaId, inicio },
    ),

  misCitas: () => pedir<CitaDetalle[]>('GET', '/citas/mias'),
  agenda: (fecha: string) => pedir<CitaDetalle[]>('GET', `/citas/agenda?${new URLSearchParams({ fecha })}`),
  agregarServicio: (citaId: string, servicioId: string) =>
    pedir<{ citaId: string; servicios: ServicioDeCita[]; porCobrar: number }>('POST', `/citas/${ruta(citaId)}/servicios`, { servicioId }),
  quitarServicio: (citaId: string, itemId: string) =>
    pedir<{ citaId: string; servicios: ServicioDeCita[]; porCobrar: number }>('DELETE', `/citas/${ruta(citaId)}/servicios/${ruta(itemId)}`),

  // Catálogo de servicios (SUPER_ADMIN)
  crearServicio: (datos: DatosServicio) => pedir<ServicioAdmin>('POST', '/catalogo/servicios', datos),
  editarServicio: (id: string, datos: Partial<DatosServicio> & { activo?: boolean }) =>
    pedir<ServicioAdmin>('PATCH', `/catalogo/servicios/${ruta(id)}`, datos),
  desactivarServicio: (id: string) => pedir<ServicioAdmin>('DELETE', `/catalogo/servicios/${ruta(id)}`),
  estilistasDelServicio: (id: string) => pedir<Estilista[]>('GET', `/catalogo/servicios/${ruta(id)}/estilistas`),
  guardarEstilistas: (id: string, estilistaIds: string[]) =>
    pedir<{ servicioId: string; estilistaIds: string[] }>('PUT', `/catalogo/servicios/${ruta(id)}/estilistas`, { estilistaIds }),
  personal: () => pedir<(Personal & { alias?: string | null; sedeId?: string | null })[]>('GET', '/personal'),
};

/**
 * Suelta el bloqueo aunque la página se esté cerrando: fetch con keepalive sigue vivo
 * después de que la pestaña se va (pagehide, cambio de pestaña o navegación).
 */
export function liberarAlSalir() {
  const sesion = obtenerSesion();
  if (!sesion || sesion.usuario.rol !== 'CLIENTE') return;
  try {
    void fetch(`${URL_API}/citas/bloqueos/mio`, {
      method: 'DELETE',
      keepalive: true,
      headers: { Authorization: `Bearer ${sesion.token}` },
    }).catch(() => undefined);
  } catch {
    /* el navegador puede negarse a enviar al cerrar: el bloqueo vence solo a los 5 min */
  }
}

/** "AAAA-MM-DD" + n días, sin depender de la zona del navegador. */
export const sumarDias = (dia: string, n: number) =>
  new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Fecha de Lima de un instante ISO. */
export const diaDeLima = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });

const formatoHora = new Intl.DateTimeFormat('es-PE', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Lima' });

/** Hora en dos partes para tipografía: { cifra: '3:00', periodo: 'p. m.' }. */
export function horaPartes(iso: string) {
  const partes = formatoHora.formatToParts(new Date(iso));
  const periodo = partes.find((p) => p.type === 'dayPeriod')?.value ?? '';
  const cifra = partes.filter((p) => p.type === 'hour' || p.type === 'minute').map((p) => p.value).join(':');
  return { cifra, periodo };
}
export const horaCorta = (iso: string) => {
  const { cifra, periodo } = horaPartes(iso);
  return `${cifra} ${periodo}`.trim();
};

/** Precio corto para tarjetas: "S/ 45" o "S/ 45.50". */
export const precioCorto = (n: number) => `S/ ${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** Primer día con horarios: si el salón ya cierra hoy (último turno a la hora del cierre - 1), mañana. */
export function primerDiaReservable() {
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  const hora = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Lima' }));
  const domingo = new Date(`${hoy}T12:00:00-05:00`).getUTCDay() === 0;
  return hora >= (domingo ? 16 : 19) ? sumarDias(hoy, 1) : hoy;
}

/** 75 → "1 h 15 min". */
export function duracionTexto(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Quita tildes y pasa a minúsculas para comparar textos. */
export const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
