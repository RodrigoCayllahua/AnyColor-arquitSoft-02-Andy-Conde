'use client';
// =============================================================
// Botón flotante de Dyro: el orbe de cristal líquido rubí con su aro de humo.
// =============================================================
import { cn } from '@/lib/cn';
import { OrbeGL, type EstadoDyro } from './orbe-gl';

export type EstadoOrbe = EstadoDyro;

export function Orbe({ abierto, onClick, className, estado = 'reposo' }: {
  abierto: boolean; onClick: () => void; className?: string; estado?: EstadoOrbe;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={abierto ? 'Cerrar a Dyro' : 'Hablar con Dyro, tu asistente'}
      aria-expanded={abierto}
      title="Dyro, tu asistente"
      className={cn(
        'relative block size-[4.5rem] rounded-full transition-transform duration-200 ease-[var(--ease-out)] hover:scale-105 active:scale-95',
        'focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#ff2a4d]',
        className,
      )}
    >
      <span className="pointer-events-none absolute -inset-3"><OrbeGL estado={estado} className="size-full" /></span>
    </button>
  );
}
