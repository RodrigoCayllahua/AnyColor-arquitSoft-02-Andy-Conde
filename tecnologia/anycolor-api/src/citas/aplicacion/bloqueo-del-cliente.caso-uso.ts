// =============================================================
// APLICACIÓN · Retomar o soltar el bloqueo vigente de la clienta (al refrescar la página)
// =============================================================
import type {
  PublicadorEventos,
  RepositorioCitas,
  ServicioBloqueos,
} from '../dominio/contratos';
import { reavisarTurnos } from './eventos-turnos';

export class BloqueoDelClienteCasoUso {
  constructor(
    private readonly citas: RepositorioCitas,
    private readonly bloqueos: ServicioBloqueos,
    private readonly eventos?: PublicadorEventos,
  ) {}

  /** Bloqueo vigente de la clienta o null (nunca devuelve las claves internas). */
  async obtener(clienteId: string) {
    const s = await this.bloqueos.sesionDe(clienteId);
    if (!s || new Date(s.expiraEn).getTime() <= Date.now()) return null;
    return {
      servicioIds: s.servicioIds,
      estilistaId: s.estilistaId,
      inicio: s.inicio,
      fin: s.fin,
      expiraEn: s.expiraEn,
    };
  }

  /** Suelta el bloqueo y avisa el estado real de los turnos. */
  async liberar(clienteId: string): Promise<{ liberado: boolean }> {
    const s = await this.bloqueos.sesionDe(clienteId);
    if (!s) return { liberado: false };
    for (const clave of s.claves) await this.bloqueos.liberar(clave, clienteId);
    await this.bloqueos.borrarSesion(clienteId);
    await reavisarTurnos(
      this.eventos,
      this.citas,
      this.bloqueos,
      { id: s.estilistaId, sillonId: s.sillonId },
      new Date(s.inicio),
      new Date(s.fin),
    );
    return { liberado: true };
  }
}
