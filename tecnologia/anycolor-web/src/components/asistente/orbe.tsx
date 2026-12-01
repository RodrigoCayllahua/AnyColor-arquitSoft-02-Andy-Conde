'use client';
// =============================================================
// Botón flotante del asistente: un orbe tipo "Jarvis" con el logo de AnyColor al centro.
// - Aro de luz con los colores de la marca (rosa del corazón y azul marino) que gira.
// - Aro de marcas finas, como un panel de control, que gira al revés.
// - Halo que respira; ondas cuando el asistente habla; aro más rápido cuando escucha.
// - Con "reducir movimiento" queda quieto. El tamaño es grande para que sea fácil de tocar.
// =============================================================
import { cn } from '@/lib/cn';

export type EstadoOrbe = 'reposo' | 'escuchando' | 'hablando';

const ESTILOS = `
@keyframes orbe-respira { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.045); } }
@keyframes orbe-gira { to { transform: rotate(360deg); } }
@keyframes orbe-halo { 0%, 100% { opacity: .5; transform: scale(1); } 50% { opacity: .95; transform: scale(1.14); } }
@keyframes orbe-onda { 0% { opacity: .55; transform: scale(1); } 100% { opacity: 0; transform: scale(1.7); } }
.orbe-respira { animation: orbe-respira 4.2s ease-in-out infinite; }
.orbe-gira { animation: orbe-gira 6s linear infinite; }
.orbe-gira-lento { animation: orbe-gira 14s linear infinite reverse; }
.orbe-halo { animation: orbe-halo 4.2s ease-in-out infinite; }
.orbe-onda { animation: orbe-onda 1.8s ease-out infinite; }
[data-estado="escuchando"] .orbe-gira { animation-duration: 2.2s; }
[data-estado="escuchando"] .orbe-halo { animation-duration: 1.6s; }
@media (prefers-reduced-motion: reduce) {
  .orbe-respira, .orbe-gira, .orbe-gira-lento, .orbe-halo, .orbe-onda { animation: none; }
  .orbe-onda { display: none; }
}
`;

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
      <style href="anycolor-orbe" precedence="default">{ESTILOS}</style>
      <button
        type="button"
        onClick={onClick}
        data-estado={estado}
        aria-label={abierto ? 'Cerrar asistente' : ETIQUETA[estado]}
        aria-expanded={abierto}
        title="Asistente de AnyColor"
        className={cn(
          'group relative block size-16 rounded-full transition-transform duration-200 ease-[var(--ease-out)] hover:scale-105 active:scale-95',
          'focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-white',
          className,
        )}
      >
        {/* Halo de luz: mezcla del rosa de la marca y el azul del sitio */}
        <span aria-hidden className="orbe-halo absolute -inset-3 rounded-full bg-[radial-gradient(circle,rgb(255_90_110/0.55),rgb(226_51_74/0.3)_45%,transparent_70%)] blur-md" />

        {/* Ondas cuando el asistente habla */}
        {estado === 'hablando' && (
          <>
            <span aria-hidden className="orbe-onda absolute inset-0 rounded-full border-2 border-[#ff8fa0]" />
            <span aria-hidden className="orbe-onda absolute inset-0 rounded-full border-2 border-[#8fb4ff] [animation-delay:.9s]" />
          </>
        )}

        <span aria-hidden className="orbe-respira absolute inset-0 rounded-full">
          {/* Esfera de fondo azul marino */}
          <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_34%_28%,#ff7a8c_0%,#e2334a_45%,#7a0f22_100%)] shadow-[0_12px_30px_rgb(226_51_74/0.55),0_0_40px_rgb(255_90_110/0.45),inset_0_-6px_14px_rgb(60_0_12/0.45)]" />
          {/* Aro de luz que gira: rosa → blanco → azul */}
          <span className="orbe-gira absolute -inset-[3px] rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,#ffffff_70deg,#ffd1d8_110deg,transparent_160deg,transparent_200deg,#ff8a99_270deg,#ffffff_310deg,transparent_350deg)] [mask:radial-gradient(farthest-side,transparent_calc(100%-3px),#000_calc(100%-3px))]" />
          {/* Marcas finas tipo panel de control */}
          <span className="orbe-gira-lento absolute inset-[4px] rounded-full bg-[repeating-conic-gradient(rgb(234_240_250/0.75)_0deg_2deg,transparent_2deg_15deg)] opacity-60 [mask:radial-gradient(farthest-side,transparent_calc(100%-3px),#000_calc(100%-3px))]" />
          {/* Disco de vidrio blanco con el logo (solo el símbolo: corazón y mechón) */}
          <span className="absolute inset-[9px] overflow-hidden rounded-full bg-white shadow-[inset_0_2px_6px_rgb(15_27_51/0.18),0_0_0_1px_rgb(255_255_255/0.9)]">
            <span className="absolute inset-0 bg-[url('/logo-marca.png')] bg-[length:80%] bg-center bg-no-repeat" />
            {/* Brillo de vidrio */}
            <span className="absolute -left-1 -top-1 size-1/2 rounded-full bg-[radial-gradient(circle,rgb(255_255_255/0.85),transparent_70%)]" />
          </span>
        </span>

        {/* Punto vivo: indica que el asistente está disponible */}
        <span aria-hidden className="absolute right-0.5 top-0.5 flex size-3.5 items-center justify-center rounded-full bg-[#071634]">
          <span className="size-2 rounded-full bg-[#3ddc97] shadow-[0_0_8px_#3ddc97]" />
        </span>
      </button>
    </>
  );
}
