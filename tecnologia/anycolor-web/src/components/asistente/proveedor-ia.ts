// =============================================================
// Asistente con IA real: conversa con Claude a través de NUESTRA API (POST /asistente).
// La clave de Anthropic vive solo en el servidor. Si la IA no responde (sin saldo, sin red),
// se usa el asistente local de demostración: la clienta siempre puede seguir reservando.
// =============================================================
import { pedir } from '@/lib/api';
import {
  AsistenteDemo,
  type AsistenteProveedor,
  type ContextoAsistente,
  type RespuestaAsistente,
} from './proveedor';

interface Mensaje { de: 'clienta' | 'asistente'; texto: string }

export class AsistenteIA implements AsistenteProveedor {
  private historial: Mensaje[] = [];
  private respaldo = new AsistenteDemo();
  sugerencias = this.respaldo.sugerencias;

  saludo(ctx: ContextoAsistente): RespuestaAsistente {
    const s = { texto: 'Hola, soy Dyro, tu asistente de AnyColor. Cuéntame qué te quieres hacer y te preparo la reserva.' };
    if (!this.historial.length) this.historial.push({ de: 'asistente', texto: s.texto });
    void ctx;
    return s;
  }

  async responder(mensaje: string, ctx: ContextoAsistente): Promise<RespuestaAsistente> {
    this.historial.push({ de: 'clienta', texto: mensaje.slice(0, 600) });
    try {
      const r = await pedir<RespuestaAsistente>('POST', '/asistente', {
        mensajes: this.historial.slice(-12),
        contexto: { seleccion: ctx.seleccion.slice(0, 3), tieneEstilista: ctx.tieneEstilista },
      });
      this.historial.push({ de: 'asistente', texto: r.texto });
      return r;
    } catch {
      // Respaldo: el asistente local por palabras clave
      const r = await this.respaldo.responder(mensaje, ctx);
      this.historial.push({ de: 'asistente', texto: r.texto });
      return r;
    }
  }
}
