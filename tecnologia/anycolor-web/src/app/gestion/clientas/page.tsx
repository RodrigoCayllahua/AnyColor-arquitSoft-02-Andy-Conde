'use client';
// CRM de clientas: alta, edición, papelera (30 días), clave temporal, QR con la cámara y ficha con puntos.
import { Eye, Plus, QrCode, Search, Trash2, Undo2, UsersRound } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClaveTemporal, DialogoClienta, DialogoQrClienta } from '@/components/gestion/clienta-dialogos';
import { Confirmar, useRetraso } from '@/components/gestion/comunes';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { DialogoFicha } from '@/components/gestion/ficha-clienta';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { ErrorApi, fechaDeDia, soles } from '@/lib/api';
import { gestion, type ClientaLista, type FichaClienta } from '@/lib/api-gestion';

const ultima = (iso?: string | null) => (iso ? fechaDeDia(iso.slice(0, 10), { day: '2-digit', month: 'short', year: 'numeric' }) : 'Sin visitas');

export default function Clientas() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const consulta = useRetraso(q.trim());
  const [lista, setLista] = useState<ClientaLista[] | null>(null);
  const [error, setError] = useState('');

  const [fichaId, setFichaId] = useState<string | null>(null);
  const [fichaQr, setFichaQr] = useState<FichaClienta | null>(null);
  const [escaneando, setEscaneando] = useState(false);
  const [form, setForm] = useState<{ abierto: boolean; clienta: ClientaLista | null }>({ abierto: false, clienta: null });
  const [eliminar, setEliminar] = useState<{ id: string; nombre: string } | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [restablecer, setRestablecer] = useState<{ id: string; nombre: string } | null>(null);
  const [restableciendo, setRestableciendo] = useState(false);
  const [clave, setClave] = useState<{ nombre: string; clave: string } | null>(null);
  const [verPapelera, setVerPapelera] = useState(false);
  const [papelera, setPapelera] = useState<ClientaLista[] | null>(null);

  const cargar = useCallback(() => {
    let vigente = true;
    gestion.clientas(consulta)
      .then((d) => { if (vigente) { setLista(d); setError(''); } })
      .catch((e) => { if (!vigente) return; setLista([]); if (!(e instanceof ErrorApi && e.estado === 404)) setError(e.message); });
    return () => { vigente = false; };
  }, [consulta]);
  useEffect(() => { setLista(null); return cargar(); }, [cargar]);

  const cargarPapelera = useCallback(() => {
    setPapelera(null);
    gestion.papeleraClientas().then(setPapelera).catch((e) => { toast(e.message, 'error'); setPapelera([]); });
  }, [toast]);
  useEffect(() => { if (verPapelera) cargarPapelera(); }, [verPapelera, cargarPapelera]);

  const resumen = useMemo(() => ({ pagado: (lista ?? []).reduce((s, c) => s + Number(c.totalPagado ?? 0), 0) }), [lista]);

  async function confirmarEliminar() {
    if (!eliminar) return;
    setEliminando(true);
    try {
      await gestion.eliminarClienta(eliminar.id);
      toast(`${eliminar.nombre} pasó a la papelera`);
      setEliminar(null); setFichaId(null); setFichaQr(null); cargar();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setEliminando(false); }
  }
  async function confirmarRestablecer() {
    if (!restablecer) return;
    setRestableciendo(true);
    try {
      const r = await gestion.restablecerClave(restablecer.id);
      setClave({ nombre: restablecer.nombre, clave: r.claveTemporal });
      setRestablecer(null);
    } catch (e) { toast((e as Error).message, 'error'); } finally { setRestableciendo(false); }
  }
  async function restaurar(c: ClientaLista) {
    try { await gestion.restaurarClienta(c.id); toast(`${c.nombre} fue restaurada`); cargarPapelera(); cargar(); } catch (e) { toast((e as Error).message, 'error'); }
  }

  const columnas: Columna<ClientaLista>[] = [
    {
      clave: 'nombre', titulo: 'Clienta', principal: true,
      render: (c) => (
        <button type="button" onClick={() => setFichaId(c.id)} className="flex items-center gap-3 text-left">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-carmesi-50 text-sm font-semibold text-carmesi-700" aria-hidden>{c.nombre.charAt(0).toUpperCase()}</span>
          <span className="min-w-0">
            <span className="block truncate font-medium hover:underline">{c.nombre}</span>
            <span className="block truncate text-xs font-normal text-suave">{c.email}</span>
          </span>
        </button>
      ),
    },
    { clave: 'dni', titulo: 'DNI', render: (c) => c.dni ?? <span className="text-suave">—</span> },
    { clave: 'tel', titulo: 'Teléfono', render: (c) => c.telefono ? <a href={`tel:${c.telefono}`} className="hover:underline">{c.telefono}</a> : <span className="text-suave">—</span> },
    { clave: 'puntos', titulo: 'Puntos', alinear: 'der', render: (c) => <span className="font-semibold tabular-nums">{c.puntos.toLocaleString('es-PE')}</span> },
    { clave: 'citas', titulo: 'Citas', alinear: 'der', render: (c) => <span className="tabular-nums">{c.totalCitas ?? 0}</span> },
    { clave: 'ultima', titulo: 'Última visita', render: (c) => ultima(c.ultimaVisita) },
    { clave: 'pagado', titulo: 'Total pagado', alinear: 'der', render: (c) => <span className="font-semibold tabular-nums">{soles(c.totalPagado ?? 0)}</span> },
    {
      clave: 'acc', titulo: '', alinear: 'der',
      render: (c) => (
        <span className="inline-flex gap-1">
          <Button variante="fantasma" tamano="sm" aria-label={`Ver ficha de ${c.nombre}`} onClick={() => setFichaId(c.id)}><Eye className="size-4" aria-hidden /></Button>
          <Button variante="fantasma" tamano="sm" aria-label={`Eliminar a ${c.nombre}`} onClick={() => setEliminar({ id: c.id, nombre: c.nombre })}><Trash2 className="size-4" aria-hidden /></Button>
        </span>
      ),
    },
  ];

  return (
    <>
      <EncabezadoPagina
        titulo="Clientas" descripcion="Quién viene, cuántos puntos tiene y qué se hace más."
        acciones={(
          <>
            <Button variante="secundario" onClick={() => setEscaneando(true)}><QrCode className="size-4" aria-hidden />Escanear QR</Button>
            <Button variante="secundario" onClick={() => setVerPapelera(true)}><Undo2 className="size-4" aria-hidden />Papelera</Button>
            <Button onClick={() => setForm({ abierto: true, clienta: null })}><Plus className="size-4" aria-hidden />Nueva clienta</Button>
          </>
        )}
      />
      {error && <AvisoError texto={error} />}

      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative block">
          <span className="sr-only">Buscar clienta por nombre, DNI, correo o teléfono</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-suave" aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, DNI, correo o teléfono" className="h-11 w-full rounded-xl border border-borde bg-superficie pl-10 pr-3 text-sm placeholder:text-suave/80" />
        </label>
        <div className="vidrio rounded-xl px-4 py-2"><p className="text-xs text-suave">Clientas</p><p className="font-serif text-xl tabular-nums">{lista?.length ?? '—'}</p></div>
        <div className="vidrio rounded-xl px-4 py-2"><p className="text-xs text-suave">Pagado en total</p><p className="font-serif text-xl tabular-nums">{lista ? soles(resumen.pagado) : '—'}</p></div>
      </div>

      <Card className="overflow-hidden">
        {lista === null ? (
          <div className="space-y-3 p-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : lista.length === 0 ? (
          <EmptyState icono={UsersRound} titulo={q ? 'Nadie coincide con tu búsqueda' : 'Aún no hay clientas registradas'} texto={q ? 'Prueba con otro nombre, DNI, correo o teléfono.' : 'Aparecerán cuando se registren o las crees aquí.'} />
        ) : (
          <DataTable columnas={columnas} filas={lista} clave={(c) => c.id} />
        )}
      </Card>

      <DialogoFicha
        clientaId={fichaId} ficha={fichaQr} onCerrar={() => { setFichaId(null); setFichaQr(null); }}
        onEditar={(f) => { setFichaId(null); setForm({ abierto: true, clienta: f }); }}
        onRestablecer={(f) => setRestablecer({ id: f.id, nombre: f.nombre })}
        onEliminar={(f) => setEliminar({ id: f.id, nombre: f.nombre })}
      />
      <DialogoQrClienta abierto={escaneando} onCerrar={() => setEscaneando(false)} onFicha={(f) => { setFichaQr(f); setFichaId(f.id); }} />
      <DialogoClienta abierto={form.abierto} inicial={form.clienta} onCerrar={() => setForm({ abierto: false, clienta: null })} onGuardada={() => cargar()} />

      <Confirmar
        abierto={!!eliminar} onCerrar={() => setEliminar(null)} titulo="Eliminar clienta" boton="Mover a la papelera" peligro cargando={eliminando} onConfirmar={confirmarEliminar}
        texto={eliminar ? `${eliminar.nombre} dejará de aparecer y no podrá ingresar. Puedes restaurarla durante 30 días.` : undefined}
      />
      <Confirmar
        abierto={!!restablecer} onCerrar={() => setRestablecer(null)} titulo="Restablecer clave" boton="Generar clave temporal" cargando={restableciendo} onConfirmar={confirmarRestablecer}
        texto={restablecer ? `Se generará una clave temporal para ${restablecer.nombre}. La clave anterior dejará de funcionar y deberá cambiarla al ingresar.` : undefined}
      />
      <Dialog abierto={!!clave} onCerrar={() => setClave(null)} titulo="Clave temporal">
        {clave && <div className="space-y-4"><ClaveTemporal clave={clave.clave} nombre={clave.nombre} /><Button className="w-full" onClick={() => setClave(null)}>Listo</Button></div>}
      </Dialog>

      <Dialog abierto={verPapelera} onCerrar={() => setVerPapelera(false)} titulo="Papelera de clientas" ancho="w-[34rem]">
        <p className="mb-3 text-sm text-suave">Las clientas eliminadas se pueden restaurar durante 30 días.</p>
        {papelera === null ? <Skeleton className="h-16" /> : papelera.length === 0 ? <EmptyState icono={Trash2} titulo="La papelera está vacía" /> : (
          <ul className="divide-y divide-borde">
            {papelera.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{c.nombre}</p><p className="truncate text-xs text-suave">{c.email}</p></div>
                <Button variante="secundario" tamano="sm" onClick={() => restaurar(c)}><Undo2 className="size-4" aria-hidden />Restaurar</Button>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
    </>
  );
}
