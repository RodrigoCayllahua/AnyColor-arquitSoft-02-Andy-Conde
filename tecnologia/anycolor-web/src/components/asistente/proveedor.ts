// Contrato del asistente de reservas y una implementación de demostración (sin llamadas externas).
//
// Para conectar el modelo real: crear otra clase que implemente AsistenteProveedor y llame a un
// endpoint propio del backend (por ejemplo POST /api/v1/asistente con { mensaje, contexto });
// el backend consulta al modelo y responde con el mismo formato RespuestaAsistente.
// Luego se pasa esa clase al <Asistente proveedor={...} /> en lugar de AsistenteDemo.
import type { Servicio } from '@/lib/api';
import { MAX_MINUTOS_COMBINADOS, MAX_SERVICIOS, normalizar, sumarDias } from '@/lib/api-reservas';
import { hoyEnLima } from '@/lib/api';

export interface ContextoAsistente {
  servicios: Servicio[];
  seleccion: string[];
  tieneEstilista: boolean;
  /** Nombre de pila de la clienta con sesión (para saludarla). */
  nombre?: string;
  /** Paso actual: 0 servicios · 1 estilista · 2 horario · 3 confirmar */
  paso?: number;
  /** Estilistas que pueden atender lo elegido, con su sede. */
  estilistas?: { id: string; nombre: string; sede: string }[];
}

export type AccionAsistente =
  | { tipo: 'elegir-servicios'; servicioIds: string[]; texto: string }
  | { tipo: 'ver-horarios'; fecha: string; texto: string }
  | { tipo: 'elegir-estilista'; estilistaId: string; texto: string };

export interface RespuestaAsistente {
  texto: string;
  acciones?: AccionAsistente[];
}

export interface AsistenteProveedor {
  saludo(ctx: ContextoAsistente): RespuestaAsistente;
  sugerencias: string[];
  /** alFrase: si se pasa, la respuesta llega en vivo, frase por frase (para hablar sin esperar). */
  responder(mensaje: string, ctx: ContextoAsistente, alFrase?: (frase: string) => void): Promise<RespuestaAsistente>;
}

// Palabras que la clienta suele usar para cada servicio del catálogo
const SINONIMOS: [RegExp, RegExp][] = [
  [/manicur|unas de las manos|\bunas\b|\bgel\b/, /manicur/],
  [/pedicur|pies/, /pedicur/],
  [/corte|cortar/, /corte/],
  [/cepillad|brushing/, /cepillad/],
  [/peinad|evento|boda|fiesta/, /peinado/],
  [/tinte|raiz|canas|color/, /tinte|color/],
  [/balayage|mecha|iluminac|rubio/, /balayage|mecha/],
  [/queratina|keratina|alisad|lacio|frizz/, /queratina|alisad/],
  [/botox|tratamiento|hidrata/, /botox|tratamiento/],
  [/ceja|depila/, /ceja|depila/],
];

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class AsistenteDemo implements AsistenteProveedor {
  sugerencias = ['Quiero agendar una cita', '¿Qué ofertas tienen?', '¿Qué productos venden?'];

  saludo(): RespuestaAsistente {
    return {
      texto: 'Hola, soy tu asistente de AnyColor. Cuéntame qué te quieres hacer y te preparo la reserva: los servicios, la estilista y el horario.',
    };
  }

  /** Detecta servicios del catálogo por palabras clave (sin tildes ni mayúsculas). */
  private detectar(mensaje: string, servicios: Servicio[]) {
    const texto = normalizar(mensaje);
    const elegidos: Servicio[] = [];
    for (const [pide, nombre] of SINONIMOS) {
      if (!pide.test(texto)) continue;
      const s = servicios.find((x) => nombre.test(normalizar(`${x.nombre} ${x.categoria}`)));
      if (s && !elegidos.includes(s)) elegidos.push(s);
    }
    // También por el nombre exacto del servicio
    for (const s of servicios) {
      if (texto.includes(normalizar(s.nombre)) && !elegidos.includes(s)) elegidos.push(s);
    }
    return elegidos.slice(0, MAX_SERVICIOS);
  }

  async responder(mensaje: string, ctx: ContextoAsistente): Promise<RespuestaAsistente> {
    await espera(450);                                  // pausa breve para que se lea como conversación
    const texto = normalizar(mensaje);
    const encontrados = this.detectar(mensaje, ctx.servicios);
    const pideHorario = /horario|hora|manana|hoy|turno|disponib|cuando/.test(texto);
    const pidePrecio = /cuanto|precio|cuesta|vale|costo/.test(texto);

    if (encontrados.length) {
      const minutos = encontrados.reduce((t, s) => t + s.duracionMin, 0);
      const total = encontrados.reduce((t, s) => t + (s.precioOferta != null && s.precioOferta < s.precio ? s.precioOferta : s.precio), 0);
      const nombres = encontrados.map((s) => s.nombre).join(' y ');
      const largo = encontrados.length > 1 && minutos > MAX_MINUTOS_COMBINADOS;
      return {
        texto: largo
          ? `Encontré ${nombres}. Juntos duran ${minutos} min y una cita puede durar hasta 3 horas; te conviene reservarlos en dos citas. ¿Empezamos con el primero?`
          : pidePrecio
            ? `${nombres}: S/ ${total.toFixed(2)} en total, unos ${minutos} min. ¿Te preparo la reserva?`
            : `Perfecto: ${nombres} (unos ${minutos} min, S/ ${total.toFixed(2)}). Te llevo a elegir estilista y horario.`,
        acciones: [{
          tipo: 'elegir-servicios',
          servicioIds: (largo ? encontrados.slice(0, 1) : encontrados).map((s) => s.id),
          texto: largo ? `Reservar ${encontrados[0].nombre}` : 'Elegir estilista y horario',
        }],
      };
    }

    if (pideHorario) {
      const manana = sumarDias(hoyEnLima(), 1);
      if (ctx.seleccion.length && ctx.tieneEstilista) {
        return {
          texto: 'Te muestro los horarios de mañana con tu estilista. Los que dicen "Reservando" los está tomando otra persona en este momento.',
          acciones: [{ tipo: 'ver-horarios', fecha: manana, texto: 'Ver horarios de mañana' }],
        };
      }
      return {
        texto: 'Los horarios dependen del servicio y de la estilista. Dime qué te quieres hacer (por ejemplo "manicure y pedicure") y te muestro lo libre de mañana.',
      };
    }

    return {
      texto: 'Aún no entiendo bien eso. Prueba con el nombre del servicio, por ejemplo "corte y cepillado", "uñas en gel" o "queratina".',
    };
  }
}
