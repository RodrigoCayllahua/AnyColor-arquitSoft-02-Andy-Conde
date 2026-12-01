'use client';
// Propinas y descuento de la venta.
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { numero, type Descuento, type Propina } from '@/components/gestion/ventas/modelo';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { soles } from '@/lib/api';
import type { MiembroEquipo } from '@/lib/api-gestion';
import { cn } from '@/lib/cn';

export function DialogoPropinas({ abierto, onCerrar, valor, equipo, onAceptar }: {
  abierto: boolean; onCerrar: () => void; valor: Propina[]; equipo: MiembroEquipo[]; onAceptar: (p: Propina[]) => void;
}) {
  const [filas, setFilas] = useState<{ personalId: string; monto: string }[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!abierto) return;
    setFilas(valor.length ? valor.map((p) => ({ personalId: p.personalId, monto: String(p.monto) })) : [{ personalId: '', monto: '' }]);
    setError('');
  }, [abierto, valor]);

  const total = filas.reduce((t, f) => t + numero(f.monto), 0);
  function aceptar() {
    const validas = filas.filter((f) => f.personalId || numero(f.monto) > 0);
    if (validas.some((f) => !f.personalId || numero(f.monto) <= 0)) { setError('Cada propina necesita una persona y un monto.'); return; }
    onAceptar(validas.map((f) => ({ personalId: f.personalId, monto: numero(f.monto) })));
    onCerrar();
  }

  return (
    <Dialog abierto={abierto} onCerrar={onCerrar} titulo="Propinas">
      <div className="space-y-3">
        <p className="text-sm text-suave">La propina se suma al total y se reparte a quien indiques.</p>
        {filas.map((f, i) => (
          <div key={i} className="grid grid-cols-[1fr_6.5rem_auto] items-center gap-2">
            <select
              aria-label="Persona que recibe la propina" value={f.personalId}
              onChange={(e) => setFilas(filas.map((x, j) => (j === i ? { ...x, personalId: e.target.value } : x)))}
              className="h-10 min-w-0 rounded-lg border border-borde bg-campo px-2 text-sm"
            >
              <option value="">Elegir…</option>
              {equipo.map((p) => <option key={p.id} value={p.id}>{p.alias ?? p.nombre}</option>)}
            </select>
            <input
              aria-label="Monto de la propina" inputMode="decimal" placeholder="S/ 0.00" value={f.monto}
              onChange={(e) => setFilas(filas.map((x, j) => (j === i ? { ...x, monto: e.target.value.replace(/[^\d.,]/g, '') } : x)))}
              className="h-10 rounded-lg border border-borde bg-campo px-2 text-sm tabular-nums"
            />
            <button type="button" aria-label="Quitar propina" onClick={() => setFilas(filas.filter((_, j) => j !== i))} className="rounded-md p-2 text-suave hover:bg-fondo hover:text-texto"><Trash2 className="size-4" aria-hidden /></button>
          </div>
        ))}
        <Button variante="fantasma" tamano="sm" onClick={() => setFilas([...filas, { personalId: '', monto: '' }])}><Plus className="size-4" aria-hidden />Agregar otra persona</Button>
        <p className="flex justify-between border-t border-borde pt-3 text-sm font-semibold"><span>Total propinas</span><span className="tabular-nums">{soles(total)}</span></p>
        {error && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
        <div className="flex gap-2">
          <Button variante="secundario" className="flex-1" onClick={() => { onAceptar([]); onCerrar(); }}>Quitar todas</Button>
          <Button className="flex-1" onClick={aceptar}>Aceptar</Button>
        </div>
      </div>
    </Dialog>
  );
}

export function DialogoDescuento({ abierto, onCerrar, valor, subtotal, onAceptar }: {
  abierto: boolean; onCerrar: () => void; valor: Descuento | null; subtotal: number; onAceptar: (d: Descuento | null) => void;
}) {
  const [tipo, setTipo] = useState<'monto' | 'porcentaje'>('monto');
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!abierto) return;
    setTipo(valor?.tipo ?? 'monto');
    setTexto(valor ? String(valor.valor) : '');
    setError('');
  }, [abierto, valor]);

  const n = numero(texto);
  const calculado = tipo === 'porcentaje' ? (subtotal * n) / 100 : n;

  function aceptar() {
    if (n <= 0) { onAceptar(null); onCerrar(); return; }
    if (tipo === 'porcentaje' && n > 100) { setError('El porcentaje no puede pasar de 100.'); return; }
    if (calculado > subtotal) { setError(`El descuento no puede superar el subtotal (${soles(subtotal)}).`); return; }
    onAceptar({ tipo, valor: n });
    onCerrar();
  }

  return (
    <Dialog abierto={abierto} onCerrar={onCerrar} titulo="Descuento">
      <div className="space-y-4">
        <div role="radiogroup" aria-label="Tipo de descuento" className="grid grid-cols-2 gap-1.5 rounded-xl bg-fondo p-1">
          {([['monto', 'Monto (S/)'], ['porcentaje', 'Porcentaje (%)']] as const).map(([v, t]) => (
            <button
              key={v} type="button" role="radio" aria-checked={tipo === v} onClick={() => setTipo(v)}
              className={cn('presiona h-9 rounded-lg text-sm font-semibold', tipo === v ? 'bg-marino-600 text-white' : 'text-suave')}
            >{t}</button>
          ))}
        </div>
        <label className="block text-sm font-medium">
          {tipo === 'monto' ? 'Monto a descontar' : 'Porcentaje a descontar'}
          <input
            inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value.replace(/[^\d.,]/g, ''))} placeholder={tipo === 'monto' ? '0.00' : '10'}
            className="mt-1 h-11 w-full rounded-xl border border-borde bg-campo px-3.5 text-sm tabular-nums"
          />
        </label>
        <p className="text-sm text-suave">Subtotal {soles(subtotal)}{n > 0 && <> · se descuentan <b className="text-texto">{soles(Math.min(subtotal, calculado))}</b></>}</p>
        {error && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
        <div className="flex gap-2">
          <Button variante="secundario" className="flex-1" onClick={() => { onAceptar(null); onCerrar(); }}>Sin descuento</Button>
          <Button className="flex-1" onClick={aceptar}>Aplicar</Button>
        </div>
      </div>
    </Dialog>
  );
}
