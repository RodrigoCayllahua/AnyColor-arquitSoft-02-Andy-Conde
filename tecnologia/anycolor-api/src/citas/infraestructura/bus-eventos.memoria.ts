// =============================================================
// INFRAESTRUCTURA · Bus de eventos en memoria (desarrollo y pruebas, una sola instancia)
// =============================================================
import type { BusEventos, EventoTiempoReal } from '../dominio/contratos';

export class BusEventosMemoria implements BusEventos {
  private readonly escuchas = new Set<(e: EventoTiempoReal) => void>();

  async publicar(evento: EventoTiempoReal): Promise<void> {
    for (const escucha of this.escuchas) escucha(evento);
  }

  suscribir(escucha: (e: EventoTiempoReal) => void): () => void {
    this.escuchas.add(escucha);
    return () => this.escuchas.delete(escucha);
  }
}
