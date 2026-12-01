'use client';
// Formas de pago: pagos múltiples, efectivo con vuelto, puntos de la clienta y vale de efectivo para el personal.
import { AlertTriangle, CheckCircle2, Coins } from 'lucide-react';
import { useEffect, useState } from 'react';
import { calcularTotalesPago } from '@/components/gestion/ventas/pagos-util';
import { numero, redondear, type MontosPago, type Vale } from '@/components/gestion/ventas/modelo';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { soles } from '@/lib/api';
import { METODOS_VENTA, type MetodoVenta, type MiembroEquipo } from '@/lib/api-gestion';
import { cn } from '@/lib/cn';

export interface FormaPago { montos: MontosPago; referencias: Partial<Record<MetodoVenta, string>>; vale: Vale | null }
export const PAGO_VACIO: FormaPago = { montos: {}, referencias: {}, vale: null };

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  aPagar: number;
  valor: FormaPago;
  onAceptar: (v: FormaPago) => void;
  /** Saldo de puntos de la clienta en soles; null si no hay clienta o no se conoce. */
  puntosEnSoles: number | null;
  permitirPuntos: boolean;
  equipo: MiembroEquipo[];
}

const ATAJOS_EFECTIVO = [20, 50, 100, 200];

export function DialogoPagos({ abierto, onCerrar, aPagar, valor, onAceptar, puntosEnSoles, permitirPuntos, equipo }: Props) {
  const [borrador, setBorrador] = useState<FormaPago>(valor);
  const [valeMonto, setValeMonto] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!abierto) return;
    setBorrador(valor);
    setValeMonto(valor.vale ? String(valor.vale.monto) : '');
    setError('');
  }, [abierto, valor]);

  const { resumen, valeValido } = calcularTotalesPago(aPagar, borrador.montos, borrador.vale, valeMonto);
  const metodos = METODOS_VENTA.filter((m) => m.valor !== 'puntos' || permitirPuntos);

  const poner = (m: MetodoVenta, texto: string) =>
    setBorrador((b) => ({ ...b, montos: { ...b.montos, [m]: texto.replace(/[^\d.,]/g, '') } }));
  const completar = (m: MetodoVenta) => {
    const resto = redondear(Math.max(0, aPagar - (resumen.suma - numero(borrador.montos[m]))));
    poner(m, resto > 0 ? String(resto) : '');
  };

  function aceptar() {
    if (resumen.estado === 'falta' && aPagar > 0) { setError(`Faltan ${soles(resumen.falta)} por cobrar.`); return; }
    if (resumen.estado === 'sobra') { setError('Los pagos superan lo que se debe cobrar. Solo el efectivo puede dar vuelto.'); return; }
    if (borrador.vale && !valeValido) { setError('Revisa el vale: elige a la persona e ingresa un monto.'); return; }
    const montos = Object.fromEntries(Object.entries(borrador.montos).filter(([, v]) => numero(v) > 0));
    onAceptar({ ...borrador, montos, vale: borrador.vale ? { ...borrador.vale, monto: numero(valeMonto) } : null });
    onCerrar();
  }

  const estado = resumen.estado === 'falta' && aPagar > 0
    ? { Icono: AlertTriangle, clase: 'bg-aviso-50 text-aviso-700', texto: `Falta ${soles(resumen.falta)}` }
    : resumen.estado === 'sobra'
      ? { Icono: AlertTriangle, clase: 'bg-error-50 text-error-700', texto: `Sobra ${soles(Math.max(0, resumen.diferencia - resumen.vuelto))}` }
      : { Icono: CheckCircle2, clase: 'bg-ok-50 text-ok-700', texto: resumen.vuelto > 0 ? `Cuadra · vuelto ${soles(resumen.vuelto)}` : 'Cuadra' };

  return (
    <Dialog abierto={abierto} onCerrar={onCerrar} titulo="Forma de pago" ancho="w-[44rem]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-fondo px-4 py-3">
          <div><p className="text-xs text-suave">A cobrar</p><p className="font-serif text-2xl tabular-nums">{soles(aPagar)}</p></div>
          <div><p className="text-xs text-suave">Ingresado</p><p className="font-serif text-2xl tabular-nums">{soles(resumen.suma)}</p></div>
          <span role="status" className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold', estado.clase)}>
            <estado.Icono className="size-4" aria-hidden />{estado.texto}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {metodos.map((m) => {
            const activo = numero(borrador.montos[m.valor]) > 0;
            const id = `pago-${m.valor}`;
            return (
              <div key={m.valor} className={cn('rounded-xl border p-3', activo ? 'border-marino-600 bg-marino-50' : 'border-borde')}>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={id} className="text-sm font-semibold">{m.texto}{m.valor === 'dolar' && <span className="font-normal text-suave"> (monto en S/)</span>}</label>
                  <button type="button" onClick={() => completar(m.valor)} className="text-xs font-semibold text-marino-700 hover:underline">Completar</button>
                </div>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-suave">S/</span>
                  <input
                    id={id} inputMode="decimal" placeholder="0.00" value={borrador.montos[m.valor] ?? ''} onChange={(e) => poner(m.valor, e.target.value)}
                    className="h-10 w-full rounded-lg border border-borde bg-campo pl-9 pr-3 text-sm tabular-nums"
                  />
                </div>
                {m.valor === 'efectivo' && (
                  <>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => poner('efectivo', String(aPagar))} className="rounded-full border border-borde-fuerte px-2.5 py-1 text-xs font-semibold hover:bg-hover">Exacto</button>
                      {ATAJOS_EFECTIVO.map((v) => (
                        <button key={v} type="button" onClick={() => poner('efectivo', String(v))} className="rounded-full border border-borde-fuerte px-2.5 py-1 text-xs font-semibold hover:bg-hover">S/ {v}</button>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-suave">Monto recibido. {resumen.vuelto > 0 ? <span className="font-semibold text-ok-700">Vuelto: {soles(resumen.vuelto)}</span> : 'Si pasa de lo que falta, se da vuelto.'}</p>
                  </>
                )}
                {m.valor === 'puntos' && (
                  <p className="mt-2 flex items-center gap-1 text-xs text-suave"><Coins className="size-3.5" aria-hidden />{puntosEnSoles !== null ? `Disponible: ${soles(puntosEnSoles)} (100 puntos = S/ 1)` : 'El servidor valida el saldo y los topes.'}</p>
                )}
                {['yape', 'plin', 'tarjeta', 'transferencia', 'mercadopago'].includes(m.valor) && activo && (
                  <input
                    aria-label={`Referencia de ${m.texto}`} placeholder="N.º de operación (opcional)" maxLength={60}
                    value={borrador.referencias[m.valor] ?? ''} onChange={(e) => setBorrador((b) => ({ ...b, referencias: { ...b.referencias, [m.valor]: e.target.value } }))}
                    className="mt-2 h-9 w-full rounded-lg border border-borde bg-campo px-3 text-xs"
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="rounded-xl border border-borde p-3">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox" checked={!!borrador.vale}
              onChange={(e) => setBorrador((b) => ({ ...b, vale: e.target.checked ? { personalId: '', monto: 0 } : null }))}
              className="size-4 accent-marino-600"
            />
            Vale de efectivo para el personal
          </label>
          <p className="mt-0.5 text-xs text-suave">Si un trabajador pide efectivo de la caja, queda registrado a su nombre.</p>
          {borrador.vale && (
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_9rem]">
              <select
                aria-label="Personal solicitante" value={borrador.vale.personalId}
                onChange={(e) => setBorrador((b) => ({ ...b, vale: { personalId: e.target.value, monto: b.vale?.monto ?? 0 } }))}
                className="h-10 rounded-lg border border-borde bg-campo px-3 text-sm"
              >
                <option value="">Personal solicitante…</option>
                {equipo.map((p) => <option key={p.id} value={p.id}>{p.alias ?? p.nombre}</option>)}
              </select>
              <input
                aria-label="Monto del vale" inputMode="decimal" placeholder="Monto S/" value={valeMonto}
                onChange={(e) => setValeMonto(e.target.value.replace(/[^\d.,]/g, ''))} className="h-10 rounded-lg border border-borde bg-campo px-3 text-sm tabular-nums"
              />
            </div>
          )}
        </div>

        {error && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
        <div className="flex gap-2">
          <Button variante="secundario" className="flex-1" onClick={() => setBorrador({ ...PAGO_VACIO })}>Limpiar</Button>
          <Button className="flex-1" onClick={aceptar}>Aceptar</Button>
        </div>
      </div>
    </Dialog>
  );
}
