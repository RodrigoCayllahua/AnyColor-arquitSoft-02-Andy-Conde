'use client';
// Acordeón accesible: botón con aria-expanded y panel que se despliega sin saltos.
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  titulo: string;
  resumen?: string;
  icono?: LucideIcon;
  abierto?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function Acordeon({ titulo, resumen, icono: Icono, abierto: inicial = false, children, className }: Props) {
  const [abierto, setAbierto] = useState(inicial);
  const id = useId();
  return (
    <div className={cn('overflow-hidden rounded-2xl border border-borde bg-superficie', className)}>
      <h3>
        <button
          type="button"
          id={`${id}-b`}
          aria-expanded={abierto}
          aria-controls={`${id}-p`}
          onClick={() => setAbierto(!abierto)}
          className="presiona flex w-full items-center gap-3 px-4 py-4 text-left hover:bg-fondo sm:px-5"
        >
          {Icono && <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-carmesi-50 text-carmesi-700"><Icono className="size-5" aria-hidden /></span>}
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{titulo}</span>
            {resumen && <span className="block truncate text-sm text-suave">{resumen}</span>}
          </span>
          <ChevronDown className={cn('size-5 shrink-0 text-suave transition-transform duration-200 ease-[var(--ease-out)]', abierto && 'rotate-180')} aria-hidden />
        </button>
      </h3>
      <div
        id={`${id}-p`}
        role="region"
        aria-labelledby={`${id}-b`}
        className={cn('grid transition-[grid-template-rows] duration-300 ease-[var(--ease-out)]', abierto ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}
      >
        <div className="min-h-0 overflow-hidden" inert={!abierto}>
          <div className="border-t border-borde px-4 py-4 sm:px-5">{children}</div>
        </div>
      </div>
    </div>
  );
}
