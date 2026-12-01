// =============================================================
// APLICACIÓN · Avisos de tiempo real (sin datos personales)
// Un fallo al avisar nunca debe tumbar la reserva: se ignora.
// =============================================================
import type {
  PublicadorEventos,
  RepositorioCitas,
  ServicioBloqueos,
} from '../dominio/contratos';
import { RangoHorario } from '../dominio/modelos/rango-horario';
import {
  claveBloqueo,
  fechaLima,
  INTERVALO_TURNOS_MIN,
  turnosDelRango,
} from '../dominio/modelos/reglas-agenda';

type EstadoAviso = 'en_proceso' | 'ocupado' | 'libre';

/** Avisa el nuevo estado de cada turno (hora en punto) que toca el rango. */
export async function avisarTurnos(
  eventos: PublicadorEventos | undefined,
  estilistaId: string,
  inicio: Date,
  fin: Date,
  estado: EstadoAviso,
): Promise<void> {
  if (!eventos) return;
  for (const turno of turnosDelRango(inicio, fin)) {
    try {
      await eventos.publicar({
        tipo: 'turno',
        estilistaId,
        fecha: fechaLima(turno),
        inicio: turno.toISOString(),
        estado,
      });
    } catch {
      /* el aviso es secundario */
    }
  }
}

/** Avisa que la agenda de una sede cambió ese día (el personal vuelve a consultarla). */
export async function avisarAgenda(
  eventos: PublicadorEventos | undefined,
  sedeId: string,
  inicio: Date,
): Promise<void> {
  try {
    await eventos?.publicar({
      tipo: 'agenda',
      sedeId,
      fecha: fechaLima(inicio),
    });
  } catch {
    /* el aviso es secundario */
  }
}

/**
 * Revisa el estado REAL de cada turno del rango (cita guardada, bloqueo vigente o libre) y lo avisa.
 * Se usa al liberar, expirar o cancelar: así nunca se anuncia "libre" un turno que otra persona tomó.
 */
export async function reavisarTurnos(
  eventos: PublicadorEventos | undefined,
  citas: RepositorioCitas,
  bloqueos: ServicioBloqueos,
  estilista: { id: string; sillonId: string },
  inicio: Date,
  fin: Date,
): Promise<void> {
  if (!eventos) return;
  try {
    for (const turno of turnosDelRango(inicio, fin)) {
      const [kE, kS] = [
        claveBloqueo('estilista', estilista.id, turno),
        claveBloqueo('sillon', estilista.sillonId, turno),
      ];
      const [a, b] = await bloqueos.titulares([kE, kS]);
      const ocupadas = await citas.buscarSolapadas(
        { estilistaId: estilista.id, sillonId: estilista.sillonId },
        RangoHorario.desdeDuracion(turno, INTERVALO_TURNOS_MIN),
      );
      await avisarTurnos(
        eventos,
        estilista.id,
        turno,
        new Date(turno.getTime() + 1),
        ocupadas.length ? 'ocupado' : a || b ? 'en_proceso' : 'libre',
      );
    }
  } catch {
    /* el aviso es secundario */
  }
}
