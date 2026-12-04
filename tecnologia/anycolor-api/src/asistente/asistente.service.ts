// =============================================================
// Asistente de reservas con IA (Claude Haiku, API de Anthropic).
// - Le da al modelo el catálogo REAL (servicios, precios, sedes) desde PostgreSQL.
// - El modelo no reserva solo: propone acciones que la web ya sabe hacer
//   (elegir servicios, ver horarios) y la clienta confirma con un botón.
// - Si falta la clave o la API falla, responde 503 y la web usa el asistente local.
// - Nunca se registra la clave ni el contenido de los mensajes.
// =============================================================
import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Pool } from 'pg';

/** Texto seguro desde la entrada de una herramienta del modelo (si no es texto, queda vacío). */
const comoTexto = (v: unknown): string => (typeof v === 'string' ? v : '');
import { POOL } from '../compartido/base-datos.module';

export interface MensajeChat {
  de: 'clienta' | 'asistente';
  texto: string;
}
export interface ContextoChat {
  seleccion?: string[];
  tieneEstilista?: boolean;
  nombre?: string;
  paso?: number;
  estilistas?: { id: string; nombre: string; sede: string }[];
}
export type AccionIA =
  | { tipo: 'elegir-servicios'; servicioIds: string[]; texto: string }
  | { tipo: 'ver-horarios'; fecha: string; texto: string }
  | { tipo: 'elegir-estilista'; estilistaId: string; texto: string };

interface ServicioFila {
  id: string;
  nombre: string;
  categoria: string;
  duracionMin: number;
  precio: number;
  precioOferta: number | null;
}

type Bloque =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; name: string; input: Record<string, unknown> };

const API = 'https://api.anthropic.com/v1/messages';

const HERRAMIENTAS = [
  {
    name: 'elegir_servicios',
    description:
      'Prepara la reserva con los servicios que la clienta quiere. Úsala cuando ya sabes qué servicios quiere (máximo 3). La web muestra un botón para continuar.',
    input_schema: {
      type: 'object',
      properties: {
        servicio_ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'ids exactos del catálogo',
        },
        texto_boton: {
          type: 'string',
          description:
            'Texto corto del botón, por ejemplo "Elegir estilista y horario"',
        },
      },
      required: ['servicio_ids', 'texto_boton'],
    },
  },
  {
    name: 'elegir_estilista',
    description:
      'Elige la estilista (y con ella la sede) cuando la clienta ya escogió servicios y dice con quién o en qué sede quiere atenderse. Usa un id de la lista de estilistas disponibles.',
    input_schema: {
      type: 'object',
      properties: {
        estilista_id: { type: 'string' },
        texto_boton: { type: 'string' },
      },
      required: ['estilista_id', 'texto_boton'],
    },
  },
  {
    name: 'ver_horarios',
    description:
      'Muestra los horarios libres de un día. Úsala solo si la clienta ya eligió servicios y estilista.',
    input_schema: {
      type: 'object',
      properties: {
        fecha: {
          type: 'string',
          description: 'Fecha YYYY-MM-DD, hoy o futura',
        },
        texto_boton: { type: 'string' },
      },
      required: ['fecha', 'texto_boton'],
    },
  },
];

/** Fecha de hoy en Lima (YYYY-MM-DD). */
const hoyLima = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });

@Injectable()
export class AsistenteService {
  private readonly log = new Logger('Asistente');

  constructor(
    @Inject(POOL) private readonly pool: Pool,
    private readonly config: ConfigService,
  ) {}

  private async catalogo() {
    const vacio = { rows: [] as never[] };
    const [s, sedes, top, productos] = await Promise.all([
      this.pool.query<ServicioFila>(
        `SELECT id, nombre, categoria, duracion_min AS "duracionMin", precio::float AS precio,
                precio_oferta::float AS "precioOferta"
         FROM servicios WHERE activo ORDER BY categoria, nombre`,
      ),
      this.pool.query<{ nombre: string; direccion: string | null }>(
        'SELECT nombre, direccion FROM sedes ORDER BY nombre',
      ),
      // Los más pedidos de los últimos 90 días (lo mismo que ve el dashboard)
      this.pool
        .query<{ nombre: string }>(
          `SELECT s.nombre FROM cita_servicios cs
             JOIN citas c ON c.id = cs.cita_id
             JOIN servicios s ON s.id = cs.servicio_id
            WHERE c.inicio > now() - interval '90 days' AND s.activo
            GROUP BY s.nombre ORDER BY count(*) DESC LIMIT 3`,
        )
        .catch(() => vacio),
      this.pool
        .query<{ nombre: string; categoria: string; precio: number }>(
          `SELECT nombre, categoria, precio::float AS precio FROM productos
            WHERE activo ORDER BY categoria, nombre LIMIT 15`,
        )
        .catch(() => vacio),
    ]);
    return {
      servicios: s.rows,
      sedes: sedes.rows,
      top: top.rows.map((r) => r.nombre),
      productos: productos.rows,
    };
  }

  /** Arma el historial en el formato de la API: empieza con la clienta y alterna roles. */
  static historial(mensajes: MensajeChat[]) {
    const salida: { role: 'user' | 'assistant'; content: string }[] = [];
    for (const m of mensajes) {
      const role = m.de === 'clienta' ? 'user' : 'assistant';
      if (!salida.length && role === 'assistant') continue;
      const ultimo = salida[salida.length - 1];
      if (ultimo?.role === role) ultimo.content += `\n${m.texto}`;
      else salida.push({ role, content: m.texto });
    }
    return salida;
  }

  /** Convierte las herramientas pedidas por el modelo en acciones válidas para la web. */
  static acciones(
    bloques: Bloque[],
    idsValidos: Set<string>,
    ctx: ContextoChat,
    hoy: string,
  ): AccionIA[] {
    const acciones: AccionIA[] = [];
    for (const b of bloques) {
      if (b.type !== 'tool_use') continue;
      const boton = comoTexto(b.input.texto_boton).slice(0, 40);
      if (
        b.name === 'elegir_servicios' &&
        Array.isArray(b.input.servicio_ids)
      ) {
        const ids = [...new Set(b.input.servicio_ids.map(String))]
          .filter((id) => idsValidos.has(id))
          .slice(0, 3);
        if (ids.length)
          acciones.push({
            tipo: 'elegir-servicios',
            servicioIds: ids,
            texto: boton || 'Elegir estilista y horario',
          });
      }
      if (b.name === 'elegir_estilista' && ctx.seleccion?.length) {
        const id = comoTexto(b.input.estilista_id);
        const e = ctx.estilistas?.find((x) => x.id === id);
        if (e)
          acciones.push({
            tipo: 'elegir-estilista',
            estilistaId: e.id,
            texto: boton || `Con ${e.nombre}`,
          });
      }
      if (b.name === 'ver_horarios') {
        const fecha = comoTexto(b.input.fecha);
        if (
          /^\d{4}-\d{2}-\d{2}$/.test(fecha) &&
          fecha >= hoy &&
          ctx.seleccion?.length &&
          ctx.tieneEstilista
        )
          acciones.push({
            tipo: 'ver-horarios',
            fecha,
            texto: boton || 'Ver horarios',
          });
      }
    }
    return acciones;
  }

  responder(mensajes: MensajeChat[], ctx: ContextoChat) {
    return this.conversar(mensajes, ctx);
  }

  /**
   * Conversa con Claude. Con alFrase, responde en vivo (streaming): cada frase se entrega
   * apenas Claude la termina, para que Dyro empiece a hablar sin esperar toda la respuesta.
   */
  async conversar(
    mensajes: MensajeChat[],
    ctx: ContextoChat,
    alFrase?: (frase: string) => void,
  ) {
    const clave = this.config.get<string>('ANTHROPIC_API_KEY');
    if (!clave)
      throw new ServiceUnavailableException(
        'El asistente con IA no está configurado',
      );
    const historial = AsistenteService.historial(mensajes.slice(-12));
    if (!historial.length)
      throw new ServiceUnavailableException('No hay mensaje que responder');

    const { servicios, sedes, top, productos } = await this.catalogo();
    const hoy = hoyLima();
    const elegidos = servicios
      .filter((s) => ctx.seleccion?.includes(s.id))
      .map((s) => s.nombre);
    const lista = servicios
      .map(
        (s) =>
          `${s.id} | ${s.nombre} | ${s.categoria} | ${s.duracionMin} min | S/ ${s.precio}` +
          (s.precioOferta != null && s.precioOferta < s.precio
            ? ` | OFERTA S/ ${s.precioOferta}`
            : ''),
      )
      .join('\n');
    const sistema = `Eres Dyro, el asistente virtual de AnyColor Salón, un salón de belleza en Lima, Perú. Tus respuestas se leen EN VOZ ALTA.
Cómo hablas: como una recepcionista amable y tranquila por teléfono. Español peruano natural, de "tú", cálido, sin sonar a robot. Frases cortas: máximo 2 oraciones y UNA sola pregunta por turno. Nada de listas, viñetas, emojis ni símbolos (se leen mal en voz alta). Si das opciones, nombra máximo 3. Confirma con naturalidad lo que eligió ("Perfecto, manicure en gel.") y avanza.
Hoy es ${hoy} (zona America/Lima). Horario: lunes a sábado 10:00-20:00, domingo 10:00-17:00.
Sedes: ${sedes.map((s) => `${s.nombre}${s.direccion ? ` (${s.direccion})` : ''}`).join('; ')}.
Lo más pedido: ${top.join(', ') || 'balayage, manicure y corte'}.
Flujo (tú llevas la conversación hasta que la cita quede confirmada):
0) Si recién empieza o no sabe qué quiere: ofrécele agendar una cita (lo principal), las ofertas de la semana o nuestros productos.
1) Servicio: sugiere lo más pedido o las ofertas, con precio. Cuando sepas qué quiere, usa elegir_servicios DE INMEDIATO (la web lo marca sola y tú sigues guiando).
2) Sede y especialista: di qué especialistas la pueden atender y en qué sede, recomienda una. Cuando diga con quién o en qué sede, usa elegir_estilista.
3) Día: pregunta qué día le acomoda y usa ver_horarios; la web muestra las horas libres y Dyro la guía para elegir la hora.
4) Confirmar y pagar: la web le lee el resumen; puede pagar el adelanto en línea o en el salón.
Si te pregunta otra cosa (sedes, horarios, productos, precios), respóndele corto y vuelve al paso en que estaba.
Reglas:
- Usa SOLO precios, servicios y productos de las listas. Si algo no existe, dilo y sugiere lo más parecido.
- Una cita dura como máximo 3 horas; si los servicios suman más, sugiere dividirlos.
- No inventes horarios libres ni pidas datos de tarjeta. Si un horario ya está tomado, la web lo avisa y propone otro.
- Si preguntan algo fuera del salón, redirige con amabilidad a lo que sí puedes ayudar.
Productos a la venta (se compran en el salón): ${productos.map((p) => `${p.nombre} (S/ ${p.precio})`).join('; ') || 'pregunta en tu sede'}.
Clienta: ${ctx.nombre ? ctx.nombre : 'sin sesión (si quiere confirmar, deberá ingresar)'}. Llámala por su nombre a veces.
Estado de la reserva: paso ${ctx.paso ?? 0} de 3; servicios elegidos: ${elegidos.join(', ') || 'ninguno'}; estilista elegida: ${ctx.tieneEstilista ? 'sí' : 'no'}.
Estilistas disponibles para lo elegido (id | nombre | sede):
${ctx.estilistas?.map((e) => `${e.id} | ${e.nombre} | ${e.sede}`).join('\n') || '(aún no hay: primero elige servicios)'}
Catálogo (id | nombre | categoría | duración | precio):
${lista}`;

    const cuerpo = {
      model: this.config.get<string>('ANTHROPIC_MODELO', 'claude-haiku-5-5'),
      max_tokens: 300,
      system: sistema,
      tools: HERRAMIENTAS,
      messages: historial,
    };
    let bloques: Bloque[];
    try {
      bloques = alFrase
        ? await this.enVivo(clave, cuerpo, alFrase)
        : await this.deUnaVez(clave, cuerpo);
    } catch {
      throw new ServiceUnavailableException(
        'El asistente no está disponible ahora. Puedes reservar con el formulario.',
      );
    }
    const acciones = AsistenteService.acciones(
      bloques,
      new Set(servicios.map((s) => s.id)),
      ctx,
      hoy,
    );
    const texto =
      bloques
        .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
        .map((b) => b.text.trim())
        .join(' ')
        .trim() ||
      (acciones.length
        ? 'Listo, te preparé la reserva. Toca el botón para continuar.'
        : 'Cuéntame qué te quieres hacer y te ayudo a reservar.');
    return { texto, acciones };
  }

  private async pedirClaude(clave: string, cuerpo: object) {
    const r = await fetch(API, {
      method: 'POST',
      headers: {
        'x-api-key': clave,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(25_000),
    });
    if (!r.ok) {
      // Solo el código: nunca la clave ni los mensajes
      this.log.warn(`La API de Claude respondió ${r.status}`);
      throw new Error(String(r.status));
    }
    return r;
  }

  private async deUnaVez(clave: string, cuerpo: object): Promise<Bloque[]> {
    const r = await this.pedirClaude(clave, cuerpo);
    const datos = (await r.json()) as { content?: Bloque[] };
    return datos.content ?? [];
  }

  /** Lee la respuesta de Claude en streaming y entrega cada frase completa. */
  private async enVivo(
    clave: string,
    cuerpo: object,
    alFrase: (frase: string) => void,
  ): Promise<Bloque[]> {
    const r = await this.pedirClaude(clave, { ...cuerpo, stream: true });
    if (!r.body) throw new Error('sin cuerpo');
    const bloques: (Bloque & { json?: string })[] = [];
    let pendiente = '';
    const soltar = (final = false) => {
      for (;;) {
        const m = /^([\s\S]*?[.!?…])(\s+)/.exec(pendiente);
        if (!m || m[1].trim().length < 2) break;
        alFrase(m[1].trim());
        pendiente = pendiente.slice(m[0].length);
      }
      if (final && pendiente.trim()) {
        alFrase(pendiente.trim());
        pendiente = '';
      }
    };
    const lector = r.body.getReader();
    const decodificador = new TextDecoder();
    let resto = '';
    for (;;) {
      const { value, done } = await lector.read();
      if (done) break;
      resto += decodificador.decode(value, { stream: true });
      const lineas = resto.split('\n');
      resto = lineas.pop() ?? '';
      for (const linea of lineas) {
        if (!linea.startsWith('data:')) continue;
        let ev: {
          type?: string;
          index?: number;
          content_block?: { type: string; name?: string };
          delta?: { type?: string; text?: string; partial_json?: string };
        };
        try {
          ev = JSON.parse(linea.slice(5)) as typeof ev;
        } catch {
          continue;
        }
        const i = ev.index ?? 0;
        if (ev.type === 'content_block_start' && ev.content_block) {
          bloques[i] =
            ev.content_block.type === 'tool_use'
              ? {
                  type: 'tool_use',
                  name: ev.content_block.name ?? '',
                  input: {},
                  json: '',
                }
              : { type: 'text', text: '' };
        } else if (ev.type === 'content_block_delta' && ev.delta) {
          const b = bloques[i];
          if (ev.delta.type === 'text_delta' && b?.type === 'text') {
            b.text += ev.delta.text ?? '';
            pendiente += ev.delta.text ?? '';
            soltar();
          } else if (
            ev.delta.type === 'input_json_delta' &&
            b?.type === 'tool_use'
          ) {
            b.json = (b.json ?? '') + (ev.delta.partial_json ?? '');
          }
        } else if (ev.type === 'content_block_stop') {
          const b = bloques[i];
          if (b?.type === 'tool_use') {
            try {
              b.input = JSON.parse(b.json || '{}') as Record<string, unknown>;
            } catch {
              b.input = {};
            }
          }
          if (b?.type === 'text') soltar(true);
        }
      }
    }
    soltar(true);
    return bloques.filter(Boolean);
  }
}
