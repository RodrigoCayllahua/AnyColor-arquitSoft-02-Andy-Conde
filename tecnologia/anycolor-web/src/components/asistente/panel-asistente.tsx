'use client';
// Panel de chat del asistente: saludo, sugerencias rápidas y campo de texto.
// No sabe de dónde salen las respuestas: las pide al AsistenteProveedor que recibe.
import { ArrowRight, SendHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { EsferaVoz } from './esfera-voz';
import type { AccionAsistente, AsistenteProveedor, ContextoAsistente } from './proveedor';

interface Mensaje { id: number; de: 'asistente' | 'clienta'; texto: string; acciones?: AccionAsistente[] }

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  proveedor: AsistenteProveedor;
  contexto: ContextoAsistente;
  onAccion: (a: AccionAsistente) => void;
}

let siguienteId = 0;

export function PanelAsistente({ abierto, onCerrar, proveedor, contexto, onAccion }: Props) {
  const quieto = useReducedMotion();
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState('');
  const [escribiendo, setEscribiendo] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const ctx = useRef(contexto);
  useEffect(() => { ctx.current = contexto; });

  // Saludo la primera vez que se abre
  useEffect(() => {
    if (abierto && mensajes.length === 0) setMensajes([{ id: ++siguienteId, de: 'asistente', ...proveedor.saludo(ctx.current) }]);
    if (abierto) setTimeout(() => campo.current?.focus(), 120);
  }, [abierto, mensajes.length, proveedor]);

  useEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight, behavior: quieto ? 'auto' : 'smooth' });
  }, [mensajes, escribiendo, quieto]);

  useEffect(() => {
    if (!abierto) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [abierto, onCerrar]);

  async function enviar(t: string) {
    const limpio = t.trim();
    if (!limpio || escribiendo) return;
    setTexto('');
    setMensajes((m) => [...m, { id: ++siguienteId, de: 'clienta', texto: limpio }]);
    setEscribiendo(true);
    try {
      const r = await proveedor.responder(limpio, ctx.current);
      setMensajes((m) => [...m, { id: ++siguienteId, de: 'asistente', ...r }]);
    } catch {
      setMensajes((m) => [...m, { id: ++siguienteId, de: 'asistente', texto: 'No pude responder ahora. Intenta otra vez en un momento.' }]);
    } finally {
      setEscribiendo(false);
    }
  }

  const soloSaludo = mensajes.length <= 1;

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          role="dialog"
          aria-label="Asistente de reservas"
          initial={quieto ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={quieto ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10, transition: { duration: 0.15 } }}
          transition={{ type: 'spring', duration: 0.38, bounce: 0.12 }}
          style={{ transformOrigin: 'bottom right' }}
          className={cn(
            // Vidrio oscuro con tinte rojo de la marca (glassmorphism), sale desde el orbe
            'fixed z-[60] flex flex-col overflow-hidden rounded-[1.75rem] border border-white/20 bg-[rgb(24_10_18/0.62)] text-white shadow-[0_24px_70px_rgb(120_10_30/0.45),inset_0_1px_0_rgb(255_255_255/0.18)] backdrop-blur-2xl backdrop-saturate-150',
            'inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] top-[18dvh]',
            'sm:inset-x-auto sm:bottom-6 sm:right-6 sm:top-auto sm:h-[min(34rem,calc(100dvh-7rem))] sm:w-[23rem]',
          )}
        >
          {/* Cabecera oscura con la esfera de voz: se agita cuando el asistente responde */}
          <header className="relative shrink-0 overflow-hidden border-b border-white/10 bg-[radial-gradient(circle_at_50%_40%,rgb(226_51_74/0.25)_0%,transparent_70%)] text-white">
            <button type="button" onClick={onCerrar} aria-label="Cerrar asistente" className="presiona absolute right-3 top-3 z-10 rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white">
              <X className="size-5" aria-hidden />
            </button>
            <p className="absolute left-4 top-3.5 z-10 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/80" role="status">
              <span className="size-1.5 rounded-full bg-[#3ddc97] shadow-[0_0_8px_#3ddc97]" aria-hidden />
              {escribiendo ? 'Hablando' : 'En línea'} <span className="font-normal normal-case tracking-normal text-white/50">· AnyColor</span>
            </p>
            <EsferaVoz estado={escribiendo ? 'hablando' : 'reposo'} className="block h-36 w-full sm:h-40" />
            <p className="pb-3 text-center text-xs text-white/60">Te ayudo a reservar tu cita</p>
          </header>

          <div ref={lista} className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite">
            {mensajes.map((m) => (
              <div key={m.id} className={cn('flex flex-col', m.de === 'clienta' ? 'items-end' : 'items-start')}>
                <p className={cn(
                  'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                  m.de === 'clienta' ? 'rounded-br-md bg-[linear-gradient(135deg,#ec4058,#c41834)] text-white shadow-[0_6px_18px_rgb(226_51_74/0.35)]' : 'rounded-bl-md border border-white/15 bg-white/10 text-white backdrop-blur-md',
                )}>
                  {m.texto}
                </p>
                {m.acciones?.map((a) => (
                  <button
                    key={a.texto}
                    type="button"
                    onClick={() => onAccion(a)}
                    className="presiona mt-1.5 flex items-center gap-1.5 rounded-full border border-[#ff8a99]/60 bg-white/10 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-white/20"
                  >
                    {a.texto}<ArrowRight className="size-3.5" aria-hidden />
                  </button>
                ))}
              </div>
            ))}
            {escribiendo && (
              <div className="flex w-14 items-center justify-center gap-1 rounded-2xl rounded-bl-md bg-white/10 py-3" aria-label="El asistente está escribiendo">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="esqueleto size-1.5 rounded-full bg-white/70" style={{ animationDelay: `${i * 160}ms` }} />
                ))}
              </div>
            )}
          </div>

          {soloSaludo && (
            <div className="flex flex-wrap gap-1.5 px-4 pb-2" aria-label="Sugerencias">
              {proveedor.sugerencias.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => enviar(s)}
                  className="presiona rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:border-[#ff8a99] hover:bg-white/15"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => { e.preventDefault(); void enviar(texto); }}
            className="flex items-center gap-2 border-t border-white/10 p-3"
          >
            <label htmlFor="mensaje-asistente" className="sr-only">Escribe tu mensaje</label>
            <input
              id="mensaje-asistente"
              ref={campo}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Escribe qué te quieres hacer…"
              autoComplete="off"
              maxLength={300}
              className="h-11 min-w-0 flex-1 rounded-full border border-white/20 bg-white/10 px-4 text-sm text-white placeholder:text-white/50 focus:border-[#ff8a99] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!texto.trim() || escribiendo}
              aria-label="Enviar"
              className="presiona flex size-11 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#ec4058,#c41834)] text-white shadow-[0_0_18px_rgb(255_90_110/0.45)] disabled:opacity-40"
            >
              <SendHorizontal className="size-4" aria-hidden />
            </button>
          </form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
