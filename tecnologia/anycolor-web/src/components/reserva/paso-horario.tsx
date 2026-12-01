'use client';
// Paso 3: carrusel de 14 días y píldoras de turnos en vivo.
// Cada píldora lee su estado del almacén: un evento solo vuelve a pintar el turno que cambió.
import { CalendarX2, Check, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { fechaDeDia, hoyEnLima } from '@/lib/api';
import { DIAS_RESERVABLES, horaPartes, sumarDias } from '@/lib/api-reservas';
import { cn } from '@/lib/cn';
import { useEstadoTurno, useListaTurnos, type AlmacenTurnos } from './almacen-turnos';
import { Paginado } from './paginado';

// ---------- Días ----------

export function CarruselDias({ fecha, onFecha }: { fecha: string; onFecha: (f: string) => void }) {
  const pista = useRef<HTMLDivElement>(null);
  const [hoy] = useState(() => hoyEnLima());
  const dias = Array.from({ length: DIAS_RESERVABLES }, (_, i) => sumarDias(hoy, i));

  // Mantiene el día elegido a la vista
  useEffect(() => {
    const el = pista.current?.querySelector<HTMLElement>(`[data-dia="${fecha}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [fecha]);

  const desplazar = (n: number) => pista.current?.scrollBy({ left: n * 240, behavior: 'smooth' });

  return (
    <div className="flex shrink-0 items-center gap-1.5" onPointerDownCapture={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => desplazar(-1)} aria-label="Días anteriores" className="presiona hidden size-9 shrink-0 items-center justify-center rounded-full text-marino-700 hover:bg-white/80 sm:flex">
        <ChevronLeft className="size-5" aria-hidden />
      </button>
      <div ref={pista} role="radiogroup" aria-label="Día de la cita" className="sin-barra -mx-4 flex flex-1 snap-x gap-1.5 overflow-x-auto scroll-px-4 px-4 py-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
        {dias.map((d, i) => {
          const activo = d === fecha;
          const domingo = new Date(`${d}T12:00:00-05:00`).getUTCDay() === 0;
          return (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={activo}
              data-dia={d}
              onClick={() => onFecha(d)}
              aria-label={`${fechaDeDia(d, { weekday: 'long', day: 'numeric', month: 'long' })}${domingo ? ', horario de domingo hasta las 5 p. m.' : ''}`}
              className={cn(
                'presiona flex h-[3.75rem] w-[3.25rem] shrink-0 snap-start flex-col items-center justify-center rounded-2xl border leading-none sm:min-w-[3.25rem] sm:flex-1',
                activo ? 'border-boton bg-boton text-white shadow-[0_8px_20px_rgb(22_58_120/0.28)]' : 'border-white bg-white/70 hover:border-[#7AA7FF] hover:bg-white',
              )}
            >
              <span className={cn('text-[11px] font-medium first-letter:uppercase', activo ? 'text-white/75' : 'text-suave')}>
                {i === 0 ? 'Hoy' : fechaDeDia(d, { weekday: 'short' }).replace('.', '')}
              </span>
              <span className="mt-1 text-lg font-semibold tabular-nums">{Number(d.slice(8))}</span>
              <span className={cn('mt-0.5 text-[10px]', activo ? 'text-white/70' : 'text-suave')}>{fechaDeDia(d, { month: 'short' }).replace('.', '')}</span>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => desplazar(1)} aria-label="Días siguientes" className="presiona hidden size-9 shrink-0 items-center justify-center rounded-full text-marino-700 hover:bg-white/80 sm:flex">
        <ChevronRight className="size-5" aria-hidden />
      </button>
    </div>
  );
}

// ---------- Turnos ----------

interface Mio { inicio: string; fin: string }

interface PropsPildora {
  almacen: AlmacenTurnos;
  inicio: string;
  mio: Mio | null;
  /** El turno se eligió sin sesión: aún no está guardado. */
  local: boolean;
  pendiente: string | null;
  onElegir: (inicio: string) => void;
}

const PildoraTurno = memo(function PildoraTurno({ almacen, inicio, mio, local, pendiente, onElegir }: PropsPildora) {
  const servidor = useEstadoTurno(almacen, inicio);
  if (!servidor) return null;
  const fin = almacen.fin(inicio);
  const t = Date.parse(inicio);
  const esMio = !!mio && inicio === mio.inicio;
  const dentroDeMio = !!mio && !esMio && t > Date.parse(mio.inicio) && t < Date.parse(mio.fin);
  // Un turno vecino aparece "en proceso" por mi propio bloqueo: para mí sigue libre
  const tocaMio = !!mio && t < Date.parse(mio.fin) && Date.parse(fin) > Date.parse(mio.inicio);
  const estado = esMio ? 'mio' : dentroDeMio ? 'incluido' : servidor === 'en_proceso' && tocaMio && !local ? 'libre' : servidor;
  const cargando = pendiente === inicio;
  const { cifra, periodo } = horaPartes(inicio);

  const texto = {
    mio: local ? 'Elegido' : 'Tu horario',
    incluido: 'Continúa',
    libre: 'Disponible',
    en_proceso: 'Reservando',
    ocupado: 'Ocupado',
    pasado: 'Pasó',
  }[estado];
  const clicable = estado === 'libre' || estado === 'mio' || estado === 'incluido';

  return (
    <button
      type="button"
      onClick={clicable && !pendiente ? () => onElegir(inicio) : undefined}
      aria-disabled={!clicable || undefined}
      aria-pressed={estado === 'mio'}
      aria-label={`${cifra} ${periodo}, ${texto}`}
      data-estado={estado}
      className={cn(
        'relative flex size-full flex-col items-center justify-center rounded-2xl border text-center leading-none',
        'transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[var(--ease-out)]',
        clicable && 'presiona',
        estado === 'libre' && 'border-[#7AA7FF] bg-white/80 text-texto hover:bg-white hover:shadow-[0_6px_16px_rgb(30_76_154/0.16)]',
        estado === 'mio' && 'border-boton bg-boton text-white shadow-[0_10px_24px_rgb(22_58_120/0.3)]',
        estado === 'incluido' && 'border-boton/25 bg-boton/10 text-marino-700',
        estado === 'en_proceso' && 'cursor-not-allowed border-amber-300/80 bg-amber-50 text-amber-800',
        estado === 'ocupado' && 'cursor-not-allowed border-transparent bg-slate-200/45 text-slate-400',
        estado === 'pasado' && 'cursor-not-allowed border-transparent bg-transparent text-slate-400 opacity-60',
      )}
    >
      <span className={cn('text-[15px] font-semibold tabular-nums', estado === 'ocupado' && 'line-through decoration-slate-400/70')}>
        {cifra}<span className="ml-0.5 text-[10px] font-medium">{periodo}</span>
      </span>
      <span className="mt-1.5 flex items-center gap-1 text-[11px] font-medium">
        {cargando ? <Loader2 className="size-3 animate-spin" aria-hidden />
          : estado === 'mio' ? <Check className="size-3" strokeWidth={3} aria-hidden />
            : estado === 'en_proceso' ? (
              <span className="relative flex size-1.5" aria-hidden>
                <span className="absolute inset-0 animate-ping rounded-full bg-amber-500/60 [animation-duration:1.6s]" />
                <span className="relative size-1.5 rounded-full bg-amber-500" />
              </span>
            ) : null}
        {cargando ? 'Guardando' : texto}
      </span>
    </button>
  );
});

export function Leyenda() {
  return (
    <ul className="flex shrink-0 flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-suave" aria-label="Qué significa cada color">
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border border-[#7AA7FF] bg-white" aria-hidden />Disponible</li>
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-amber-400" aria-hidden />Alguien está reservando</li>
      <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-slate-300" aria-hidden />Ocupado</li>
    </ul>
  );
}

/** Región aria-live que anuncia los cambios de turnos en vivo sin volver a pintar la página. */
export function AnuncioTurnos({ anunciador }: { anunciador: EventTarget }) {
  const [texto, setTexto] = useState('');
  useEffect(() => {
    const oir = (e: Event) => setTexto((e as CustomEvent<string>).detail);
    anunciador.addEventListener('anuncio', oir);
    return () => anunciador.removeEventListener('anuncio', oir);
  }, [anunciador]);
  return <p className="sr-only" role="status" aria-live="polite">{texto}</p>;
}

interface PropsGrilla {
  almacen: AlmacenTurnos;
  fecha: string;
  mio: Mio | null;
  local: boolean;
  pendiente: string | null;
  error: string;
  onElegir: (inicio: string) => void;
  onDiaSiguiente: () => void;
}

export function GrillaTurnos({ almacen, fecha, mio, local, pendiente, error, onElegir, onDiaSiguiente }: PropsGrilla) {
  const { lista, listo } = useListaTurnos(almacen);

  if (error) {
    return <p role="alert" className="rounded-2xl bg-error-50 p-4 text-sm text-error-700">{error}</p>;
  }
  if (!listo) {
    return (
      <div className="grid grid-cols-3 content-start gap-2 sm:grid-cols-5 lg:grid-cols-6" aria-hidden>
        {Array.from({ length: 9 }, (_, i) => <div key={i} className="esqueleto h-14 rounded-2xl bg-white/70" />)}
      </div>
    );
  }
  if (!lista.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-marino-50 text-marino-700"><CalendarX2 className="size-6" aria-hidden /></span>
        <p className="mt-3 font-semibold">{fecha === hoyEnLima() ? 'Por hoy ya no quedan horarios' : 'No hay horarios este día'}</p>
        <p className="mt-1 text-sm text-suave">Los servicios deben terminar antes del cierre del salón.</p>
        <button type="button" onClick={onDiaSiguiente} className="presiona mt-4 h-10 rounded-full border border-borde-fuerte bg-white/80 px-5 text-sm font-semibold hover:bg-white">Ver el día siguiente</button>
      </div>
    );
  }
  return (
    <Paginado
      items={lista}
      clave={(i) => i}
      alto={56}
      anchoMin={96}
      maxColumnas={6}
      etiqueta="Horarios"
      reinicio={fecha}
      claveInicial={mio?.inicio}
      render={(inicio) => (
        <PildoraTurno almacen={almacen} inicio={inicio} mio={mio} local={local} pendiente={pendiente} onElegir={onElegir} />
      )}
    />
  );
}
