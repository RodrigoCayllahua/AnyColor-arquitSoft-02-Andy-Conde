'use client';
// Una cita de la agenda: horario, clienta, servicios (con los extras), estado de pago y acciones según el rol.
import { Banknote, Plus, X } from 'lucide-react';
import { memo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { soles } from '@/lib/api';
import { horaCorta, type CitaDetalle, type ServicioDeCita } from '@/lib/api-reservas';
import { cn } from '@/lib/cn';

export type AccionEstado = 'iniciar' | 'finalizar' | 'cancelar';

interface Props {
  c: CitaDetalle;
  vista: 'lista' | 'tarjetas';
  nueva: boolean;
  ocupada: boolean;
  puedeCobrar: boolean;
  onEstado: (c: CitaDetalle, a: AccionEstado) => void;
  onAgregar: (c: CitaDetalle) => void;
  onQuitar: (c: CitaDetalle, s: ServicioDeCita) => void;
  onCobrar: (c: CitaDetalle) => void;
}

/** Chips de estado: pagado por adelantado, por cobrar, en atención, finalizada o cobrada. */
export function ChipsEstado({ c }: { c: CitaDetalle }) {
  const e = c.estadoAgenda ?? (c.estado === 'cancelada' ? 'cancelada' : c.estado === 'en_atencion' ? 'en_atencion' : c.estado === 'finalizada' ? 'finalizada' : 'pendiente');
  const adelanto = c.adelanto ?? 0;
  const porCobrar = c.porCobrar ?? 0;
  const chips: { tipo: string; texto: string }[] = [];
  if (e === 'cancelada') chips.push({ tipo: 'cancelada', texto: 'Cancelada' });
  else if (e === 'cobrada') chips.push({ tipo: 'finalizada', texto: 'Cobrada' });
  else {
    if (e === 'en_atencion') chips.push({ tipo: 'en_atencion', texto: 'En atención' });
    if (e === 'finalizada') chips.push({ tipo: 'finalizada', texto: 'Finalizada' });
    if (adelanto > 0) chips.push({ tipo: 'pagado', texto: `Pagado por adelantado ${soles(adelanto)}` });
    if (porCobrar > 0) {
      chips.push({ tipo: 'pendiente', texto: adelanto > 0 ? `Espera servicios por pagar ${soles(porCobrar)}` : `Por cobrar ${soles(porCobrar)}` });
    }
    if (e === 'pendiente' && !porCobrar && !adelanto) chips.push({ tipo: c.estado, texto: c.estado === 'pendiente' ? 'Pendiente' : 'Confirmada' });
  }
  return (
    <span className="flex flex-wrap gap-1">
      {chips.map((x) => <Badge key={x.texto} tipo={x.tipo}>{x.texto}</Badge>)}
    </span>
  );
}

function firma(c: CitaDetalle) {
  return `${c.estado}|${c.estadoAgenda}|${c.fin}|${c.adelanto}|${c.porCobrar}|${(c.servicios ?? []).map((s) => s.id + s.estadoPago).join(',')}`;
}

export const CitaAgenda = memo(function CitaAgenda({ c, vista, nueva, ocupada, puedeCobrar, onEstado, onAgregar, onQuitar, onCobrar }: Props) {
  const abierta = !['cancelada', 'finalizada'].includes(c.estado);
  const servicios = c.servicios?.length ? c.servicios : [{ id: c.id, servicioId: '', nombre: c.servicio, precio: c.precio, origen: 'reserva' as const, estadoPago: 'por_cobrar' as const }];
  const porCobrar = c.porCobrar ?? 0;
  const cobrable = puedeCobrar && c.estado !== 'cancelada' && c.estadoAgenda !== 'cobrada' && porCobrar > 0;

  const acciones = (
    <div className={cn('flex flex-wrap gap-1.5', vista === 'lista' ? 'sm:justify-end' : '')}>
      {c.estado === 'confirmada' && <Button tamano="sm" variante="marino" disabled={ocupada} onClick={() => onEstado(c, 'iniciar')}>Iniciar</Button>}
      {c.estado === 'en_atencion' && <Button tamano="sm" variante="marino" disabled={ocupada} onClick={() => onEstado(c, 'finalizar')}>Finalizar</Button>}
      {abierta && (
        <Button tamano="sm" variante="secundario" disabled={ocupada} onClick={() => onAgregar(c)}>
          <Plus className="size-3.5" aria-hidden />Agregar servicio
        </Button>
      )}
      {cobrable && (
        <Button tamano="sm" variante="primario" disabled={ocupada} onClick={() => onCobrar(c)}>
          <Banknote className="size-3.5" aria-hidden />Cobrar {soles(porCobrar)}
        </Button>
      )}
      {['pendiente', 'confirmada'].includes(c.estado) && (
        <Button tamano="sm" variante="peligro" disabled={ocupada} onClick={() => onEstado(c, 'cancelar')}>Cancelar</Button>
      )}
    </div>
  );

  return (
    <article
      aria-label={`${horaCorta(c.inicio)}, ${c.cliente}`}
      className={cn(
        'vidrio rounded-2xl p-3.5 transition-[box-shadow,background-color] duration-700 sm:p-4',
        nueva && 'bg-white ring-2 ring-[#7AA7FF] shadow-[0_10px_30px_rgb(30_76_154/0.18)]',
        c.estado === 'cancelada' && 'opacity-60',
        vista === 'lista' ? 'grid gap-3 sm:grid-cols-[6.5rem_minmax(0,1fr)] lg:grid-cols-[6.5rem_minmax(0,1fr)_auto] lg:items-center' : 'flex h-full flex-col gap-3',
      )}
    >
      <div className={cn('leading-tight', vista === 'tarjetas' && 'flex items-baseline justify-between gap-2')}>
        <p className="text-lg font-semibold tabular-nums">{horaCorta(c.inicio)}</p>
        <p className="text-xs text-suave tabular-nums">hasta {horaCorta(c.fin)}</p>
      </div>
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p className="font-semibold">{c.cliente}</p>
          <p className="text-sm text-suave">con {c.estilista}</p>
        </div>
        <ul className="flex flex-wrap gap-1.5" aria-label="Servicios">
          {servicios.map((s) => {
            const quitable = abierta && s.origen === 'agregado' && s.estadoPago === 'por_cobrar';
            return (
              <li
                key={s.id}
                className={cn(
                  'flex items-center gap-1.5 rounded-full border py-1 pl-2.5 text-xs',
                  quitable ? 'pr-1' : 'pr-2.5',
                  s.origen === 'agregado' ? 'border-aviso-700/25 bg-aviso-50' : 'border-borde bg-white/70',
                )}
              >
                <span className="font-medium">{s.nombre}</span>
                <span className="tabular-nums text-suave">{soles(s.precio)}</span>
                {s.origen === 'agregado' && <span className="font-semibold text-aviso-700">extra</span>}
                {s.estadoPago === 'adelantado' && <span className="font-semibold text-ok-700">pagado</span>}
                {s.estadoPago === 'cobrado' && <span className="font-semibold text-ok-700">cobrado</span>}
                {quitable && (
                  <button
                    type="button"
                    onClick={() => onQuitar(c, s)}
                    aria-label={`Quitar ${s.nombre}`}
                    className="presiona flex size-5 items-center justify-center rounded-full text-suave hover:bg-error-50 hover:text-error-700"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <ChipsEstado c={c} />
      </div>
      <div className={cn(vista === 'tarjetas' && 'mt-auto', vista === 'lista' && 'sm:col-span-2 lg:col-span-1')}>{acciones}</div>
    </article>
  );
}, (a, b) => firma(a.c) === firma(b.c) && a.vista === b.vista && a.nueva === b.nueva && a.ocupada === b.ocupada && a.puedeCobrar === b.puedeCobrar);
