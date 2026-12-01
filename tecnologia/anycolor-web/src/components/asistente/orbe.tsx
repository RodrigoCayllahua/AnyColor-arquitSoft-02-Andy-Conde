'use client';
// Botón flotante del asistente: un orbe con anillos de luz azules que respira despacio.
// Con "reducir movimiento" queda quieto.
import { cn } from '@/lib/cn';

const ESTILOS = `
@keyframes orbe-respira { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.05); } }
@keyframes orbe-gira { to { transform: rotate(360deg); } }
@keyframes orbe-halo { 0%, 100% { opacity: .55; transform: scale(1); } 50% { opacity: .9; transform: scale(1.12); } }
.orbe-respira { animation: orbe-respira 4.2s ease-in-out infinite; }
.orbe-gira { animation: orbe-gira 7s linear infinite; }
.orbe-gira-lento { animation: orbe-gira 11s linear infinite reverse; }
.orbe-halo { animation: orbe-halo 4.2s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .orbe-respira, .orbe-gira, .orbe-gira-lento, .orbe-halo { animation: none; }
}
`;

export function Orbe({ abierto, onClick, className }: { abierto: boolean; onClick: () => void; className?: string }) {
  return (
    <>
      <style href="anycolor-orbe" precedence="default">{ESTILOS}</style>
      <button
        type="button"
        onClick={onClick}
        aria-label={abierto ? 'Cerrar asistente' : 'Abrir asistente de reservas'}
        aria-expanded={abierto}
        title="Asistente de reservas"
        className={cn('group relative block size-14 rounded-full transition-transform duration-150 ease-[var(--ease-out)] active:scale-95', className)}
      >
        <span aria-hidden className="orbe-halo absolute -inset-2 rounded-full bg-[radial-gradient(circle,rgb(122_167_255/0.55),transparent_68%)] blur-md" />
        <span aria-hidden className="orbe-respira absolute inset-0 rounded-full">
          <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_34%_28%,#e6efff_0%,#7aa7ff_30%,#2a5cb3_62%,#0f2a5c_100%)] shadow-[0_10px_28px_rgb(22_58_120/0.45),inset_0_-6px_12px_rgb(6_16_31/0.35)]" />
          <span className="orbe-gira absolute -inset-[3px] rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,#bcd3ff_60deg,transparent_140deg,transparent_220deg,#7aa7ff_280deg,transparent_340deg)] [mask:radial-gradient(farthest-side,transparent_calc(100%-2px),#000_calc(100%-2px))]" />
          <span className="orbe-gira-lento absolute inset-[5px] rounded-full bg-[conic-gradient(from_90deg,transparent_0deg,rgb(255_255_255/0.85)_40deg,transparent_120deg)] opacity-70 [mask:radial-gradient(farthest-side,transparent_calc(100%-1.5px),#000_calc(100%-1.5px))]" />
          <span className="absolute left-[30%] top-[22%] size-3 rounded-full bg-white/80 blur-[3px]" />
        </span>
      </button>
    </>
  );
}
