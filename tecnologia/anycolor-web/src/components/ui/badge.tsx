import { cn } from '@/lib/cn';

const estilos: Record<string, string> = {
  pendiente: 'bg-aviso-50 text-aviso-700',
  confirmada: 'bg-marino-50 text-marino-700',
  en_atencion: 'bg-violeta-50 text-violeta-700',
  finalizada: 'bg-ok-50 text-ok-700',
  cancelada: 'bg-error-50 text-error-700',
  pagado: 'bg-ok-50 text-ok-700',
  rechazado: 'bg-error-50 text-error-700',
  neutro: 'bg-fondo text-suave',
};

const etiquetas: Record<string, string> = {
  pendiente: 'Pendiente',
  confirmada: 'Confirmada',
  en_atencion: 'En atención',
  finalizada: 'Finalizada',
  cancelada: 'Cancelada',
  pagado: 'Pagado',
  rechazado: 'Pago rechazado',
};

export const nombreEstado = (estado: string) => etiquetas[estado] ?? estado;

export function Badge({ tipo, children, className }: { tipo: string; children?: React.ReactNode; className?: string }) {
  return (
    <span className={cn(
      'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold',
      estilos[tipo] ?? estilos.neutro, className,
    )}>
      {children ?? nombreEstado(tipo)}
    </span>
  );
}
