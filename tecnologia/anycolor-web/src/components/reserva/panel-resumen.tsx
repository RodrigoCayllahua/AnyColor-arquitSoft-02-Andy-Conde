'use client';
// Panel fijo de abajo: lo elegido, total, duración, la cuenta regresiva del horario y el botón para seguir.
import { ArrowRight, Clock, Loader2, Timer, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fechaDeDia, soles, type Estilista, type Servicio } from '@/lib/api';
import { diaDeLima, duracionTexto, horaCorta, MAX_MINUTOS_COMBINADOS } from '@/lib/api-reservas';
import { cn } from '@/lib/cn';

const BLOQUEO_SEG = 300;

/** Reloj aislado: solo él se vuelve a pintar cada segundo. */
export function CuentaRegresiva({ expiraEn, onVencer, onSoltar }: { expiraEn: string; onVencer: () => void; onSoltar: () => void }) {
  const [ahora, setAhora] = useState(() => Date.now());
  const alVencer = useRef(onVencer);
  useEffect(() => { alVencer.current = onVencer; });
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const restante = Math.max(0, Math.ceil((Date.parse(expiraEn) - ahora) / 1000));
  useEffect(() => { if (restante === 0) alVencer.current(); }, [restante]);

  const texto = `${Math.floor(restante / 60)}:${String(restante % 60).padStart(2, '0')}`;
  const urgente = restante <= 60;
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className={cn('flex items-center gap-1.5 text-xs font-semibold', urgente ? 'text-amber-800' : 'text-marino-700')}>
          <Timer className="size-3.5 shrink-0" aria-hidden />
          <span>Guardamos tu horario por <span role="timer" aria-label={`${Math.floor(restante / 60)} minutos y ${restante % 60} segundos`} className="tabular-nums">{texto}</span></span>
        </p>
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-marino-100">
          <div
            className={cn('h-full origin-left rounded-full transition-transform duration-1000 ease-linear', urgente ? 'bg-amber-500' : 'bg-boton')}
            style={{ transform: `scaleX(${Math.min(1, restante / BLOQUEO_SEG)})` }}
          />
        </div>
      </div>
      <button type="button" onClick={onSoltar} className="presiona shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-suave hover:bg-hover hover:text-texto">
        Soltar
      </button>
    </div>
  );
}

interface Props {
  elegidos: Servicio[];
  duracion: number;
  total: number;
  estilista: Estilista | null;
  turno: string | null;
  turnoFin: string | null;
  expiraEn: string | null;
  excede: boolean;
  accion: { texto: string; deshabilitado: boolean; cargando?: boolean; onClick: () => void };
  onVencer: () => void;
  onSoltar: () => void;
  /** Botón del asistente acoplado al borde del panel. */
  orbe?: React.ReactNode;
}

export function PanelResumen({ elegidos, duracion, total, estilista, turno, turnoFin, expiraEn, excede, accion, onVencer, onSoltar, orbe }: Props) {
  const nombres = elegidos.map((s) => s.nombre).join(' + ');
  const detalles = [
    elegidos.length ? `${elegidos.length} ${elegidos.length === 1 ? 'servicio' : 'servicios'}` : null,
    estilista ? `con ${estilista.nombre}` : null,
    turno ? `${fechaDeDia(diaDeLima(turno), { weekday: 'short', day: 'numeric', month: 'short' })}, ${horaCorta(turno)}${turnoFin ? ` a ${horaCorta(turnoFin)}` : ''}` : null,
  ].filter(Boolean);

  return (
    <section aria-label="Resumen de tu reserva" className="relative shrink-0 pt-2">
      {orbe && <div className="absolute -top-14 right-3 z-10 sm:-top-7 sm:right-4 min-[1180px]:-right-20 min-[1180px]:top-1/2 min-[1180px]:-translate-y-1/2">{orbe}</div>}
      <div className="vidrio rounded-[1.6rem] p-3 sm:p-4">
        {excede && (
          <p role="alert" className="mb-2.5 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
            Juntos suman {duracionTexto(duracion)} y una cita puede durar hasta {MAX_MINUTOS_COMBINADOS / 60} horas. Quita uno y resérvalo en otra cita.
          </p>
        )}
        {expiraEn && (
          <div className="mb-2.5 border-b border-borde pb-2.5">
            <CuentaRegresiva expiraEn={expiraEn} onVencer={onVencer} onSoltar={onSoltar} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 sm:flex-nowrap">
          <div className="min-w-0 flex-1 pr-14 sm:pr-0" aria-live="polite">
            <p className={cn('truncate text-sm font-semibold', !nombres && 'font-medium text-suave')}>{nombres || 'Elige uno o varios servicios'}</p>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-suave">
              {duracion > 0 && <><Clock className="size-3.5 shrink-0" aria-hidden /><span className="tabular-nums">{duracionTexto(duracion)}</span></>}
              {detalles.length > 0 && <span className="truncate first-letter:uppercase">{duracion > 0 && '· '}{detalles.join(' · ')}</span>}
            </p>
          </div>
          <div className="flex w-full items-center gap-3 sm:w-auto sm:pr-16 min-[1180px]:pr-0">
            <p className="leading-none">
              <span className="block text-[11px] text-suave">Total</span>
              <span className="mt-1 block font-serif text-2xl tabular-nums">{soles(total)}</span>
            </p>
            <button
              type="button"
              onClick={accion.onClick}
              disabled={accion.deshabilitado || accion.cargando}
              className="presiona boton-brillo ml-auto flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-boton px-6 text-sm font-semibold text-sobre-boton hover:bg-boton-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:active:scale-100 sm:min-w-48 sm:flex-none"
            >
              {accion.cargando && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {accion.texto}
              {!accion.cargando && <ArrowRight className="size-4" aria-hidden />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
