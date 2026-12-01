// =============================================================
// APLICACIÓN · Caso de uso: bloquear un horario 5 minutos (HU02, RF07)
// =============================================================
import type {
  PublicadorEventos,
  RepositorioCatalogo,
  RepositorioCitas,
  ServicioBloqueos,
} from '../dominio/contratos';
import { HorarioOcupadoError } from '../dominio/errores';
import { DURACION_BLOQUEO_MS } from '../dominio/modelos/reglas-agenda';
import { avisarTurnos, reavisarTurnos } from './eventos-turnos';
import { prepararReserva, type SolicitudReserva } from './preparar-reserva';

export class BloquearHorarioCasoUso {
  constructor(
    private readonly citas: RepositorioCitas,
    private readonly catalogo: RepositorioCatalogo,
    private readonly bloqueos: ServicioBloqueos,
    private readonly eventos?: PublicadorEventos,
  ) {}

  async ejecutar(s: SolicitudReserva) {
    const { estilista, rango, claves } = await prepararReserva(
      this.catalogo,
      s,
    );
    const servicioIds = (s.servicioIds ?? [s.servicioId!]).filter(
      (x, i, a) => a.indexOf(x) === i,
    );

    // 1) ¿Ya hay una cita guardada en ese horario?
    const ocupadas = await this.citas.buscarSolapadas(
      { estilistaId: estilista.id, sillonId: estilista.sillonId },
      rango,
    );
    if (ocupadas.length > 0)
      throw new HorarioOcupadoError('El horario ya está ocupado');

    // 2) Una clienta tiene una sola reserva en curso: si ya había bloqueado otro horario, se suelta
    const anterior = await this.bloqueos.sesionDe(s.clienteId);
    if (anterior) {
      for (const clave of anterior.claves)
        await this.bloqueos.liberar(clave, s.clienteId);
      await this.bloqueos.borrarSesion(s.clienteId);
      await reavisarTurnos(
        this.eventos,
        this.citas,
        this.bloqueos,
        { id: anterior.estilistaId, sillonId: anterior.sillonId },
        new Date(anterior.inicio),
        new Date(anterior.fin),
      );
    }

    // 3) Bloquear estilista y sillón de todos los turnos. Todo o nada: si uno falla, se sueltan los anteriores.
    const tomadas: string[] = [];
    for (const clave of claves) {
      if (
        await this.bloqueos.adquirir(clave, s.clienteId, DURACION_BLOQUEO_MS)
      ) {
        tomadas.push(clave);
        continue;
      }
      for (const t of tomadas) await this.bloqueos.liberar(t, s.clienteId);
      throw new HorarioOcupadoError(
        'Otra persona está reservando este horario',
      );
    }

    const expiraEn = new Date(Date.now() + DURACION_BLOQUEO_MS).toISOString();
    await this.bloqueos.guardarSesion(
      s.clienteId,
      {
        servicioIds,
        estilistaId: estilista.id,
        sillonId: estilista.sillonId,
        inicio: rango.inicio.toISOString(),
        fin: rango.fin.toISOString(),
        expiraEn,
        claves,
      },
      DURACION_BLOQUEO_MS,
    );
    await avisarTurnos(
      this.eventos,
      estilista.id,
      rango.inicio,
      rango.fin,
      'en_proceso',
    );
    this.programarExpiracion(estilista, rango.inicio, rango.fin);

    return {
      inicio: rango.inicio.toISOString(),
      fin: rango.fin.toISOString(),
      expiraEn,
    };
  }

  /**
   * Cuando vence el bloqueo, Redis lo borra solo: aquí se avisa que el turno se liberó.
   * Se revisa el estado real por si otra persona ya lo tomó o lo confirmó.
   */
  private programarExpiracion(
    estilista: { id: string; sillonId: string },
    inicio: Date,
    fin: Date,
  ) {
    if (!this.eventos) return;
    setTimeout(() => {
      void reavisarTurnos(
        this.eventos,
        this.citas,
        this.bloqueos,
        estilista,
        inicio,
        fin,
      );
    }, DURACION_BLOQUEO_MS + 500).unref();
  }
}
