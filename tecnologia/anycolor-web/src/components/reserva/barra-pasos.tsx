'use client';
// Barra de pasos de vidrio: el paso actual va en una píldora marina que se desliza.
// Tocar un paso ya visitado vuelve a él.
import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '@/lib/cn';

export const PASOS = ['Servicios', 'Estilista', 'Horario', 'Confirmar'] as const;

export function BarraPasos({ actual, maximo, onIr, terminado }: { actual: number; maximo: number; onIr: (n: number) => void; terminado?: boolean }) {
  return (
    <nav aria-label="Pasos de la reserva" className="vidrio shrink-0 rounded-full p-1">
      <ol className="grid grid-cols-4">
        {PASOS.map((p, i) => {
          const hecho = terminado || i < actual;
          const activo = !terminado && i === actual;
          return (
            <li key={p}>
              <button
                type="button"
                disabled={terminado || i > maximo}
                aria-current={activo ? 'step' : undefined}
                onClick={() => onIr(i)}
                className={cn(
                  'presiona relative flex h-10 w-full items-center justify-center gap-1.5 rounded-full px-1 text-[13px] font-semibold sm:text-sm',
                  activo ? 'text-white' : hecho ? 'text-marino-700 hover:bg-white/70' : 'text-suave enabled:hover:bg-white/70',
                  'disabled:cursor-default disabled:active:scale-100',
                )}
              >
                {activo && (
                  <motion.span
                    layoutId="paso-activo"
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                    className="absolute inset-0 rounded-full bg-boton shadow-[0_6px_16px_rgb(22_58_120/0.3)]"
                    aria-hidden
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  {hecho ? (
                    <Check className="size-3.5 shrink-0" strokeWidth={3} aria-hidden />
                  ) : (
                    <span className={cn('hidden size-5 items-center justify-center rounded-full text-[11px] tabular-nums sm:flex', activo ? 'bg-white/20' : 'bg-marino-100')}>{i + 1}</span>
                  )}
                  {p}
                  {hecho && <span className="sr-only">(listo)</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
