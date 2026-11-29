import type { LucideIcon } from 'lucide-react';

interface Props { icono: LucideIcon; titulo: string; texto?: string; accion?: React.ReactNode }

export function EmptyState({ icono: Icono, titulo, texto, accion }: Props) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-marino-50 text-marino-700">
        <Icono className="size-5" aria-hidden />
      </span>
      <p className="mt-3 text-sm font-semibold text-texto">{titulo}</p>
      {texto && <p className="mt-1 max-w-sm text-sm text-suave">{texto}</p>}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  );
}
