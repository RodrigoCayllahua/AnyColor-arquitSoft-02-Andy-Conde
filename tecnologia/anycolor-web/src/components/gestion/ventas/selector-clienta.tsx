'use client';
// Quién compra: una clienta (por DNI, nombre o QR), un trabajador del salón o nadie.
import { Coins, QrCode, Search, UserPlus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DialogoClienta, DialogoQrClienta } from '@/components/gestion/clienta-dialogos';
import { Chip, useRetraso } from '@/components/gestion/comunes';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { gestion, type ClientaLista, type MiembroEquipo } from '@/lib/api-gestion';

export type Comprador =
  | { tipo: 'ninguno' }
  | { tipo: 'clienta'; clienta: ClientaLista }
  | { tipo: 'personal'; personalId: string };

interface Props {
  valor: Comprador;
  onCambiar: (c: Comprador) => void;
  equipo: MiembroEquipo[];
  /** Con una cita cargada la clienta ya viene de la cita. */
  fija?: string;
}

export function SelectorClienta({ valor, onCambiar, equipo, fija }: Props) {
  const [modo, setModo] = useState<'clienta' | 'personal'>(valor.tipo === 'personal' ? 'personal' : 'clienta');
  const [q, setQ] = useState('');
  const consulta = useRetraso(q.trim(), 300);
  const [resultados, setResultados] = useState<ClientaLista[] | null>(null);
  const [aviso, setAviso] = useState('');
  const [crear, setCrear] = useState(false);
  const [qr, setQr] = useState(false);

  useEffect(() => {
    if (consulta.length < 2) { setResultados(null); setAviso(''); return; }
    let vivo = true;
    setResultados(null);
    gestion.clientas(consulta)
      .then((d) => { if (vivo) { setResultados(d.slice(0, 8)); setAviso(''); } })
      .catch((e: Error & { estado?: number }) => {
        if (!vivo) return;
        setResultados([]);
        setAviso(e.estado === 403 ? 'Tu rol no puede buscar en la lista: escanea el QR de la clienta o créala.' : e.message);
      });
    return () => { vivo = false; };
  }, [consulta]);

  if (fija) {
    return <p className="rounded-xl bg-marino-50 px-4 py-3 text-sm"><span className="text-suave">Clienta de la cita: </span><b>{fija}</b></p>;
  }

  const elegir = (c: ClientaLista) => { onCambiar({ tipo: 'clienta', clienta: c }); setQ(''); setResultados(null); };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Tipo de comprador">
        <Chip activo={modo === 'clienta' && valor.tipo !== 'personal'} onClick={() => { setModo('clienta'); if (valor.tipo === 'personal') onCambiar({ tipo: 'ninguno' }); }}>Clienta</Chip>
        <Chip activo={modo === 'personal'} onClick={() => { setModo('personal'); onCambiar({ tipo: 'personal', personalId: '' }); }}>Venta a personal</Chip>
      </div>

      {modo === 'personal' ? (
        <label className="block text-sm font-medium">
          Trabajador que compra
          <select
            value={valor.tipo === 'personal' ? valor.personalId : ''} onChange={(e) => onCambiar({ tipo: 'personal', personalId: e.target.value })}
            className="mt-1 h-11 w-full rounded-xl border border-borde bg-campo px-3.5 text-sm"
          >
            <option value="">Elegir…</option>
            {equipo.map((p) => <option key={p.id} value={p.id}>{p.alias ?? p.nombre}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-suave">No acumula puntos.</span>
        </label>
      ) : valor.tipo === 'clienta' ? (
        <div className="flex items-center gap-3 rounded-xl bg-marino-50 px-4 py-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white font-semibold text-marino-700" aria-hidden>{valor.clienta.nombre.charAt(0).toUpperCase()}</span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-semibold">{valor.clienta.nombre}</p>
            <p className="flex flex-wrap items-center gap-x-3 text-xs text-suave">
              {valor.clienta.dni && <span>DNI {valor.clienta.dni}</span>}
              <span className="inline-flex items-center gap-1"><Coins className="size-3.5" aria-hidden />{valor.clienta.puntos.toLocaleString('es-PE')} puntos</span>
            </p>
          </div>
          <button type="button" onClick={() => onCambiar({ tipo: 'ninguno' })} aria-label="Quitar clienta" className="rounded-md p-1.5 text-suave hover:bg-white hover:text-texto"><X className="size-4" aria-hidden /></button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-suave" aria-hidden />
            <input
              type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por DNI, nombre o correo"
              aria-label="Buscar clienta" className="h-11 w-full rounded-xl border border-borde bg-campo pl-9 pr-3 text-sm"
            />
          </div>
          {consulta.length >= 2 && (
            resultados === null ? <Skeleton className="h-12" /> : resultados.length === 0 ? (
              <p className="rounded-lg bg-fondo px-3 py-2.5 text-sm text-suave">{aviso || 'Nadie coincide. Puedes crear la clienta ahora.'}</p>
            ) : (
              <ul className="divide-y divide-borde overflow-hidden rounded-xl border border-borde">
                {resultados.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => elegir(c)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-fondo">
                      <span className="min-w-0"><span className="block truncate font-medium">{c.nombre}</span><span className="block truncate text-xs text-suave">{c.dni ? `DNI ${c.dni} · ` : ''}{c.email}</span></span>
                      <span className="shrink-0 text-xs tabular-nums text-suave">{c.puntos} pts</span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}
          <div className="flex flex-wrap gap-2">
            <Button variante="secundario" tamano="sm" onClick={() => setQr(true)}><QrCode className="size-4" aria-hidden />Escanear QR</Button>
            <Button variante="secundario" tamano="sm" onClick={() => setCrear(true)}><UserPlus className="size-4" aria-hidden />Nueva clienta</Button>
          </div>
        </>
      )}

      <DialogoClienta abierto={crear} onCerrar={() => setCrear(false)} onGuardada={elegir} />
      <DialogoQrClienta abierto={qr} onCerrar={() => setQr(false)} onFicha={(f) => elegir(f)} />
    </div>
  );
}
