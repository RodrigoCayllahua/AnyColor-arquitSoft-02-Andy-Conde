// =============================================================
// APLICACIÓN · Caso de uso: horarios libres de un estilista en un día (RF05)
// Los turnos empiezan cada 60 minutos y duran lo que suman los servicios elegidos.
// =============================================================
import type {
  RepositorioCatalogo,
  RepositorioCitas,
  ServicioBloqueos,
} from '../dominio/contratos';
import { NoEncontradoError } from '../dominio/errores';
import { RangoHorario } from '../dominio/modelos/rango-horario';
import {
  clavesDelRango,
  fechaHoraLocal,
  horarioDelDia,
  INTERVALO_TURNOS_MIN,
} from '../dominio/modelos/reglas-agenda';
import { cargarServicios, idsDeServicios } from './preparar-reserva';

export type EstadoTurno = 'libre' | 'ocupado' | 'en_proceso' | 'pasado';

export class ConsultarDisponibilidadCasoUso {
  constructor(
    private readonly citas: RepositorioCitas,
    private readonly catalogo: RepositorioCatalogo,
    private readonly bloqueos: ServicioBloqueos,
  ) {}

  /** servicios: un id o la lista de ids que la clienta quiere reservar juntos. */
  async ejecutar(
    servicios: string | string[],
    estilistaId: string,
    fecha: string,
  ) {
    const ids = idsDeServicios({
      servicioIds: Array.isArray(servicios) ? servicios : [servicios],
    });
    const { servicios: lista, duracionMin } = await cargarServicios(
      this.catalogo,
      ids,
    );
    const estilista = await this.catalogo.obtenerEstilista(estilistaId);
    if (!estilista)
      throw new NoEncontradoError('Servicio o estilista no encontrado');

    const horario = horarioDelDia(fecha);
    const dia = RangoHorario.crear(
      fechaHoraLocal(fecha, horario.apertura),
      fechaHoraLocal(fecha, horario.cierre),
    );
    const citasDelDia = await this.citas.buscarSolapadas(
      { estilistaId: estilista.id, sillonId: estilista.sillonId },
      dia,
    );

    // 1) Turnos del día y su estado según las citas ya guardadas
    const turnos: { inicio: string; fin: string; estado: EstadoTurno }[] = [];
    const porRevisar: { indice: number; claves: string[] }[] = [];
    for (
      let t = dia.inicio.getTime();
      t < dia.fin.getTime();
      t += INTERVALO_TURNOS_MIN * 60_000
    ) {
      const rango = RangoHorario.desdeDuracion(new Date(t), duracionMin);
      if (rango.fin > dia.fin) break; // los servicios no alcanzan a terminar antes del cierre

      let estado: EstadoTurno = 'libre';
      if (rango.inicio.getTime() < Date.now()) estado = 'pasado';
      else if (citasDelDia.some((c) => c.rango.solapaCon(rango)))
        estado = 'ocupado';
      else
        porRevisar.push({
          indice: turnos.length,
          claves: clavesDelRango(
            estilista.id,
            estilista.sillonId,
            rango.inicio,
            rango.fin,
          ),
        });

      turnos.push({
        inicio: rango.inicio.toISOString(),
        fin: rango.fin.toISOString(),
        estado,
      });
    }

    // 2) Bloqueos de 5 min de todos los turnos libres en UNA sola consulta (MGET)
    const unicas = [...new Set(porRevisar.flatMap((p) => p.claves))];
    const titulares = await this.bloqueos.titulares(unicas);
    const tomadas = new Set(unicas.filter((_, i) => titulares[i]));
    for (const p of porRevisar) {
      if (p.claves.some((c) => tomadas.has(c)))
        turnos[p.indice].estado = 'en_proceso';
    }

    return {
      servicio: lista.map((x) => x.nombre).join(' + '),
      servicios: lista.map((x) => ({
        id: x.id,
        nombre: x.nombre,
        duracionMin: x.duracionMin,
        precio: x.precio,
      })),
      duracionMin,
      total: lista.reduce((t, x) => t + x.precio, 0),
      estilista: estilista.nombre,
      fecha,
      turnos,
    };
  }
}
