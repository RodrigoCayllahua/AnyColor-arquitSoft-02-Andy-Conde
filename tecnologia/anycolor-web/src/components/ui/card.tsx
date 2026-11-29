import { cn } from '@/lib/cn';

export function Card({ className, ...resto }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-tarjeta border border-borde bg-white shadow-tarjeta', className)} {...resto} />;
}

export function CardHeader({ titulo, accion, className }: { titulo: string; accion?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-3 border-b border-borde px-5 py-3.5', className)}>
      <h2 className="text-sm font-semibold text-texto">{titulo}</h2>
      {accion}
    </div>
  );
}
