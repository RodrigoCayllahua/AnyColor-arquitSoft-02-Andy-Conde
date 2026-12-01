'use client';
// Ficha de la clienta: datos, puntos con movimientos, últimas citas y compras.
import { Coins, KeyRound, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { fechaHora, soles } from '@/lib/api';
import { gestion, type FichaClienta, type MovimientoPuntos } from '@/lib/api-gestion';

const TIPO_PUNTOS: Record<MovimientoPuntos['tipo'], string> = { bono: 'Bono', acumulado: 'Acumulado', canje: 'Canje', anulacion: 'Anulación', ajuste: 'Ajuste' };

export function DialogoFicha({ clientaId, ficha: inicial, onCerrar, onEditar, onRestablecer, onEliminar }: {
  clientaId: string | null; ficha?: FichaClienta | null; onCerrar: () => void;
  onEditar?: (f: FichaClienta) => void; onRestablecer?: (f: FichaClienta) => void; onEliminar?: (f: FichaClienta) => void;
}) {
  const [ficha, setFicha] = useState<FichaClienta | null>(null);
  const [movimientos, setMovimientos] = useState<MovimientoPuntos[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!clientaId) { setFicha(null); setMovimientos(null); setError(''); return; }
    let vivo = true;
    setFicha(inicial ?? null); setMovimientos(null); setError('');
    if (!inicial) gestion.fichaClienta(clientaId).then((f) => { if (vivo) setFicha(f); }).catch((e) => { if (vivo) setError(e.message); });
    gestion.puntosClienta(clientaId).then((m) => { if (vivo) setMovimientos(m); }).catch(() => { if (vivo) setMovimientos([]); });
    return () => { vivo = false; };
  }, [clientaId, inicial]);

  return (
    <Dialog abierto={!!clientaId} onCerrar={onCerrar} titulo="Ficha de la clienta" ancho="w-[40rem]">
      {error ? <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p> : !ficha ? (
        <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
      ) : (
        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-serif text-2xl">{ficha.nombre}</p>
              <p className="truncate text-suave">{ficha.email}</p>
              <p className="text-suave">{ficha.dni ? `DNI ${ficha.dni}` : 'Sin DNI'} · {ficha.telefono ?? 'Sin celular'}</p>
            </div>
            <div className="rounded-xl bg-marino-50 px-4 py-2.5 text-right">
              <p className="inline-flex items-center gap-1 text-xs text-suave"><Coins className="size-3.5" aria-hidden />Puntos</p>
              <p className="font-serif text-2xl tabular-nums">{ficha.puntos.toLocaleString('es-PE')}</p>
              <p className="text-xs text-suave">equivale a {soles(ficha.puntosEnSoles)}</p>
            </div>
          </div>

          {(onEditar || onRestablecer || onEliminar) && (
            <div className="flex flex-wrap gap-2">
              {onEditar && <Button variante="secundario" tamano="sm" onClick={() => onEditar(ficha)}><Pencil className="size-4" aria-hidden />Editar</Button>}
              {onRestablecer && <Button variante="secundario" tamano="sm" onClick={() => onRestablecer(ficha)}><KeyRound className="size-4" aria-hidden />Restablecer clave</Button>}
              {onEliminar && <Button variante="peligro" tamano="sm" onClick={() => onEliminar(ficha)}><Trash2 className="size-4" aria-hidden />Eliminar</Button>}
            </div>
          )}

          <section aria-labelledby="f-puntos">
            <h3 id="f-puntos" className="mb-2 text-xs font-semibold uppercase tracking-wider text-suave">Movimientos de puntos</h3>
            {movimientos === null ? <Skeleton className="h-16" /> : movimientos.length === 0 ? <p className="text-suave">Aún no tiene movimientos.</p> : (
              <ul className="max-h-48 divide-y divide-borde overflow-y-auto rounded-xl border border-borde">
                {movimientos.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1"><p className="truncate">{TIPO_PUNTOS[m.tipo]}{m.detalle && <span className="text-suave"> · {m.detalle}</span>}</p><p className="text-xs text-suave">{fechaHora(m.fecha)}</p></div>
                    <span className={`font-semibold tabular-nums ${m.puntos >= 0 ? 'text-ok-700' : 'text-error-700'}`}>{m.puntos > 0 ? '+' : ''}{m.puntos}</span>
                    <span className="w-16 text-right text-xs tabular-nums text-suave">{m.saldoDespues} pts</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="grid gap-4 sm:grid-cols-2">
            <section aria-labelledby="f-citas">
              <h3 id="f-citas" className="mb-2 text-xs font-semibold uppercase tracking-wider text-suave">Últimas citas</h3>
              {ficha.ultimasCitas.length === 0 ? <p className="text-suave">Sin citas.</p> : (
                <ul className="space-y-1.5">
                  {ficha.ultimasCitas.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{fechaHora(c.inicio)}{c.servicio && ` · ${c.servicio}`}</span><Badge tipo={c.estado} /></li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-labelledby="f-compras">
              <h3 id="f-compras" className="mb-2 text-xs font-semibold uppercase tracking-wider text-suave">Últimas compras</h3>
              {ficha.ultimasCompras.length === 0 ? <p className="text-suave">Sin compras.</p> : (
                <ul className="space-y-1.5">
                  {ficha.ultimasCompras.map((v) => (
                    <li key={v.id} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{v.correlativo && <span className="font-mono">{v.correlativo} · </span>}{fechaHora(v.fecha)}</span><span className="font-semibold tabular-nums">{soles(v.total)}</span></li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </Dialog>
  );
}
