'use client';
// Historial de ventas: filtros, detalle, reimpresión, anulación con motivo y resumen de la caja del día.
import { Ban, Eye, Printer, Receipt, Search, Smartphone, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Cifra, Confirmar, InsigniaVenta, Paginacion, useEquipo, useRetraso } from '@/components/gestion/comunes';
import { useGestion } from '@/components/gestion/contexto';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { CobroQr } from '@/components/gestion/ventas/cobro-qr';
import { DialogoPagos, PAGO_VACIO, type FormaPago } from '@/components/gestion/ventas/dialogo-pagos';
import { numero } from '@/components/gestion/ventas/modelo';
import { Ticket } from '@/components/gestion/ventas/ticket';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { fechaHora, hoyEnLima, soles } from '@/lib/api';
import { gestion, METODOS_VENTA, nombreMetodo, type MetodoVenta, type PaginaVentas, type ResumenCaja, type VentaDetalle, type VentaFila } from '@/lib/api-gestion';

const LIMITE = 15;

function Etiqueta({ children, texto }: { children: React.ReactNode; texto: string }) {
  return <label className="block text-xs font-medium text-suave">{texto}<span className="mt-1 block">{children}</span></label>;
}
const clasesCampo = 'h-10 w-full rounded-lg border border-borde bg-campo px-2.5 text-sm text-texto';

function ResumenDeCaja({ fecha, setFecha, resumen, error }: { fecha: string; setFecha: (f: string) => void; resumen: ResumenCaja | null; error: string }) {
  return (
    <Card className="mb-4">
      <CardHeader
        titulo="Caja del día"
        accion={<input type="date" aria-label="Fecha de la caja" value={fecha} max={hoyEnLima()} onChange={(e) => e.target.value && setFecha(e.target.value)} className="h-9 rounded-lg border border-borde bg-campo px-2 text-sm" />}
      />
      {error ? <p className="p-4 text-sm text-suave">{error}</p> : !resumen ? <div className="grid gap-3 p-4 sm:grid-cols-4"><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /></div> : (
        <div className="space-y-4 p-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Cifra titulo="Vendido" valor={soles(resumen.totalVendido)} nota={`${resumen.ventas.finalizadas} ventas · ${resumen.ventas.anuladas} anuladas`} />
            <Cifra titulo="Efectivo neto" valor={soles(resumen.efectivoNeto)} nota="Efectivo menos vales" />
            <Cifra titulo="Propinas" valor={soles(resumen.propinas.total)} nota={resumen.propinas.porPersonal.map((p) => `${p.personal} ${soles(p.monto)}`).join(' · ') || undefined} />
            <Cifra titulo="Vales" valor={soles(resumen.vales.total)} nota={resumen.vales.detalle.map((v) => `${v.personal} ${soles(v.monto)}`).join(' · ') || undefined} />
          </div>
          <ul className="flex flex-wrap gap-2 text-sm" aria-label="Total por método">
            {METODOS_VENTA.map((m) => (
              <li key={m.valor} className="rounded-full border border-borde bg-superficie px-3 py-1">
                <span className="text-suave">{m.texto} </span><span className="font-semibold tabular-nums">{soles(resumen.porMetodo[m.valor] ?? 0)}</span>
              </li>
            ))}
            {resumen.adelantosAplicados > 0 && <li className="rounded-full border border-borde bg-superficie px-3 py-1"><span className="text-suave">Adelantos en línea </span><span className="font-semibold tabular-nums">{soles(resumen.adelantosAplicados)}</span></li>}
            {resumen.descuentos > 0 && <li className="rounded-full border border-borde bg-superficie px-3 py-1"><span className="text-suave">Descuentos </span><span className="font-semibold tabular-nums">{soles(resumen.descuentos)}</span></li>}
          </ul>
        </div>
      )}
    </Card>
  );
}

export default function Historial() {
  const { sesion, sedeId } = useGestion();
  const toast = useToast();
  const equipo = useEquipo();
  const puedeAnular = sesion.usuario.rol === 'ADMIN_SEDE' || sesion.usuario.rol === 'SUPER_ADMIN';
  const [hoy] = useState(() => hoyEnLima());
  const [f, setF] = useState({ desde: hoy, hasta: hoy, cajeroId: '', metodo: '', estado: '', q: '' });
  const q = useRetraso(f.q.trim(), 350);
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<PaginaVentas | null>(null);
  const [error, setError] = useState('');
  const [fechaCaja, setFechaCaja] = useState(hoy);
  const [resumen, setResumen] = useState<ResumenCaja | null>(null);
  const [errorResumen, setErrorResumen] = useState('');

  const [detalle, setDetalle] = useState<VentaDetalle | null>(null);
  const [abriendo, setAbriendo] = useState('');
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [guardandoAnulacion, setGuardandoAnulacion] = useState(false);
  const [cobroVenta, setCobroVenta] = useState<string | null>(null);
  const [pagando, setPagando] = useState(false);
  const [forma, setForma] = useState<FormaPago>(PAGO_VACIO);

  const sedeFiltro = sedeId || undefined;
  const cargar = useCallback(() => {
    setError('');
    gestion.ventas({ desde: f.desde, hasta: f.hasta, cajeroId: f.cajeroId || undefined, metodo: f.metodo || undefined, estado: f.estado || undefined, q: q || undefined, sedeId: sedeFiltro, pagina, limite: LIMITE })
      .then(setDatos)
      .catch((e) => { setError(e.message); setDatos({ items: [], total: 0, pagina: 1, limite: LIMITE, paginas: 1, totalMonto: 0 }); });
  }, [f.desde, f.hasta, f.cajeroId, f.metodo, f.estado, q, sedeFiltro, pagina]);
  const cargarCaja = useCallback(() => {
    setResumen(null); setErrorResumen('');
    gestion.resumenCaja(fechaCaja, sedeFiltro).then(setResumen).catch((e) => setErrorResumen(e.message));
  }, [fechaCaja, sedeFiltro]);

  useEffect(() => { setDatos(null); cargar(); }, [cargar]);
  useEffect(cargarCaja, [cargarCaja]);
  useEffect(() => { setPagina(1); }, [f.desde, f.hasta, f.cajeroId, f.metodo, f.estado, q, sedeFiltro]);

  async function abrir(id: string) {
    setAbriendo(id);
    try { setDetalle(await gestion.venta(id)); } catch (e) { toast((e as Error).message, 'error'); } finally { setAbriendo(''); }
  }
  const refrescarTodo = () => { cargar(); cargarCaja(); };

  async function anular() {
    if (!detalle) return;
    setGuardandoAnulacion(true);
    try {
      setDetalle(await gestion.anularVenta(detalle.id, motivo.trim()));
      toast('Venta anulada: se devolvió el stock y se revirtieron los puntos');
      setAnulando(false); setMotivo(''); refrescarTodo();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setGuardandoAnulacion(false);
    }
  }

  async function registrarPago(v: FormaPago) {
    if (!detalle) return;
    setForma(v);
    const pagos = Object.entries(v.montos).filter(([, m]) => numero(m) > 0)
      .map(([m, x]) => ({ metodo: m as MetodoVenta, monto: numero(x), ...(v.referencias[m as MetodoVenta]?.trim() ? { referencia: v.referencias[m as MetodoVenta]!.trim() } : {}) }));
    if (pagos.length === 0) return;
    try {
      setDetalle(await gestion.pagarVenta(detalle.id, pagos));
      toast('Pago registrado'); setForma(PAGO_VACIO); refrescarTodo();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  const alPagarConQr = useCallback((v: VentaDetalle) => { setCobroVenta(null); setDetalle(v); toast(`Pago aprobado: ${v.correlativo}`); cargar(); cargarCaja(); }, [toast, cargar, cargarCaja]);

  const columnas: Columna<VentaFila>[] = [
    { clave: 'num', titulo: 'Boleta', principal: true, render: (v) => <button type="button" onClick={() => abrir(v.id)} className="font-mono font-semibold text-marino-700 hover:underline">{v.correlativo}</button> },
    { clave: 'fecha', titulo: 'Fecha', render: (v) => <span className="tabular-nums">{fechaHora(v.fecha)}</span> },
    { clave: 'cliente', titulo: 'Clienta', render: (v) => v.cliente ?? <span className="text-suave">—</span> },
    { clave: 'det', titulo: 'Detalle', render: (v) => <span className="block max-w-[16rem] truncate" title={v.items.map((i) => `${i.cantidad} × ${i.descripcion}`).join(', ')}>{v.items.map((i) => `${i.cantidad} × ${i.descripcion}`).join(', ')}</span> },
    { clave: 'met', titulo: 'Pago', render: (v) => nombreMetodo(v.metodoPago) },
    { clave: 'caj', titulo: 'Cajero', render: (v) => v.cajero },
    { clave: 'est', titulo: 'Estado', render: (v) => <InsigniaVenta estado={v.estado} /> },
    { clave: 'tot', titulo: 'Total', alinear: 'der', render: (v) => <span className={`font-semibold tabular-nums ${v.estado === 'anulada' ? 'text-suave line-through' : ''}`}>{soles(v.total)}</span> },
    { clave: 'ver', titulo: '', alinear: 'der', render: (v) => <Button variante="fantasma" tamano="sm" cargando={abriendo === v.id} onClick={() => abrir(v.id)} aria-label={`Ver ${v.correlativo}`}><Eye className="size-4" aria-hidden /></Button> },
  ];
  const hayFiltros = !!(f.cajeroId || f.metodo || f.estado || f.q);

  return (
    <>
      <EncabezadoPagina titulo="Historial de ventas" descripcion="Consulta, reimprime y anula boletas." />
      <ResumenDeCaja fecha={fechaCaja} setFecha={setFechaCaja} resumen={resumen} error={errorResumen} />
      {error && <AvisoError texto={error} />}

      <Card className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Etiqueta texto="Desde"><input type="date" value={f.desde} max={f.hasta} onChange={(e) => e.target.value && setF({ ...f, desde: e.target.value })} className={clasesCampo} /></Etiqueta>
          <Etiqueta texto="Hasta"><input type="date" value={f.hasta} min={f.desde} max={hoyEnLima()} onChange={(e) => e.target.value && setF({ ...f, hasta: e.target.value })} className={clasesCampo} /></Etiqueta>
          <Etiqueta texto="Cajero">
            <select value={f.cajeroId} onChange={(e) => setF({ ...f, cajeroId: e.target.value })} className={clasesCampo}>
              <option value="">Todos</option>{equipo.map((p) => <option key={p.id} value={p.id}>{p.alias ?? p.nombre}</option>)}
            </select>
          </Etiqueta>
          <Etiqueta texto="Método">
            <select value={f.metodo} onChange={(e) => setF({ ...f, metodo: e.target.value })} className={clasesCampo}>
              <option value="">Todos</option>{METODOS_VENTA.map((m) => <option key={m.valor} value={m.valor}>{m.texto}</option>)}
            </select>
          </Etiqueta>
          <Etiqueta texto="Estado">
            <select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })} className={clasesCampo}>
              <option value="">Todos</option><option value="finalizada">Finalizadas</option><option value="pendiente">Pendientes</option><option value="anulada">Anuladas</option>
            </select>
          </Etiqueta>
          <Etiqueta texto="Buscar">
            <span className="relative block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-suave" aria-hidden />
              <input type="search" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Boleta o nombre" className={`${clasesCampo} pl-8`} />
            </span>
          </Etiqueta>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-suave">{datos ? <>{datos.total} {datos.total === 1 ? 'venta' : 'ventas'} · finalizadas suman <b className="tabular-nums text-texto">{soles(datos.totalMonto)}</b></> : 'Cargando…'}</p>
          {(hayFiltros || f.desde !== hoy || f.hasta !== hoy) && <button type="button" className="text-xs font-semibold text-marino-700 hover:underline" onClick={() => setF({ desde: hoy, hasta: hoy, cajeroId: '', metodo: '', estado: '', q: '' })}>Limpiar filtros</button>}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {datos === null ? (
          <div className="space-y-3 p-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11" />)}</div>
        ) : datos.items.length === 0 ? (
          <EmptyState icono={Receipt} titulo="No hay ventas con estos filtros" texto="Cambia el rango de fechas o limpia los filtros." />
        ) : (
          <>
            <DataTable columnas={columnas} filas={datos.items} clave={(v) => v.id} />
            <Paginacion pagina={datos.pagina} paginas={datos.paginas} total={datos.total} onCambiar={setPagina} />
          </>
        )}
      </Card>

      <Dialog abierto={!!detalle} onCerrar={() => setDetalle(null)} titulo={detalle ? `Boleta ${detalle.correlativo}` : 'Detalle de venta'} ancho="w-[30rem]">
        {detalle && (
          <div className="space-y-4">
            <div className="flex items-center justify-between"><InsigniaVenta estado={detalle.estado} /><span className="text-xs text-suave">{detalle.sede}</span></div>
            <div className="rounded-xl border border-borde bg-white p-1"><Ticket venta={detalle} /></div>
            {detalle.anulacion && <p className="rounded-lg bg-error-50 p-3 text-sm text-error-700"><b>Anulada:</b> {detalle.anulacion.motivo}</p>}
            <div className="no-imprime grid gap-2 sm:grid-cols-2">
              <Button variante="secundario" onClick={() => window.print()}><Printer className="size-4" aria-hidden />Reimprimir</Button>
              {detalle.estado === 'pendiente' && <Button variante="secundario" onClick={() => setCobroVenta(detalle.id)}><Smartphone className="size-4" aria-hidden />Cobrar con QR</Button>}
              {detalle.estado === 'pendiente' && <Button variante="secundario" onClick={() => setPagando(true)}><Wallet className="size-4" aria-hidden />Registrar pago</Button>}
              {puedeAnular && detalle.estado !== 'anulada' && <Button variante="peligro" onClick={() => { setMotivo(''); setAnulando(true); }}><Ban className="size-4" aria-hidden />Anular venta</Button>}
            </div>
          </div>
        )}
      </Dialog>

      <Confirmar
        abierto={anulando} onCerrar={() => setAnulando(false)} titulo="Anular venta" boton="Anular venta" peligro cargando={guardandoAnulacion}
        deshabilitado={motivo.trim().length < 5} onConfirmar={anular}
        texto="Se devuelve el stock, se revierten los puntos y, si venía de una cita, la cita vuelve a estar en atención. No se puede deshacer."
      >
        <label className="mt-3 block text-sm font-medium">Motivo (5 a 300 caracteres)
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} rows={3} className="mt-1 w-full rounded-xl border border-borde bg-campo p-3 text-sm" />
        </label>
      </Confirmar>

      {detalle && (
        <DialogoPagos
          abierto={pagando} onCerrar={() => setPagando(false)} aPagar={detalle.saldo || detalle.total} valor={forma}
          onAceptar={registrarPago} puntosEnSoles={null} permitirPuntos={!!detalle.cliente} equipo={equipo}
        />
      )}
      <CobroQr ventaId={cobroVenta} onCerrar={() => setCobroVenta(null)} onPagado={alPagarConQr} />
    </>
  );
}
