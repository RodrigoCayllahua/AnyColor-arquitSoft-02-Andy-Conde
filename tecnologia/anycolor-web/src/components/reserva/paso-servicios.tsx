'use client';
// Paso 1: servicios en tarjetas de texto, selección múltiple (1 a 4) y filtro por categoría.
import { Check, Clock } from 'lucide-react';
import { memo, useMemo } from 'react';
import { precioFinal, type Servicio } from '@/lib/api';
import { duracionTexto, MAX_SERVICIOS, precioCorto } from '@/lib/api-reservas';
import { cn } from '@/lib/cn';
import { Paginado } from './paginado';

const TarjetaServicio = memo(function TarjetaServicio({ s, elegido, bloqueado, onCambiar }: {
  s: Servicio; elegido: boolean; bloqueado: boolean; onCambiar: (id: string) => void;
}) {
  const oferta = s.precioOferta != null && s.precioOferta < s.precio;
  return (
    <button
      type="button"
      aria-pressed={elegido}
      aria-disabled={bloqueado || undefined}
      onClick={() => onCambiar(s.id)}
      title={bloqueado ? `Puedes elegir hasta ${MAX_SERVICIOS} servicios por cita` : undefined}
      className={cn(
        'presiona group relative flex size-full flex-col justify-between rounded-2xl border px-3.5 py-3 text-left',
        elegido
          ? 'border-boton bg-boton text-white shadow-[0_10px_24px_rgb(22_58_120/0.28)]'
          : 'border-white bg-white/75 shadow-[0_1px_2px_rgb(15_27_51/0.06)] hover:border-[#7AA7FF] hover:bg-white',
        bloqueado && 'opacity-45',
      )}
    >
      <span className="line-clamp-2 pr-6 text-[0.88rem] font-semibold leading-tight">{s.nombre}</span>
      <span className="flex items-end justify-between gap-2 whitespace-nowrap text-xs">
        <span className={cn('flex items-center gap-1', elegido ? 'text-white/75' : 'text-suave')}>
          <Clock className="size-3.5" aria-hidden />{duracionTexto(s.duracionMin)}
        </span>
        <span className="text-right leading-tight">
          {oferta && <s className={cn('mr-1 text-[11px]', elegido ? 'text-white/55' : 'text-suave')}>{precioCorto(s.precio)}</s>}
          <span className={cn('text-[0.85rem] font-semibold tabular-nums', !elegido && (oferta ? 'text-rosa' : 'text-marino-700'))}>{precioCorto(precioFinal(s))}</span>
        </span>
      </span>
      <span
        aria-hidden
        className={cn(
          'absolute right-2.5 top-2.5 flex size-5 items-center justify-center rounded-full transition-[opacity,transform] duration-200 ease-[var(--ease-out)]',
          elegido ? 'scale-100 bg-white text-boton opacity-100' : 'scale-75 opacity-0',
        )}
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    </button>
  );
});

interface Props {
  servicios: Servicio[] | null;
  seleccion: string[];
  categoria: string;
  onCategoria: (c: string) => void;
  onCambiar: (id: string) => void;
}

export function PasoServicios({ servicios, seleccion, categoria, onCategoria, onCambiar }: Props) {
  const categorias = useMemo(() => [...new Set((servicios ?? []).map((s) => s.categoria))], [servicios]);
  const visibles = useMemo(
    () => (servicios ?? []).filter((s) => categoria === 'todas' || s.categoria === categoria),
    [servicios, categoria],
  );
  const lleno = seleccion.length >= MAX_SERVICIOS;
  const conElegidos = new Set((servicios ?? []).filter((s) => seleccion.includes(s.id)).map((s) => s.categoria));

  if (!servicios) {
    return (
      <div className="grid flex-1 grid-cols-2 content-start gap-2 sm:grid-cols-3 lg:grid-cols-4" aria-hidden>
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="esqueleto h-[4.5rem] rounded-2xl bg-white/70" />)}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div
        role="group"
        aria-label="Filtrar por categoría"
        className="sin-barra -mx-4 flex shrink-0 gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0"
        onPointerDownCapture={(e) => e.stopPropagation()}
      >
        {['todas', ...categorias].map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={categoria === c}
            onClick={() => onCategoria(c)}
            className={cn(
              'presiona relative flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium',
              categoria === c ? 'border-boton bg-boton text-white' : 'border-white bg-white/70 text-texto hover:border-[#7AA7FF]',
            )}
          >
            {c === 'todas' ? 'Todos' : c}
            {c !== 'todas' && conElegidos.has(c) && (
              <span className={cn('size-1.5 rounded-full', categoria === c ? 'bg-white' : 'bg-marino-700')} aria-label="(con servicio elegido)" />
            )}
          </button>
        ))}
      </div>
      <Paginado
        items={visibles}
        clave={(s) => s.id}
        alto={84}
        anchoMin={150}
        maxColumnas={4}
        etiqueta="Servicios"
        reinicio={categoria}
        render={(s) => (
          <TarjetaServicio s={s} elegido={seleccion.includes(s.id)} bloqueado={lleno && !seleccion.includes(s.id)} onCambiar={onCambiar} />
        )}
      />
    </div>
  );
}
