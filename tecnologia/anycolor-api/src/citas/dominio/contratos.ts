// =============================================================
// DOMINIO · Contratos (puertos)
// El dominio dice QUÉ necesita; la infraestructura decide CÓMO (PostgreSQL, Redis…).
// =============================================================
import type { Cita, EstadoCita } from './modelos/cita.modelo';
import type { RangoHorario } from './modelos/rango-horario';

export interface Servicio {
  id: string;
  nombre: string;
  duracionMin: number;
  precio: number;
}

export interface Estilista {
  id: string;
  nombre: string;
  sedeId: string;
  sillonId: string;
}

export type OrigenItem = 'reserva' | 'agregado';
export type EstadoPagoItem = 'adelantado' | 'por_cobrar' | 'cobrado';

/** Un servicio dentro de una cita (la cita puede juntar varios). */
export interface ItemCita {
  id: string;
  servicioId: string;
  nombre: string;
  precio: number;
  duracionMin: number;
  orden: number;
  origen: OrigenItem;
  agregadoPor: string | null;
  estadoPago: EstadoPagoItem;
}

/** Servicio de una cita para mostrar en pantallas. */
export interface ItemVista {
  id: string;
  servicioId: string;
  nombre: string;
  precio: number;
  origen: OrigenItem;
  estadoPago: EstadoPagoItem;
}

export type EstadoAgenda =
  | 'pagado_adelantado'
  | 'espera_por_cobrar'
  | 'en_atencion'
  | 'finalizada'
  | 'cobrada'
  | 'pendiente'
  | 'cancelada';

/** Vista de lectura para pantallas (agenda, mis citas). */
export interface CitaVista {
  id: string;
  inicio: string;
  fin: string;
  estado: EstadoCita;
  servicio: string;
  precio: number;
  estilista: string;
  cliente: string;
  sede: string;
  pago?: 'pendiente' | 'aprobado' | 'rechazado' | null;
  /** Servicios de la cita, monto pagado online, saldo por cobrar y estado para la agenda. */
  servicios: ItemVista[];
  adelanto: number;
  porCobrar: number;
  estadoAgenda: EstadoAgenda;
  /** Pago aprobado de la cita y su código para caja (solo en "mis citas"). */
  pagoId?: string | null;
  pagoCodigo?: string | null;
  /** Detalle de la atención en caja, si la cita ya se atendió. */
  atencion?: AtencionVista | null;
}

export interface AtencionVista {
  ventaId: string;
  fecha: string;
  items: {
    descripcion: string;
    cantidad: number;
    precioUnitario: number;
    subtotal: number;
  }[];
  total: number;
  adelanto: number;
  saldo: number;
  metodoPago: string;
}

export interface NuevoItemCita {
  servicioId: string;
  precio: number;
  duracionMin: number;
  orden: number;
}

export interface RepositorioCitas {
  /** Guarda la cita y, si se indican, sus servicios (todo en una transacción). */
  guardar(cita: Cita, items?: NuevoItemCita[]): Promise<void>;
  actualizarEstado(cita: Cita): Promise<void>;
  obtener(id: string): Promise<Cita | null>;
  /** Citas activas (no canceladas) del estilista o del sillón que se cruzan con el rango. */
  buscarSolapadas(
    recurso: { estilistaId: string; sillonId: string },
    rango: RangoHorario,
  ): Promise<Cita[]>;
  listarAgenda(filtro: {
    desde: Date;
    hasta: Date;
    sedeId?: string;
    estilistaId?: string;
  }): Promise<CitaVista[]>;
  listarDeCliente(clienteId: string): Promise<CitaVista[]>;
}

/** Servicios de una cita: los extras que se agregan durante la atención. */
export interface RepositorioItemsCita {
  /** Agrega un extra "por cobrar" y alarga la cita lo que dura el servicio. */
  agregar(cita: Cita, servicio: Servicio, usuarioId: string): Promise<ItemCita>;
  obtener(citaId: string, itemId: string): Promise<ItemCita | null>;
  /** Quita el extra y acorta la cita. */
  quitar(cita: Cita, item: ItemCita): Promise<void>;
  listar(citaId: string): Promise<ItemCita[]>;
}

export interface RepositorioCatalogo {
  obtenerServicio(id: string): Promise<Servicio | null>;
  obtenerEstilista(id: string): Promise<Estilista | null>;
  estilistaHaceServicio(
    estilistaId: string,
    servicioId: string,
  ): Promise<boolean>;
}

export interface ServicioBloqueos {
  /** true si se obtuvo el bloqueo; false si otra persona ya lo tiene vigente. */
  adquirir(clave: string, titular: string, ttlMs: number): Promise<boolean>;
  titularDe(clave: string): Promise<string | null>;
  /** Titulares de varias claves en una sola consulta (null si la clave está libre). */
  titulares(claves: string[]): Promise<(string | null)[]>;
  liberar(clave: string, titular: string): Promise<void>;
  /** Bloqueo vigente de una clienta (para retomarlo al refrescar la página). */
  guardarSesion(
    titular: string,
    datos: SesionBloqueo,
    ttlMs: number,
  ): Promise<void>;
  sesionDe(titular: string): Promise<SesionBloqueo | null>;
  borrarSesion(titular: string): Promise<void>;
}

/** Lo que se recuerda del bloqueo de una clienta. */
export interface SesionBloqueo {
  servicioIds: string[];
  estilistaId: string;
  sillonId: string;
  inicio: string;
  fin: string;
  expiraEn: string;
  claves: string[];
}

/** Evento de tiempo real: nunca lleva datos personales. */
export type EventoTiempoReal =
  | {
      tipo: 'turno';
      estilistaId: string;
      fecha: string;
      inicio: string;
      estado: 'en_proceso' | 'ocupado' | 'libre';
    }
  | { tipo: 'agenda'; sedeId: string; fecha: string };

/** Puerto para avisar cambios a todos los clientes conectados. */
export interface PublicadorEventos {
  publicar(evento: EventoTiempoReal): Promise<void>;
}

/** Además de publicar, permite escuchar (lo usa el canal SSE). */
export interface BusEventos extends PublicadorEventos {
  suscribir(escucha: (evento: EventoTiempoReal) => void): () => void;
}

export interface Notificador {
  citaConfirmada(cita: Cita): Promise<void>;
}
