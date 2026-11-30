import { precioFinal, soles, type Servicio } from '@/lib/api';
import { cn } from '@/lib/cn';

type Datos = Pick<Servicio, 'precio' | 'precioOferta'>;

export const enOferta = (s: Datos) => s.precioOferta != null && s.precioOferta < s.precio;
export const ahorro = (s: Datos) => Math.round((1 - precioFinal(s) / s.precio) * 100);

/** Precio con el anterior tachado cuando el servicio está en oferta. */
export function Precio({ servicio, className }: { servicio: Datos; className?: string }) {
  return (
    <span className={cn('whitespace-nowrap tabular-nums', className)}>
      {enOferta(servicio) && (
        <>
          <s className="mr-1.5 text-[0.8em] font-normal opacity-70"><span className="sr-only">Antes </span>{soles(servicio.precio)}</s>
          <span className="sr-only">Ahora </span>
        </>
      )}
      {soles(precioFinal(servicio))}
    </span>
  );
}
