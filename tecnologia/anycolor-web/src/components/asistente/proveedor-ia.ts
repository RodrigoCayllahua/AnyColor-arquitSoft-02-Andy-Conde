// =============================================================
// Asistente con IA real: conversa con Claude a través de NUESTRA API (POST /asistente).
// La clave de Anthropic vive solo en el servidor. Si la IA no responde (sin saldo, sin red),
// se usa el asistente local de demostración: la clienta siempre puede seguir reservando.
// =============================================================
import { pedir } from '@/lib/api';
import { URL_API } from '@/lib/api-reservas';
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
    const hola = ctx.nombre ? `¡Hola, ${ctx.nombre}!` : '¡Hola!';
    const s = {
      texto: `${hola} Soy Dyro, tu asistente de AnyColor. Puedo agendarte una cita, contarte las ofertas de la semana o nuestros productos. ¿En qué te ayudo?`,
    };
    if (!this.historial.length) this.historial.push({ de: 'asistente', texto: s.texto });
    return s;
  }

  async responder(mensaje: string, ctx: ContextoAsistente, alFrase?: (frase: string) => void): Promise<RespuestaAsistente> {
    this.historial.push({ de: 'clienta', texto: mensaje.slice(0, 600) });
    const cuerpo = {
      mensajes: this.historial.slice(-12),
      contexto: {
        seleccion: ctx.seleccion.slice(0, 3),
        tieneEstilista: ctx.tieneEstilista,
        nombre: ctx.nombre,
        paso: ctx.paso,
        estilistas: ctx.estilistas?.slice(0, 20),
      },
    };
    try {
      const r = alFrase ? await this.enVivo(cuerpo, alFrase) : await pedir<RespuestaAsistente>('POST', '/asistente', cuerpo);
      this.historial.push({ de: 'asistente', texto: r.texto });
      return r;
    } catch {
      // Respaldo: el asistente local por palabras clave
      const r = await this.respaldo.responder(mensaje, ctx);
      this.historial.push({ de: 'asistente', texto: r.texto });
      alFrase?.(r.texto);
      return r;
    }
  }

  /** Respuesta en vivo (Server-Sent Events): entrega cada frase apenas llega. */
  private async enVivo(cuerpo: object, alFrase: (frase: string) => void): Promise<RespuestaAsistente> {
    const r = await fetch(`${URL_API}/asistente/en-vivo`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    if (!r.ok || !r.body) throw new Error(`El asistente respondió ${r.status}`);
    const lector = r.body.getReader();
    const decodificador = new TextDecoder();
    let resto = '';
    let dicho = false;
    for (;;) {
      const { value, done } = await lector.read();
      if (done) break;
      resto += decodificador.decode(value, { stream: true });
      const eventos = resto.split('\n\n');
      resto = eventos.pop() ?? '';
      for (const ev of eventos) {
        const linea = ev.split('\n').find((l) => l.startsWith('data:'));
        if (!linea) continue;
        const dato = JSON.parse(linea.slice(5)) as
          | { tipo: 'frase'; texto: string }
          | ({ tipo: 'fin' } & RespuestaAsistente)
          | { tipo: 'error'; mensaje: string };
        if (dato.tipo === 'frase') { dicho = true; alFrase(dato.texto); }
        else if (dato.tipo === 'error') { if (dicho) return { texto: '' }; throw new Error(dato.mensaje); }
        else return { texto: dato.texto, acciones: dato.acciones };
      }
    }
    throw new Error('La respuesta se cortó');
  }
}
