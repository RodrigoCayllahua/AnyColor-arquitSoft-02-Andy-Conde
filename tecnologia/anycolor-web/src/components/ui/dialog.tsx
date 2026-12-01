'use client';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  titulo: string;
  lateral?: boolean;
  /** Clases de ancho para diálogos grandes (por defecto 28rem). */
  ancho?: string;
  children: React.ReactNode;
}

/** Diálogo accesible basado en <dialog>: atrapa el foco, se cierra con Esc o al tocar fuera. */
export function Dialog({ abierto, onCerrar, titulo, lateral, ancho, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      aria-label={titulo}
      className={cn('dialogo', lateral && 'lateral')}
      onClose={onCerrar}
      onClick={(e) => { if (e.target === ref.current) onCerrar(); }}
    >
      <div className={cn(
        'flex flex-col border border-borde bg-panel text-texto shadow-flota',
        lateral ? 'h-full w-72 max-w-[85vw]' : cn('max-h-[calc(100dvh-2rem)] max-w-full rounded-tarjeta', ancho ?? 'w-[28rem]'),
      )}>
        <div className="flex items-center justify-between border-b border-borde px-5 py-3.5">
          <h2 className="text-base font-semibold">{titulo}</h2>
          <button onClick={onCerrar} aria-label="Cerrar" className="rounded-md p-1 text-suave hover:bg-fondo">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </dialog>
  );
}
