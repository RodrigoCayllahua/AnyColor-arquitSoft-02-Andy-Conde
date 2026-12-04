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
    const [s, sedes] = await Promise.all([
      this.pool.query<ServicioFila>(
        `SELECT id, nombre, categoria, duracion_min AS "duracionMin", precio::float AS precio,
                precio_oferta::float AS "precioOferta"
         FROM servicios WHERE activo ORDER BY categoria, nombre`,
      ),
      this.pool.query<{ nombre: string; direccion: string | null }>(
        'SELECT nombre, direccion FROM sedes ORDER BY nombre',
      ),
    ]);
    return { servicios: s.rows, sedes: sedes.rows };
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

  async responder(mensajes: MensajeChat[], ctx: ContextoChat) {
    const clave = this.config.get<string>('ANTHROPIC_API_KEY');
    if (!clave)
      throw new ServiceUnavailableException(
        'El asistente con IA no está configurado',
      );
    const historial = AsistenteService.historial(mensajes.slice(-12));
    if (!historial.length)
      throw new ServiceUnavailableException('No hay mensaje que responder');

    const { servicios, sedes } = await this.catalogo();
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
    const sistema = `Eres Dyro, el asistente virtual de AnyColor Salón, un salón de belleza en Lima, Perú.
Hablas en español peruano, cálido y respetuoso (de "tú"). Muchas clientas son adultas mayores: frases cortas y claras, máximo 2 oraciones (se leen en voz alta). Si ya sabes qué servicio, estilista o día quiere, usa la herramienta de inmediato en vez de preguntar de nuevo.
Hoy es ${hoy} (zona America/Lima). Horario: lunes a sábado 10:00-20:00, domingo 10:00-17:00.
Sedes: ${sedes.map((s) => `${s.nombre}${s.direccion ? ` (${s.direccion})` : ''}`).join('; ')}.
Tu trabajo: guiar a la clienta paso a paso, UNA pregunta a la vez, en este orden:
1) Servicio: qué se quiere hacer (dale precio y duración) → elegir_servicios.
2) Sede y estilista: menciona las estilistas disponibles con su sede y pregunta con quién o en qué sede prefiere → elegir_estilista.
3) Día y horario: pregunta qué día le acomoda → ver_horarios; la web muestra las horas libres para que toque una.
4) Confirmar: dile que revise el resumen y toque "Confirmar" (y que puede pagar en línea).
Si pregunta por horarios de atención o sedes, respóndele y vuelve al paso en que está.
Reglas:
- Usa SOLO precios y servicios del catálogo. Si algo no existe, dilo y sugiere lo más parecido.
- Una cita dura como máximo 3 horas; si los servicios suman más, sugiere dividirlos.
- Cuando sepas qué servicios quiere, usa elegir_servicios. Si ya eligió servicios y estilista y pregunta por horarios, usa ver_horarios.
- No inventes horarios libres: los muestra la web.
- No pidas datos personales ni de tarjeta. El pago se hace en la web.
- Si preguntan algo fuera del salón, redirige amablemente a la reserva.
Clienta: ${ctx.nombre ? ctx.nombre : 'sin sesión (si quiere confirmar, deberá ingresar)'}. Llámala por su nombre a veces.
Estado de la reserva: paso ${ctx.paso ?? 0} de 3; servicios elegidos: ${elegidos.join(', ') || 'ninguno'}; estilista elegida: ${ctx.tieneEstilista ? 'sí' : 'no'}.
Estilistas disponibles para lo elegido (id | nombre | sede):
${ctx.estilistas?.map((e) => `${e.id} | ${e.nombre} | ${e.sede}`).join('\n') || '(aún no hay: primero elige servicios)'}
Catálogo (id | nombre | categoría | duración | precio):
${lista}`;

    let datos: { content?: Bloque[] };
    try {
      const r = await fetch(API, {
        method: 'POST',
        headers: {
          'x-api-key': clave,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: this.config.get<string>(
            'ANTHROPIC_MODELO',
            'claude-haiku-5-5',
          ),
          max_tokens: 300,
          system: sistema,
          tools: HERRAMIENTAS,
          messages: historial,
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!r.ok) {
        // Solo el código: nunca la clave ni los mensajes
        this.log.warn(`La API de Claude respondió ${r.status}`);
        throw new Error(String(r.status));
      }
      datos = (await r.json()) as { content?: Bloque[] };
    } catch {
      throw new ServiceUnavailableException(
        'El asistente no está disponible ahora. Puedes reservar con el formulario.',
      );
    }

    const bloques = datos.content ?? [];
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
}
