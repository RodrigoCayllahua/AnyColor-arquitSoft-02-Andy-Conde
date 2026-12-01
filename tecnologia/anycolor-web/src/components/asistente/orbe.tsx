'use client';
// =============================================================
// Botón flotante del asistente: un pequeño orbe 3D de partículas (la misma esfera del panel)
// sobre un fondo oscuro con un borde fino que brilla en el rojo de la marca.
// Se agita al hablar; con "reducir movimiento" queda quieto.
// =============================================================
import { cn } from '@/lib/cn';
import { EsferaVoz, type EstadoOrbe } from './esfera-voz';

const ESTILOS = `
@keyframes aurora-gira { to { transform: rotate(360deg); } }
@keyframes aurora-respira { 0%, 100% { opacity: .65; transform: scale(1); } 50% { opacity: 1; transform: scale(1.12); } }
.aurora-gira { animation: aurora-gira 6s linear infinite; }
.aurora-respira { animation: aurora-respira 3.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .aurora-gira, .aurora-respira { animation: none; } }
`;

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
    <>
      <style href="anycolor-aurora" precedence="default">{ESTILOS}</style>
      <span className={cn('relative block size-16', className)}>
        {/* Aurora: luz rubí, magenta y coral que gira y respira detrás del orbe */}
        <span aria-hidden className="aurora-respira pointer-events-none absolute -inset-3 rounded-full blur-lg">
          <span className="aurora-gira absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#9b111e,#e0115f,#ff6f91,#ff3b3b,#7a0a2a,#e0115f,#9b111e)]" />
        </span>
        <button
          type="button"
          onClick={onClick}
          aria-label={abierto ? 'Cerrar asistente' : ETIQUETA[estado]}
          aria-expanded={abierto}
          title="Asistente de AnyColor"
          className={cn(
            'group relative block size-16 overflow-hidden rounded-full transition-transform duration-200 ease-[var(--ease-out)] hover:scale-105 active:scale-95',
            'bg-[radial-gradient(circle_at_40%_35%,#5a0a1c_0%,#2a0510_55%,#12030a_100%)]',
            'shadow-[0_0_0_1.5px_rgb(255_111_145/0.8),inset_0_-8px_16px_rgb(0_0_0/0.5),0_10px_26px_rgb(60_0_15/0.55)]',
            'focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-white',
          )}
        >
          <EsferaVoz estado={estado} puntos={520} sinHalo className="absolute inset-0 size-full" />
          {/* Reflejo de cristal: da el volumen 3D */}
          <span aria-hidden className="pointer-events-none absolute inset-x-3 top-1 h-5 rounded-full bg-[linear-gradient(180deg,rgb(255_255_255/0.4),transparent)]" />
        </button>
      </span>
    </>
  );
}
