'use client';
// Agregar un servicio extra a una cita: buscador del catálogo, queda "por cobrar" y alarga la cita.
import { Check, Clock, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { precioFinal, soles, type Servicio } from '@/lib/api';
import { duracionTexto, horaCorta, normalizar, reservas, type CitaDetalle } from '@/lib/api-reservas';
import { cn } from '@/lib/cn';

interface Props {
  cita: CitaDetalle | null;
  servicios: Servicio[];
  puedeCobrar: boolean;
  onCerrar: () => void;
  /** Se agregó: `cobrar` indica si se pidió ir a caja de inmediato. */
  onListo: (cita: CitaDetalle, nombre: string, cobrar: boolean) => void;
}

export function DialogoAgregarServicio({ cita, servicios, puedeCobrar, onCerrar, onListo }: Props) {
  const [q, setQ] = useState('');
  const [elegido, setElegido] = useState<string | null>(null);
  const [guardando, setGuardando] = useState<'agregar' | 'cobrar' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (cita) { setQ(''); setElegido(null); setError(''); }
  }, [cita]);

  const lista = useMemo(() => {
    const t = normalizar(q.trim());
    return servicios.filter((s) => !t || normalizar(`${s.nombre} ${s.categoria}`).includes(t));
  }, [q, servicios]);

  async function agregar(cobrar: boolean) {
    if (!cita || !elegido) return;
    setGuardando(cobrar ? 'cobrar' : 'agregar');
    setError('');
    try {
      await reservas.agregarServicio(cita.id, elegido);
      onListo(cita, servicios.find((s) => s.id === elegido)?.nombre ?? 'Servicio', cobrar);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(null);
    }
  }

  return (
    <Dialog abierto={!!cita} onCerrar={onCerrar} titulo="Agregar servicio">
      {cita && (
        <div className="flex flex-col">
          <p className="text-sm text-suave">
            {cita.cliente} · {horaCorta(cita.inicio)} con {cita.estilista}. El servicio queda por cobrar y la cita se alarga lo que dure.
          </p>
          <label className="relative mt-4 block">
            <span className="sr-only">Buscar servicio</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-suave" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por nombre o categoría"
              autoFocus
              className="h-11 w-full rounded-xl border border-borde bg-campo pl-10 pr-3 text-sm focus:border-marino-600"
            />
          </label>
          <ul role="listbox" aria-label="Servicios" className="mt-3 max-h-[min(18rem,45dvh)] space-y-1 overflow-y-auto">
            {lista.map((s) => {
              const activo = elegido === s.id;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={activo}
                    onClick={() => setElegido(s.id)}
                    className={cn(
                      'presiona flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left',
                      activo ? 'border-boton bg-boton text-white' : 'border-transparent hover:bg-hover',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{s.nombre}</span>
                      <span className={cn('flex items-center gap-1 text-xs', activo ? 'text-white/75' : 'text-suave')}>
                        <Clock className="size-3" aria-hidden />{duracionTexto(s.duracionMin)} · {s.categoria}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{soles(precioFinal(s))}</span>
                    {activo && <Check className="size-4 shrink-0" aria-hidden />}
                  </button>
                </li>
              );
            })}
            {!lista.length && <li className="px-3 py-6 text-center text-sm text-suave">No hay servicios con ese nombre.</li>}
          </ul>
          {error && <p role="alert" className="mt-3 rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button variante="secundario" onClick={onCerrar}>Cancelar</Button>
            <Button variante="marino" disabled={!elegido} cargando={guardando === 'agregar'} onClick={() => agregar(false)}>Agregar</Button>
            {puedeCobrar && (
              <Button variante="primario" disabled={!elegido} cargando={guardando === 'cobrar'} onClick={() => agregar(true)}>Agregar y cobrar</Button>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
