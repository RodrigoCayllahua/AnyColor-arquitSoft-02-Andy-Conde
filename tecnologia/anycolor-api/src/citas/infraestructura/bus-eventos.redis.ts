// =============================================================
// INFRAESTRUCTURA · Bus de eventos con Redis pub/sub
// Cada copia de la API publica en el canal y TODAS lo reciben (incluida la que publicó),
// así cada una difunde el evento a sus propios clientes conectados.
// =============================================================
import { Logger, type OnModuleDestroy } from '@nestjs/common';
import type Redis from 'ioredis';
import type { BusEventos, EventoTiempoReal } from '../dominio/contratos';

export const CANAL_EVENTOS = 'anycolor:eventos';

export class BusEventosRedis implements BusEventos, OnModuleDestroy {
  private readonly log = new Logger('TiempoReal');
  private readonly escuchas = new Set<(e: EventoTiempoReal) => void>();
  // Una conexión en modo suscriptor no puede hacer otras consultas: se usa una aparte
  private readonly suscriptor: Redis;

  constructor(private readonly redis: Redis) {
    this.suscriptor = redis.duplicate();
    this.suscriptor.on('error', (e: Error) =>
      this.log.warn(`Redis (suscriptor): ${e.message}`),
    );
    void this.suscriptor.subscribe(CANAL_EVENTOS);
    this.suscriptor.on('message', (_canal: string, texto: string) => {
      try {
        const evento = JSON.parse(texto) as EventoTiempoReal;
        for (const escucha of this.escuchas) escucha(evento);
      } catch {
        this.log.warn('Evento con formato inválido, se ignora');
      }
    });
  }

  async publicar(evento: EventoTiempoReal): Promise<void> {
    await this.redis.publish(CANAL_EVENTOS, JSON.stringify(evento));
  }

  suscribir(escucha: (e: EventoTiempoReal) => void): () => void {
    this.escuchas.add(escucha);
    return () => this.escuchas.delete(escucha);
  }

  onModuleDestroy() {
    this.suscriptor.disconnect();
  }
}
