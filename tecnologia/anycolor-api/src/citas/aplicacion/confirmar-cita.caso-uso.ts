// =============================================================
// APLICACIÓN · Caso de uso: confirmar la cita (HU01, RF06)
// =============================================================
import { randomUUID } from 'node:crypto';
import type {
  Notificador,
  PublicadorEventos,
  RepositorioCatalogo,
  RepositorioCitas,
  ServicioBloqueos,
} from '../dominio/contratos';
import { HorarioOcupadoError } from '../dominio/errores';
import { Cita } from '../dominio/modelos/cita.modelo';
import { avisarAgenda, avisarTurnos } from './eventos-turnos';
import { prepararReserva, type SolicitudReserva } from './preparar-reserva';

export class ConfirmarCitaCasoUso {
  constructor(
    private readonly citas: RepositorioCitas,
    private readonly catalogo: RepositorioCatalogo,
    private readonly bloqueos: ServicioBloqueos,
    private readonly notificador: Notificador,
    private readonly eventos?: PublicadorEventos,
  ) {}

  async ejecutar(s: SolicitudReserva) {
    const { estilista, servicio, servicios, items, rango, claves } =
      await prepararReserva(this.catalogo, s);

    // 1) El bloqueo debe seguir vigente y ser de esta clienta (vence a los 5 minutos).
    for (const clave of claves) {
      if ((await this.bloqueos.titularDe(clave)) !== s.clienteId) {
        throw new HorarioOcupadoError(
          'Tu bloqueo de 5 minutos venció. Elige el horario otra vez.',
        );
      }
    }

    // 2) Crear la cita con las reglas del dominio y guardarla junto con sus servicios.
    //    PostgreSQL vuelve a revisar con la restricción EXCLUDE: es la guardia final.
    const cita = Cita.crear({
      id: randomUUID(),
      sedeId: estilista.sedeId,
      clienteId: s.clienteId,
      estilistaId: estilista.id,
      sillonId: estilista.sillonId,
      servicioId: servicio.id,
      rango,
    });
    cita.confirmar();
    await this.citas.guardar(cita, items);

    // 3) Liberar el bloqueo, avisar a la clienta y a quienes miran la agenda.
    for (const clave of claves) await this.bloqueos.liberar(clave, s.clienteId);
    await this.bloqueos.borrarSesion(s.clienteId);
    await this.notificador.citaConfirmada(cita);
    await avisarTurnos(
      this.eventos,
      estilista.id,
      rango.inicio,
      rango.fin,
      'ocupado',
    );
    await avisarAgenda(this.eventos, cita.sedeId, rango.inicio);

    return {
      id: cita.id,
      estado: cita.estadoActual,
      inicio: rango.inicio.toISOString(),
      fin: rango.fin.toISOString(),
      servicios: servicios.map((x, i) => ({
        servicioId: x.id,
        nombre: x.nombre,
        precio: items[i].precio,
      })),
      total: items.reduce((t, i) => t + i.precio, 0),
    };
  }
}
