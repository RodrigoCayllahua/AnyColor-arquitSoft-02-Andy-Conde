'use client';
// =============================================================
// Botón flotante del asistente: un pequeño orbe 3D de partículas (la misma esfera del panel)
// sobre un fondo oscuro con un borde fino que brilla en el rojo de la marca.
// Se agita al hablar; con "reducir movimiento" queda quieto.
// =============================================================
import { cn } from '@/lib/cn';
import { EsferaVoz, type EstadoOrbe } from './esfera-voz';

export type { EstadoOrbe };

const ETIQUETA: Record<EstadoOrbe, string> = {
  reposo: 'Abrir asistente de AnyColor',
  escuchando: 'Asistente escuchando',
  hablando: 'Asistente hablando',
};

export function Orbe({ abierto, onClick, className, estado = 'reposo' }: {
  abierto: boolean; onClick: () => void; className?: string; estado?: EstadoOrbe;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={abierto ? 'Cerrar asistente' : ETIQUETA[estado]}
      aria-expanded={abierto}
      title="Asistente de AnyColor"
      className={cn(
        'group relative block size-16 overflow-hidden rounded-full transition-transform duration-200 ease-[var(--ease-out)] hover:scale-105 active:scale-95',
        'bg-[radial-gradient(circle_at_50%_45%,#3a0d18_0%,#14070d_70%)]',
        'shadow-[0_0_0_1.5px_rgb(255_138_153/0.75),0_0_22px_rgb(226_51_74/0.55),0_10px_26px_rgb(20_0_6/0.5)]',
        'focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-white',
        className,
      )}
    >
      <EsferaVoz estado={estado} puntos={420} sinHalo className="absolute inset-0 size-full" />
      {/* Brillo de cristal arriba, para que se sienta en 3D */}
      <span aria-hidden className="pointer-events-none absolute inset-x-3 top-1 h-5 rounded-full bg-[linear-gradient(180deg,rgb(255_255_255/0.35),transparent)]" />
    </button>
  );
}
