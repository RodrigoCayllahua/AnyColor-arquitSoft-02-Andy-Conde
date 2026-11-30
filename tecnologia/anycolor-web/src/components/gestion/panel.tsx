'use client';
// Piezas del dashboard: línea de tiempo del día, ocupación por estilista y alertas de stock.
import { AlertTriangle, ArrowRight, CalendarOff, Check, PackageCheck, Users } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { hora, type CitaVista, type ItemInventario } from '@/lib/api';
import { cn } from '@/lib/cn';

const COLOR_ESTADO: Record<string, string> = {
  pendiente: 'bg-[#d99a1b]',
  confirmada: 'bg-marino-600',
  en_atencion: 'bg-carmesi-600',
  finalizada: 'bg-[#2e9b62]',
  cancelada: 'bg-borde',
};

const ORDEN_ESTADOS = ['en_atencion', 'confirmada', 'pendiente', 'finalizada', 'cancelada'] as const;

/** Barra segmentada con la proporción de citas por estado. */
export function ResumenEstados({ citas }: { citas: CitaVista[] }) {
  if (citas.length === 0) return null;
  const cuenta = (e: string) => citas.filter((c) => c.estado === e).length;
  return (
    <div className="px-5 pb-4">
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={ORDEN_ESTADOS.map((e) => `${cuenta(e)} ${e.replace('_', ' ')}`).join(', ')}>
        {ORDEN_ESTADOS.filter(cuenta).map((e) => <span key={e} className={cn('h-full', COLOR_ESTADO[e])} style={{ flexGrow: cuenta(e) }} />)}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave">
        {ORDEN_ESTADOS.filter(cuenta).map((e) => (
          <li key={e} className="flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', COLOR_ESTADO[e])} aria-hidden />
            <span className="capitalize">{e === 'en_atencion' ? 'en atención' : e}</span>
            <span className="font-semibold tabular-nums text-texto">{cuenta(e)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Citas del día en orden, con la siguiente resaltada. */
export function LineaDelDia({ citas }: { citas: CitaVista[] | null }) {
  if (citas === null) return <div className="space-y-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>;
  if (citas.length === 0) {
    return <EmptyState icono={CalendarOff} titulo="Sin citas para hoy" texto="Cuando alguien reserve, aparecerá aquí en orden." />;
  }
  const ordenadas = [...citas].sort((a, b) => a.inicio.localeCompare(b.inicio));
  const siguiente = ordenadas.find((c) => c.estado === 'confirmada' || c.estado === 'pendiente')?.id;
  return (
    <ol className="max-h-[26rem] overflow-y-auto px-5 pb-5">
      {ordenadas.map((c, i) => {
        const hecha = c.estado === 'finalizada' || c.estado === 'cancelada';
        return (
          <li key={c.id} className="relative flex gap-4 pb-5 last:pb-0">
            {i < ordenadas.length - 1 && <span className="absolute left-[4.5rem] top-5 h-full w-px bg-borde" aria-hidden />}
            <time className={cn('w-12 shrink-0 pt-0.5 text-right text-sm font-semibold tabular-nums', hecha && 'text-suave')}>{hora(c.inicio)}</time>
            <span
              className={cn('relative z-10 mt-1 flex size-4 shrink-0 items-center justify-center rounded-full ring-4 ring-[#14141a]', COLOR_ESTADO[c.estado] ?? 'bg-borde')}
              aria-hidden
            >
              {c.estado === 'finalizada' && <Check className="size-2.5 text-white" strokeWidth={3} />}
            </span>
            <div className={cn('min-w-0 flex-1 rounded-lg px-3 py-2 -mt-1 -mb-1', c.id === siguiente && 'bg-marino-50')}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className={cn('truncate font-medium', c.estado === 'cancelada' && 'text-suave line-through')}>{c.cliente}</p>
                {c.id === siguiente && <span className="rounded-full bg-carmesi-600 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-white">Siguiente</span>}
                <Badge tipo={c.estado} className="ml-auto" />
              </div>
              <p className="mt-0.5 text-sm text-suave">{c.servicio} · {c.estilista}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Anillo({ porcentaje, alto }: { porcentaje: number; alto: boolean }) {
  const r = 20;
  const largo = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 48 48" className="size-14 -rotate-90" aria-hidden>
      <circle cx="24" cy="24" r={r} fill="none" strokeWidth="5" className="stroke-marino-100" />
      <circle
        cx="24" cy="24" r={r} fill="none" strokeWidth="5" strokeLinecap="round"
        className={cn('transition-[stroke-dashoffset] duration-500 ease-[var(--ease-out)]', alto ? 'stroke-carmesi-600' : 'stroke-marino-700')}
        strokeDasharray={largo} strokeDashoffset={largo * (1 - Math.min(1, porcentaje / 100))}
      />
    </svg>
  );
}

/** Minutos de atención del día por estilista frente a la jornada del salón (10 h; 7 h en domingo). */
export function Ocupacion({ citas, nombres, jornadaMin }: { citas: CitaVista[] | null; nombres: string[]; jornadaMin: number }) {
  if (citas === null) return <div className="grid grid-cols-2 gap-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>;
  const minutos = new Map<string, { min: number; citas: number }>(nombres.map((n) => [n, { min: 0, citas: 0 }]));
  for (const c of citas.filter((x) => x.estado !== 'cancelada')) {
    const previo = minutos.get(c.estilista) ?? { min: 0, citas: 0 };
    minutos.set(c.estilista, { min: previo.min + (Date.parse(c.fin) - Date.parse(c.inicio)) / 60_000, citas: previo.citas + 1 });
  }
  const filas = [...minutos.entries()].sort((a, b) => b[1].min - a[1].min);
  if (filas.length === 0) return <EmptyState icono={Users} titulo="Aún no hay estilistas con citas" />;
  return (
    <ul className="grid grid-cols-1 gap-x-4 gap-y-3 p-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
      {filas.map(([nombre, d]) => {
        const pct = Math.round((d.min / jornadaMin) * 100);
        return (
          <li key={nombre} className="flex items-center gap-3">
            <div className="relative shrink-0">
              <Anillo porcentaje={pct} alto={pct >= 85} />
              <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular-nums">{pct}%</span>
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{nombre}</p>
              <p className="text-xs text-suave">{d.citas} {d.citas === 1 ? 'cita' : 'citas'} · {(d.min / 60).toLocaleString('es-PE', { maximumFractionDigits: 1 })} h</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Productos por debajo del mínimo en la sede elegida. */
export function AlertasStock({ items, error }: { items: ItemInventario[] | null; error: boolean }) {
  if (items === null) return <div className="space-y-2 p-5"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>;
  if (error) return <EmptyState icono={AlertTriangle} titulo="No se pudo revisar el inventario" texto="Elige una sede en el encabezado para ver su stock." />;
  const bajos = items.filter((i) => i.bajo).sort((a, b) => a.stock - b.stock);
  if (bajos.length === 0) return <EmptyState icono={PackageCheck} titulo="Todo en orden" texto="Ningún producto está por debajo de su mínimo." />;
  return (
    <>
      <ul className="divide-y divide-borde">
        {bajos.slice(0, 5).map((p) => (
          <li key={p.productoId} className="flex items-center gap-3 px-5 py-3 text-sm">
            <span className="min-w-0 flex-1 truncate font-medium">{p.nombre}</span>
            <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums', p.stock === 0 ? 'bg-error-50 text-error-700' : 'bg-aviso-50 text-aviso-700')}>
              {p.stock === 0 ? 'Agotado' : `${p.stock} de ${p.stockMinimo}`}
            </span>
          </li>
        ))}
      </ul>
      <Link href="/gestion/inventario" className="presiona flex items-center justify-center gap-1.5 border-t border-borde py-3 text-sm font-semibold text-marino-700 hover:bg-fondo">
        Ver inventario{bajos.length > 5 && ` (${bajos.length} en total)`}<ArrowRight className="size-4" aria-hidden />
      </Link>
    </>
  );
}
