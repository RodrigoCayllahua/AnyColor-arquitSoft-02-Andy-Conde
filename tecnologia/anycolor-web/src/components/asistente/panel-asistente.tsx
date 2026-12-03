'use client';
// =============================================================
// Panel de Dyro: vidrio blanco, orbe de cristal líquido rubí y conversación por texto o por voz.
// - Voz: el navegador convierte lo que dices en texto (Web Speech API) y Dyro responde en voz alta.
// - El orbe muestra el estado: escuchando, pensando o hablando.
// - No sabe de dónde salen las respuestas: las pide al AsistenteProveedor que recibe.
// =============================================================
import { ArrowRight, Mic, SendHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { OrbeGL, pulsoDyro, type EstadoDyro } from './orbe-gl';
import type { AccionAsistente, AsistenteProveedor, ContextoAsistente } from './proveedor';

/** Elige la voz en español más natural del equipo (voces neuronales de Edge o de Google primero). */
function mejorVoz() {
  const voces = window.speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang));
  const puntos = (v: SpeechSynthesisVoice) =>
    (/natural|neural|online/i.test(v.name) ? 50 : 0) + (/google/i.test(v.name) ? 30 : 0) +
    (/es-PE/i.test(v.lang) ? 20 : /es-(MX|US|419|CO|AR)/i.test(v.lang) ? 12 : 0);
  return voces.sort((a, b) => puntos(b) - puntos(a))[0];
}

interface Mensaje { id: number; de: 'asistente' | 'clienta'; texto: string; acciones?: AccionAsistente[] }

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  proveedor: AsistenteProveedor;
  contexto: ContextoAsistente;
  onAccion: (a: AccionAsistente) => void;
}

// Tipos mínimos del reconocimiento de voz del navegador
interface ResultadoVoz { isFinal: boolean; 0: { transcript: string } }
interface EventoVoz { results: ArrayLike<ResultadoVoz> }
interface Reconocedor {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: EventoVoz) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void;
}
type ClaseReconocedor = new () => Reconocedor;
const claseVoz = (): ClaseReconocedor | undefined => {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: ClaseReconocedor; webkitSpeechRecognition?: ClaseReconocedor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

const ETIQUETA: Record<EstadoDyro, string> = { reposo: 'En línea', escuchando: 'Escuchando', pensando: 'Pensando', hablando: 'Hablando' };

let siguienteId = 0;

export function PanelAsistente({ abierto, onCerrar, proveedor, contexto, onAccion }: Props) {
  const quieto = useReducedMotion();
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState('');
  const [escribiendo, setEscribiendo] = useState(false);
  const [escuchando, setEscuchando] = useState(false);
  const [hablando, setHablando] = useState(false);
  const [leer, setLeer] = useState(true); // Dyro habla por defecto; se puede silenciar
  const [avisoVoz, setAvisoVoz] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const reconocedor = useRef<Reconocedor | null>(null);
  const ctx = useRef(contexto);
  useEffect(() => { ctx.current = contexto; });
  const hayVoz = typeof window !== 'undefined' && !!claseVoz();

  const estado: EstadoDyro = escuchando ? 'escuchando' : escribiendo ? 'pensando' : hablando ? 'hablando' : 'reposo';

  // Saludo la primera vez que se abre

  useEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight, behavior: quieto ? 'auto' : 'smooth' });
  }, [mensajes, escribiendo, quieto]);

  /** Lee en voz alta la respuesta de Dyro (voz en español si el equipo la tiene). */
  const decir = useCallback((t: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(t);
      const voz = mejorVoz();
      if (voz) u.voice = voz;
      u.lang = voz?.lang ?? 'es-PE';
      u.rate = 0.97;
      u.pitch = 1.02;
      u.onboundary = () => { pulsoDyro.valor = 1; }; // el humo del orbe late con cada palabra
      u.onstart = () => setHablando(true);
      u.onend = () => setHablando(false);
      u.onerror = () => setHablando(false);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      setHablando(false);
    }
  }, []);

  // Saludo la primera vez que se abre (con el nombre de la clienta) y lo dice en voz alta
  useEffect(() => {
    if (abierto && mensajes.length === 0) {
      const s = proveedor.saludo(ctx.current);
      setMensajes([{ id: ++siguienteId, de: 'asistente', ...s }]);
      if (leer) decir(s.texto);
    }
    if (abierto) setTimeout(() => campo.current?.focus(), 120);
  }, [abierto, mensajes.length, proveedor, leer, decir]);

  const callar = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    setHablando(false);
  }, []);

  const detenerEscucha = useCallback(() => {
    reconocedor.current?.stop();
    reconocedor.current = null;
    setEscuchando(false);
  }, []);

  useEffect(() => {
    if (!abierto) { detenerEscucha(); callar(); return; }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [abierto, onCerrar, detenerEscucha, callar]);

  async function enviar(t: string, porVoz = false) {
    const limpio = t.trim();
    if (!limpio || escribiendo) return;
    callar();
    setTexto('');
    setMensajes((m) => [...m, { id: ++siguienteId, de: 'clienta', texto: limpio }]);
    setEscribiendo(true);
    try {
      const r = await proveedor.responder(limpio, ctx.current);
      setMensajes((m) => [...m, { id: ++siguienteId, de: 'asistente', ...r }]);
      if (leer || porVoz) decir(r.texto);
    } catch {
      setMensajes((m) => [...m, { id: ++siguienteId, de: 'asistente', texto: 'No pude responder ahora. Intenta otra vez en un momento.' }]);
    } finally {
      setEscribiendo(false);
    }
  }

  /** Micrófono: escucha, escribe lo que entiende y lo envía al terminar de hablar. */
  function microfono() {
    setAvisoVoz('');
    if (escuchando) { detenerEscucha(); return; }
    const Clase = claseVoz();
    if (!Clase) { setAvisoVoz('Tu navegador no permite hablar por voz. Prueba con Chrome, Edge o Safari, o escribe tu mensaje.'); return; }
    callar();
    const r = new Clase();
    r.lang = 'es-PE';
    r.interimResults = true;
    r.continuous = false;
    let final = '';
    r.onresult = (e) => {
      const partes = Array.from(e.results);
      const dicho = partes.map((x) => x[0].transcript).join('');
      setTexto(dicho);
      if (partes[partes.length - 1]?.isFinal) final = dicho;
    };
    r.onerror = (e) => {
      setAvisoVoz(e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? 'Permite el micrófono en tu navegador (el candado junto a la dirección) para hablar con Dyro.'
        : e.error === 'no-speech' ? 'No te escuché. Toca el micrófono e intenta de nuevo.' : 'No pude usar el micrófono. Puedes escribir tu mensaje.');
    };
    r.onend = () => {
      reconocedor.current = null;
      setEscuchando(false);
      if (final.trim()) { setLeer(true); void enviar(final, true); }
    };
    try {
      r.start();
      reconocedor.current = r;
      setEscuchando(true);
    } catch {
      setAvisoVoz('No pude usar el micrófono. Puedes escribir tu mensaje.');
    }
  }

  const soloSaludo = mensajes.length <= 1;

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          role="dialog"
          aria-label="Dyro, asistente de reservas"
          initial={quieto ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={quieto ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10, transition: { duration: 0.15 } }}
          transition={{ type: 'spring', duration: 0.38, bounce: 0.12 }}
          style={{ transformOrigin: 'bottom right' }}
          className={cn(
            // Vidrio blanco con un resplandor rubí y verde azulado muy suave
            'fixed z-[60] flex flex-col overflow-hidden rounded-[1.75rem] border border-white/90 text-[#1d1218]',
            'bg-[radial-gradient(60%_40%_at_50%_0%,rgb(255_42_77/0.14),transparent_70%),radial-gradient(50%_40%_at_100%_100%,rgb(24_200_184/0.1),transparent_70%),rgb(255_255_255/0.72)]',
            'shadow-[0_24px_60px_rgb(90_20_40/0.22),inset_0_1px_0_rgb(255_255_255/0.95)] backdrop-blur-2xl backdrop-saturate-150',
            'inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] top-[12dvh]',
            'sm:inset-x-auto sm:bottom-6 sm:right-6 sm:top-auto sm:h-[min(38rem,calc(100dvh-5rem))] sm:w-[24rem]',
          )}
        >
          <header className="relative shrink-0 px-4 pt-3">
            <button type="button" onClick={onCerrar} aria-label="Cerrar a Dyro" className="presiona absolute right-3 top-3 z-10 rounded-full p-1.5 text-[#6e5f67] hover:bg-black/5 hover:text-[#1d1218]">
              <X className="size-5" aria-hidden />
            </button>
            <p className="flex items-center gap-1.5 text-sm font-semibold" role="status">
              <span className={cn('size-2 rounded-full', estado === 'reposo' ? 'bg-[#18c8b8]' : 'bg-[#ff2a4d]')} aria-hidden />
              Dyro <span className="font-normal text-[#6e5f67]">· {ETIQUETA[estado]}</span>
            </p>
            <OrbeGL estado={estado} className="mx-auto h-36 w-36 sm:h-40 sm:w-40" />
          </header>

          <div ref={lista} className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-4 pb-3" aria-live="polite">
            {mensajes.map((m) => (
              <div key={m.id} className={cn('flex flex-col', m.de === 'clienta' ? 'items-end' : 'items-start')}>
                <p className={cn(
                  'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed',
                  m.de === 'clienta'
                    ? 'rounded-br-md bg-[linear-gradient(135deg,#ff4d6d,#c4102f)] text-white shadow-[0_6px_18px_rgb(196_16_47/0.28)]'
                    : 'rounded-bl-md border border-white bg-white/75 shadow-[0_4px_14px_rgb(90_20_40/0.07)]',
                )}>
                  {m.texto}
                </p>
                {m.acciones?.map((a) => (
                  <button
                    key={a.texto}
                    type="button"
                    onClick={() => onAccion(a)}
                    className="presiona mt-1.5 flex items-center gap-1.5 rounded-full border border-[#ff2a4d]/40 bg-white px-3.5 py-2 text-[13px] font-semibold text-[#c4102f] shadow-[0_4px_12px_rgb(196_16_47/0.12)] hover:bg-[#fff0f2]"
                  >
                    {a.texto}<ArrowRight className="size-3.5" aria-hidden />
                  </button>
                ))}
              </div>
            ))}
            {escribiendo && (
              <div className="flex w-14 items-center justify-center gap-1 rounded-2xl rounded-bl-md bg-white/75 py-3" aria-label="Dyro está pensando">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="esqueleto size-1.5 rounded-full bg-[#c4102f]/60" style={{ animationDelay: `${i * 160}ms` }} />
                ))}
              </div>
            )}
          </div>

          {soloSaludo && (
            <div className="flex flex-wrap gap-1.5 px-4 pb-2" aria-label="Sugerencias">
              {proveedor.sugerencias.map((s) => (
                <button key={s} type="button" onClick={() => enviar(s)} className="presiona rounded-full border border-black/[0.08] bg-white/70 px-3 py-1.5 text-xs font-medium hover:border-[#ff2a4d]/40 hover:bg-[#fff0f2]">
                  {s}
                </button>
              ))}
            </div>
          )}

          {avisoVoz && <p role="alert" className="mx-4 mb-2 rounded-xl bg-[#fff0f2] px-3 py-2 text-xs text-[#a30d2c]">{avisoVoz}</p>}

          {/* Dock en píldora: micrófono, texto, voz alta y enviar */}
          <form onSubmit={(e) => { e.preventDefault(); void enviar(texto); }} className="m-3 mt-1 flex items-center gap-1.5 rounded-full border border-white bg-white/80 p-1.5 shadow-[0_8px_24px_rgb(90_20_40/0.1)]">
            <button
              type="button"
              onClick={microfono}
              aria-pressed={escuchando}
              aria-label={escuchando ? 'Dejar de escuchar' : 'Hablar por voz'}
              title={hayVoz ? 'Hablar por voz' : 'Tu navegador no permite voz'}
              className={cn('presiona flex size-11 shrink-0 items-center justify-center rounded-full border transition-colors',
                escuchando ? 'animate-pulse border-[#ff2a4d] bg-[#ff2a4d] text-white shadow-[0_0_18px_rgb(255_42_77/0.5)]' : 'border-black/[0.08] bg-white text-[#1d1218] hover:bg-[#fff0f2]')}
            >
              <Mic className="size-5" aria-hidden />
            </button>
            <label htmlFor="mensaje-dyro" className="sr-only">Escribe tu mensaje</label>
            <input
              id="mensaje-dyro"
              ref={campo}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={escuchando ? 'Te escucho…' : 'Escribe o habla con Dyro…'}
              autoComplete="off"
              maxLength={300}
              className="h-11 min-w-0 flex-1 bg-transparent px-2 text-base placeholder:text-[#8a7b83] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => { if (leer) callar(); setLeer(!leer); }}
              aria-pressed={leer}
              aria-label={leer ? 'No leer las respuestas en voz alta' : 'Leer las respuestas en voz alta'}
              className={cn('presiona flex size-11 shrink-0 items-center justify-center rounded-full border transition-colors',
                leer ? 'border-[#18c8b8]/60 bg-[#18c8b8]/15 text-[#0f7d73]' : 'border-black/[0.08] bg-white text-[#6e5f67] hover:bg-[#f2fbfa]')}
            >
              {leer ? <Volume2 className="size-5" aria-hidden /> : <VolumeX className="size-5" aria-hidden />}
            </button>
            <button
              type="submit"
              disabled={!texto.trim() || escribiendo}
              aria-label="Enviar"
              className="presiona flex size-11 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#ffb38a,#ff4d6d_55%,#c4102f)] text-white shadow-[0_6px_18px_rgb(255_77_109/0.35)] disabled:opacity-40"
            >
              <SendHorizontal className="size-4" aria-hidden />
            </button>
          </form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
