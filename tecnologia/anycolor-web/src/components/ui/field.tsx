import { useId } from 'react';
import { cn } from '@/lib/cn';

const base =
  'h-10 w-full rounded-lg border bg-superficie px-3 text-sm text-texto placeholder:text-suave/70 ' +
  'transition-colors disabled:bg-fondo';

interface Comun { etiqueta: string; error?: string; ayuda?: string }

function Envoltorio({ id, etiqueta, error, ayuda, children }: Comun & { id: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-texto">{etiqueta}</label>
      {children}
      {error
        ? <p id={`${id}-msg`} role="alert" className="mt-1 text-xs font-medium text-error-700">{error}</p>
        : ayuda && <p id={`${id}-msg`} className="mt-1 text-xs text-suave">{ayuda}</p>}
    </div>
  );
}

export function Input({ etiqueta, error, ayuda, className, ...resto }: Comun & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Envoltorio id={id} etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <input
        id={id}
        aria-invalid={!!error}
        aria-describedby={error || ayuda ? `${id}-msg` : undefined}
        className={cn(base, error ? 'border-error-700' : 'border-borde', className)}
        {...resto}
      />
    </Envoltorio>
  );
}

export function Select({ etiqueta, error, ayuda, className, children, ...resto }: Comun & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Envoltorio id={id} etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <select
        id={id}
        aria-invalid={!!error}
        aria-describedby={error || ayuda ? `${id}-msg` : undefined}
        className={cn(base, error ? 'border-error-700' : 'border-borde', className)}
        {...resto}
      >
        {children}
      </select>
    </Envoltorio>
  );
}

export function Textarea({ etiqueta, error, ayuda, className, ...resto }: Comun & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Envoltorio id={id} etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <textarea
        id={id}
        aria-invalid={!!error}
        aria-describedby={error || ayuda ? `${id}-msg` : undefined}
        className={cn(base, 'h-auto min-h-24 resize-y py-2', error ? 'border-error-700' : 'border-borde', className)}
        {...resto}
      />
    </Envoltorio>
  );
}
