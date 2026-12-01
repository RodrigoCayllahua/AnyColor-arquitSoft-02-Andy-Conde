// =============================================================
// APLICACIÓN · Paso común a bloquear y confirmar:
// valida servicios y estilista y calcula el rango con la duración total de los servicios.
// =============================================================
import type {
  Estilista,
  NuevoItemCita,
  RepositorioCatalogo,
  Servicio,
} from '../dominio/contratos';
import { NoEncontradoError, ReglaNegocioError } from '../dominio/errores';
import {
  clavesDelRango,
  fechaHoraLocal,
  fechaLima,
  horarioDelDia,
  INTERVALO_TURNOS_MIN,
  MAX_DURACION_CITA_MIN,
  MAX_SERVICIOS_POR_CITA,
} from '../dominio/modelos/reglas-agenda';
import { RangoHorario } from '../dominio/modelos/rango-horario';

export interface SolicitudReserva {
  clienteId: string;
  /** Un solo servicio (compatibilidad) o varios; se usa uno de los dos. */
  servicioId?: string;
  servicioIds?: string[];
  estilistaId: string;
  inicio: Date;
}

export interface ReservaPreparada {
  /** Primer servicio (se guarda también en citas.servicio_id). */
  servicio: Servicio;
  servicios: Servicio[];
  items: NuevoItemCita[];
  duracionMin: number;
  estilista: Estilista;
  rango: RangoHorario;
  /** Claves de bloqueo de todos los turnos que toca la reserva (estilista y sillón). */
  claves: string[];
}

/** Lista de servicios pedidos, sin repetidos y respetando el máximo. */
export function idsDeServicios(s: {
  servicioId?: string;
  servicioIds?: string[];
}): string[] {
  const ids = [
    ...new Set(s.servicioIds ?? (s.servicioId ? [s.servicioId] : [])),
  ];
  if (ids.length === 0)
    throw new ReglaNegocioError('Elige al menos un servicio');
  if (ids.length > MAX_SERVICIOS_POR_CITA)
    throw new ReglaNegocioError(
      `Puedes reservar hasta ${MAX_SERVICIOS_POR_CITA} servicios por cita`,
    );
  return ids;
}

/** Carga los servicios y valida la duración total (máximo 3 horas). */
export async function cargarServicios(
  catalogo: RepositorioCatalogo,
  ids: string[],
): Promise<{ servicios: Servicio[]; duracionMin: number }> {
  const servicios: Servicio[] = [];
  for (const id of ids) {
    const servicio = await catalogo.obtenerServicio(id);
    if (!servicio) throw new NoEncontradoError('El servicio no existe');
    servicios.push(servicio);
  }
  const duracionMin = servicios.reduce((t, x) => t + x.duracionMin, 0);
  // El tope de 180 min aplica a combinaciones; un solo servicio largo (p. ej. balayage) sí se reserva
  if (servicios.length > 1 && duracionMin > MAX_DURACION_CITA_MIN)
    throw new ReglaNegocioError(
      `Los servicios elegidos suman ${duracionMin} min y el máximo por cita es ${MAX_DURACION_CITA_MIN} min`,
    );
  return { servicios, duracionMin };
}

export async function prepararReserva(
  catalogo: RepositorioCatalogo,
  s: SolicitudReserva,
): Promise<ReservaPreparada> {
  const { servicios, duracionMin } = await cargarServicios(
    catalogo,
    idsDeServicios(s),
  );
  const estilista = await catalogo.obtenerEstilista(s.estilistaId);
  if (!estilista) throw new NoEncontradoError('El estilista no existe');
  for (const servicio of servicios) {
    if (!(await catalogo.estilistaHaceServicio(estilista.id, servicio.id))) {
      throw new ReglaNegocioError(
        `El estilista no está habilitado para ${servicio.nombre}`,
      );
    }
  }
  if (s.inicio.getTime() < Date.now()) {
    throw new ReglaNegocioError('No se puede reservar un horario que ya pasó');
  }
  if (s.inicio.getTime() % (INTERVALO_TURNOS_MIN * 60_000) !== 0) {
    throw new ReglaNegocioError('Los turnos empiezan en punto (cada 60 min)');
  }
  const rango = RangoHorario.desdeDuracion(s.inicio, duracionMin);
  // Todos los servicios deben empezar y terminar dentro del horario del salón (hora de Lima)
  const dia = fechaLima(s.inicio);
  const { apertura, cierre } = horarioDelDia(dia);
  if (
    rango.inicio < fechaHoraLocal(dia, apertura) ||
    rango.fin > fechaHoraLocal(dia, cierre)
  ) {
    throw new ReglaNegocioError(
      'Ese horario está fuera de la atención del salón',
    );
  }
  return {
    servicio: servicios[0],
    servicios,
    items: servicios.map((x, i) => ({
      servicioId: x.id,
      precio: x.precio,
      duracionMin: x.duracionMin,
      orden: i + 1,
    })),
    duracionMin,
    estilista,
    rango,
    claves: clavesDelRango(
      estilista.id,
      estilista.sillonId,
      rango.inicio,
      rango.fin,
    ),
  };
}
