'use client';
// Barra inferior de vidrio para móvil: el ítem activo se eleva en una burbuja con brillo.
import type { LucideIcon } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import Link from 'next/link';
import { useId } from 'react';
import { cn } from '@/lib/cn';

export interface ItemNav {
  clave: string;
  texto: string;
  icono: LucideIcon;
  href?: string;
  onClick?: () => void;
  activo?: boolean;
}

export function NavVidrio({ items, etiqueta, className }: { items: ItemNav[]; etiqueta: string; className?: string }) {
  const id = useId();
  return (
    <MotionConfig reducedMotion="user">
      <nav
        aria-label={etiqueta}
        className={cn(
          'fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 md:hidden',
          'rounded-[1.75rem] border border-white/12 bg-[#081530]/70 px-2 shadow-[0_12px_40px_rgb(0_0_0/0.45),inset_0_1px_0_rgb(255_255_255/0.08)] backdrop-blur-xl',
          className,
        )}
      >
        <ul className="flex items-stretch justify-around">
          {items.map((it) => {
            const contenido = (
              <>
                {it.activo && (
                  <motion.span
                    layoutId={`burbuja-${id}`}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute left-1/2 top-0 size-11 -translate-x-1/2 -translate-y-3 rounded-full bg-carmesi-600 shadow-[0_0_26px_rgb(91_141_239/0.75),inset_0_1px_0_rgb(255_255_255/0.35)] ring-4 ring-[#081530]"
                    aria-hidden
                  />
                )}
                <it.icono
                  className={cn('relative z-10 size-5 transition-transform duration-200 ease-[var(--ease-out)]', it.activo ? '-translate-y-[0.55rem] text-white' : 'text-marino-200')}
                  aria-hidden
                />
                <span className={cn('relative z-10 mt-1 text-[0.7rem] font-medium leading-none', it.activo ? 'text-white' : 'text-marino-200')}>{it.texto}</span>
              </>
            );
            const clases = 'presiona relative flex h-14 min-w-[3.5rem] flex-col items-center justify-center px-2';
            return (
              <li key={it.clave} className="flex-1">
                {it.href ? (
                  <Link href={it.href} aria-current={it.activo ? 'page' : undefined} className={cn(clases, 'w-full')}>{contenido}</Link>
                ) : (
                  <button type="button" onClick={it.onClick} className={cn(clases, 'w-full')}>{contenido}</button>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </MotionConfig>
  );
}
