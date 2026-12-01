'use client';
// Ventas: arma la boleta (clienta, servicios y productos, propina, descuento y formas de pago) y emite el recibo.
import { ChevronDown, History, Percent, Plus, QrCode, Receipt, ShoppingCart, Smartphone, Trash2, Wallet, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { AtenderCita } from '@/components/gestion/atender-cita';
import { useEquipo } from '@/components/gestion/comunes';
import { useGestion } from '@/components/gestion/contexto';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { CobroQr } from '@/components/gestion/ventas/cobro-qr';
import { DialogoDescuento, DialogoPropinas } from '@/components/gestion/ventas/dialogos-menores';
import { DialogoItems } from '@/components/gestion/ventas/dialogo-items';
import { DialogoPagos, PAGO_VACIO, type FormaPago } from '@/components/gestion/ventas/dialogo-pagos';
import { calcularTotales, numero, resumirPagos, type Descuento, type LineaVenta, type Propina } from '@/components/gestion/ventas/modelo';
import { SelectorClienta, type Comprador } from '@/components/gestion/ventas/selector-clienta';
import { DialogoTicket } from '@/components/gestion/ventas/ticket';
import { Button, estiloBoton } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { api, fechaHora, hoyEnLima, pedir, soles, type AtencionPorCodigo, type ItemInventario, type Servicio } from '@/lib/api';
import { gestion, nombreMetodo, type CuerpoVenta, type MetodoVenta, type VentaDetalle } from '@/lib/api-gestion';
import { cn } from '@/lib/cn';

/** Cita tal como la devuelve la agenda de gestión. */
interface CitaAgenda {
  id: string; inicio: string; estado: string; cliente: string; estilista: string;
  servicios: { id: string; servicioId: string; nombre: string; precio: number; estadoPago: string }[];
  adelanto: number;
}

const diaDe = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });

/** Busca la cita en la agenda del día indicado y de los días vecinos. */
async function buscarCita(citaId: string, fecha: string): Promise<CitaAgenda | null> {
  const base = new Date(`${fecha}T12:00:00-05:00`).getTime();
  for (const d of [0, -1, 1, -2, 2]) {
    const dia = new Date(base + d * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
    const lista = await pedir<CitaAgenda[]>('GET', `/citas/agenda?fecha=${dia}`).catch(() => []);
    const c = lista.find((x) => x.id === citaId);
    if (c) return c;
  }
  return null;
}

function Ventas() {
  const { sesion, sedeId, esSuper } = useGestion();
  const toast = useToast();
  const params = useSearchParams();
  const equipo = useEquipo();
  const [servicios, setServicios] = useState<Servicio[] | null>(null);
  const [productos, setProductos] = useState<ItemInventario[] | null>(null);
  const [error, setError] = useState('');
  const [proxima, setProxima] = useState('');
  const [ahora, setAhora] = useState(() => new Date().toISOString());

  const [comprador, setComprador] = useState<Comprador>({ tipo: 'ninguno' });
  const [lineas, setLineas] = useState<LineaVenta[]>([]);
  const [descuento, setDescuento] = useState<Descuento | null>(null);
  const [propinas, setPropinas] = useState<Propina[]>([]);
  const [forma, setForma] = useState<FormaPago>(PAGO_VACIO);
  const [notas, setNotas] = useState('');
  const [cita, setCita] = useState<CitaAgenda | null>(null);
  const [ultimoEstilista, setUltimoEstilista] = useState('');

  const [dlgItems, setDlgItems] = useState(false);
  const [dlgPagos, setDlgPagos] = useState(false);
  const [dlgPropinas, setDlgPropinas] = useState(false);
  const [dlgDescuento, setDlgDescuento] = useState(false);
  const [escaneando, setEscaneando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [recibo, setRecibo] = useState<VentaDetalle | null>(null);
  const [cobroVenta, setCobroVenta] = useState<string | null>(null);

  const cargarProductos = useCallback(() => {
    api.inventario(sedeId || undefined).then(setProductos).catch((e) => { setError(e.message); setProductos([]); });
  }, [sedeId]);
  const cargarProxima = useCallback(() => {
    if (esSuper && !sedeId) { setProxima(''); return; }
    gestion.ventas({ pagina: 1, limite: 1, desde: '2000-01-01', hasta: hoyEnLima(1), sedeId: sedeId || undefined })
      .then((p) => {
        const ultimo = p.items[0]?.correlativo;
        const m = ultimo?.match(/^([A-Z]+)-(\d+)$/);
        setProxima(m ? `${m[1]}-${String(Number(m[2]) + 1).padStart(m[2].length, '0')}` : '');
      })
      .catch(() => setProxima(''));
  }, [esSuper, sedeId]);

  useEffect(() => { api.servicios().then(setServicios).catch((e) => { setError(e.message); setServicios([]); }); }, []);
  useEffect(cargarProductos, [cargarProductos]);
  useEffect(cargarProxima, [cargarProxima]);
  useEffect(() => { const t = setInterval(() => setAhora(new Date().toISOString()), 30_000); return () => clearInterval(t); }, []);

  /** Carga la cita: clienta, estilista, servicios (incluidos extras por cobrar) y adelanto. */
  const cargarCita = useCallback(async (citaId: string, fecha: string) => {
    const c = await buscarCita(citaId, fecha);
    if (!c) { toast('No se encontró la cita en la agenda.', 'error'); return; }
    if (c.estado === 'finalizada') { toast('Esa cita ya fue atendida y cobrada.', 'error'); return; }
    setCita(c);
    setComprador({ tipo: 'ninguno' });
    setLineas((prev) => [
      ...c.servicios.filter((s) => s.estadoPago !== 'cobrado').map<LineaVenta>((s) => ({
        clave: `cita:${s.id}`, tipo: 'servicio', id: s.servicioId, nombre: s.nombre, categoria: 'Cita', precio: Number(s.precio),
        cantidad: 1, maximo: 1, estilistaId: '', deCita: true, estilistaCita: c.estilista,
      })),
      ...prev.filter((l) => !l.deCita),
    ]);
  }, [toast]);

  const citaParam = params.get('citaId');
  useEffect(() => {
    if (citaParam) void cargarCita(citaParam, params.get('fecha') ?? hoyEnLima());
  }, [citaParam, params, cargarCita]);

  const adelanto = cita ? Number(cita.adelanto) : 0;
  const totales = useMemo(() => calcularTotales(lineas, descuento, propinas, adelanto), [lineas, descuento, propinas, adelanto]);
  const resumen = resumirPagos(totales.aPagar, forma.montos);
  const clientaElegida = comprador.tipo === 'clienta' ? comprador.clienta : null;
  const puntosEnSoles = clientaElegida ? clientaElegida.puntos / 100 : null;

  function agregar(nuevas: Omit<LineaVenta, 'clave' | 'estilistaId'>[]) {
    setLineas((prev) => {
      const resultado = [...prev];
      for (const n of nuevas) {
        const clave = `${n.tipo}:${n.id}`;
        const i = resultado.findIndex((l) => l.clave === clave);
        if (i >= 0) resultado[i] = { ...resultado[i], cantidad: Math.min(resultado[i].maximo, resultado[i].cantidad + n.cantidad) };
        else resultado.push({ ...n, clave, estilistaId: n.tipo === 'servicio' ? ultimoEstilista : '' });
      }
      return resultado;
    });
  }
  const cambiarLinea = (clave: string, cambios: Partial<LineaVenta>) => setLineas((p) => p.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)));
  const cantidad = (l: LineaVenta, delta: number) => {
    const n = l.cantidad + delta;
    if (n <= 0) setLineas((p) => p.filter((x) => x.clave !== l.clave));
    else cambiarLinea(l.clave, { cantidad: Math.min(l.maximo, n) });
  };

  function limpiar() {
    setComprador({ tipo: 'ninguno' }); setLineas([]); setDescuento(null); setPropinas([]); setForma(PAGO_VACIO); setNotas(''); setCita(null);
  }

  /** Revisa lo mínimo antes de enviar; devuelve el motivo si algo falta. */
  function validar(): string {
    if (esSuper && !sedeId) return 'Elige una sede en el encabezado para vender.';
    if (lineas.length === 0) return 'Agrega al menos un servicio o producto.';
    if (comprador.tipo === 'personal' && !comprador.personalId) return 'Elige al trabajador que compra.';
    const sinEstilista = lineas.find((l) => l.tipo === 'servicio' && !l.deCita && !l.estilistaId);
    if (sinEstilista) return `Elige quién atendió "${sinEstilista.nombre}".`;
    return '';
  }

  function armar(pendiente: boolean): CuerpoVenta {
    const pagos = pendiente ? undefined : Object.entries(forma.montos)
      .filter(([, v]) => numero(v) > 0)
      .map(([m, v]) => ({ metodo: m as MetodoVenta, monto: numero(v), ...(forma.referencias[m as MetodoVenta]?.trim() ? { referencia: forma.referencias[m as MetodoVenta]!.trim() } : {}) }));
    return {
      sedeId: esSuper ? sedeId : undefined,
      citaId: cita?.id,
      clienteId: clientaElegida?.id,
      personalClienteId: comprador.tipo === 'personal' ? comprador.personalId : undefined,
      items: lineas.filter((l) => !l.deCita).map((l) => ({
        tipo: l.tipo, ...(l.tipo === 'servicio' ? { servicioId: l.id, estilistaId: l.estilistaId || undefined } : { productoId: l.id, estilistaId: l.estilistaId || undefined }), cantidad: l.cantidad,
      })),
      descuento: descuento ?? undefined,
      propinas: propinas.length ? propinas : undefined,
      pagos,
      vale: !pendiente && forma.vale && forma.vale.monto > 0 ? forma.vale : undefined,
      notas: notas.trim() || undefined,
      pendiente: pendiente || undefined,
    };
  }

  async function finalizar() {
    const problema = validar();
    if (problema) { toast(problema, 'error'); return; }
    if (totales.aPagar > 0 && resumen.estado !== 'cuadra') { setDlgPagos(true); toast('Completa la forma de pago.', 'error'); return; }
    setEnviando(true);
    try {
      const venta = await gestion.crearVenta(armar(false));
      setRecibo(venta);
      limpiar(); cargarProductos(); cargarProxima();
    } catch (e) {
      toast((e as Error).message, 'error');
      if ((e as { estado?: number }).estado === 409) setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  async function cobrarConQr() {
    const problema = validar();
    if (problema) { toast(problema, 'error'); return; }
    if (cita) { toast('Las citas se cobran en caja; la pasarela es para ventas nuevas.', 'error'); return; }
    if (totales.aPagar <= 0) { toast('No hay saldo por cobrar.', 'error'); return; }
    setEnviando(true);
    try {
      const venta = await gestion.crearVenta(armar(true));
      limpiar(); cargarProductos(); cargarProxima();
      setCobroVenta(venta.id);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setEnviando(false);
    }
  }

  const alPagarConQr = useCallback((v: VentaDetalle) => { setCobroVenta(null); setRecibo(v); toast(`Pago aprobado: ${v.correlativo}`); }, [toast]);

  const resumenPago = totales.aPagar === 0 ? 'Sin saldo por cobrar'
    : resumen.suma === 0 ? 'Sin definir'
      : Object.entries(forma.montos).filter(([, v]) => numero(v) > 0).map(([m, v]) => `${nombreMetodo(m)} ${soles(numero(v))}`).join(' · ');
  const tabla = lineas.length > 0;

  return (
    <>
      <EncabezadoPagina
        titulo="Ventas"
        descripcion={esSuper && !sedeId ? 'Elige una sede en el encabezado para vender' : 'Boleta de la sede'}
        acciones={(
          <>
            <Link href="/gestion/historial" className={estiloBoton('secundario', 'md')}><History className="size-4" aria-hidden />Historial</Link>
            <Button variante="secundario" onClick={() => setEscaneando(true)}><QrCode className="size-4" aria-hidden />Atender cita con código</Button>
          </>
        )}
      />
      {error && <AvisoError texto={error} />}

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-suave">Boleta</p>
              <p className="font-serif text-2xl tabular-nums">{proxima || 'Nueva venta'}</p>
            </div>
            <div className="text-right text-sm">
              <p className="font-medium first-letter:uppercase">{fechaHora(ahora)}</p>
              <p className="text-suave">Cajero: {sesion.usuario.nombre}</p>
            </div>
          </Card>

          {cita && (
            <div className="flex items-start gap-3 rounded-xl bg-marino-50 p-4 text-sm">
              <QrCode className="mt-0.5 size-4 shrink-0 text-marino-700" aria-hidden />
              <p className="min-w-0 flex-1">
                <span className="block font-semibold">Cita de {cita.cliente} · {cita.estilista}</span>
                <span className="text-suave">Adelanto pagado en línea: <b className="text-ok-700">{soles(adelanto)}</b>. Se descuenta del total.</span>
              </p>
              <button type="button" onClick={limpiar} aria-label="Soltar la cita" className="rounded-md p-1 text-suave hover:bg-white hover:text-texto"><X className="size-4" aria-hidden /></button>
            </div>
          )}

          <Card>
            <CardHeader titulo="Clienta" />
            <div className="p-4">
              <SelectorClienta valor={comprador} onCambiar={setComprador} equipo={equipo} fija={cita?.cliente} />
            </div>
          </Card>

          <Card>
            <CardHeader
              titulo="Servicios y productos"
              accion={(
                <div className="flex items-center gap-2">
                  {tabla && !cita && <button type="button" className="text-xs text-suave underline" onClick={limpiar}>Vaciar</button>}
                  <Button tamano="sm" onClick={() => setDlgItems(true)}><Plus className="size-4" aria-hidden />Agregar</Button>
                </div>
              )}
            />
            {servicios === null || productos === null ? (
              <div className="space-y-2 p-4"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
            ) : !tabla ? (
              <EmptyState icono={ShoppingCart} titulo="Aún no hay ítems" texto="Toca Agregar para elegir servicios y productos." accion={<Button variante="secundario" onClick={() => setDlgItems(true)}><Plus className="size-4" aria-hidden />Agregar</Button>} />
            ) : (
              <ul className="divide-y divide-borde">
                {lineas.map((l) => (
                  <li key={l.clave} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-3 text-sm sm:grid-cols-[1fr_11rem_auto_5.5rem_auto]">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{l.nombre}</p>
                      <p className="text-xs text-suave">{l.tipo === 'servicio' ? 'Servicio' : 'Producto'} · {soles(l.precio)} c/u{l.deCita && ' · de la cita'}</p>
                    </div>
                    {l.deCita ? (
                      <p className="order-last col-span-2 text-xs text-suave sm:order-none sm:col-span-1">Atiende {l.estilistaCita}</p>
                    ) : (
                      <select
                        aria-label={`${l.tipo === 'servicio' ? 'Quién atendió' : 'Quién vendió'}: ${l.nombre}`} value={l.estilistaId}
                        onChange={(e) => { cambiarLinea(l.clave, { estilistaId: e.target.value }); if (l.tipo === 'servicio') setUltimoEstilista(e.target.value); }}
                        className={cn('order-last col-span-2 h-9 min-w-0 rounded-lg border bg-campo px-2 text-xs sm:order-none sm:col-span-1', l.tipo === 'servicio' && !l.estilistaId ? 'border-aviso-700' : 'border-borde')}
                      >
                        <option value="">{l.tipo === 'servicio' ? 'Atendió…' : 'Vendió (opcional)'}</option>
                        {equipo.map((p) => <option key={p.id} value={p.id}>{p.alias ?? p.nombre}</option>)}
                      </select>
                    )}
                    <div className="flex items-center gap-1">
                      {l.deCita ? <span className="w-6 text-center font-semibold tabular-nums">1</span> : (
                        <>
                          <button type="button" aria-label={`Quitar uno de ${l.nombre}`} className="rounded-md border border-borde p-1 hover:bg-fondo" onClick={() => cantidad(l, -1)}>{l.cantidad === 1 ? <Trash2 className="size-3.5" aria-hidden /> : <ChevronDown className="size-3.5" aria-hidden />}</button>
                          <span className="w-6 text-center font-semibold tabular-nums">{l.cantidad}</span>
                          <button type="button" aria-label={`Agregar uno de ${l.nombre}`} disabled={l.cantidad >= l.maximo} className="rounded-md border border-borde p-1 hover:bg-fondo disabled:opacity-40" onClick={() => cantidad(l, 1)}><Plus className="size-3.5" aria-hidden /></button>
                        </>
                      )}
                    </div>
                    <p className="text-right font-semibold tabular-nums">{soles(l.precio * l.cantidad)}</p>
                    {!l.deCita && <button type="button" aria-label={`Quitar ${l.nombre}`} className="hidden rounded-md p-1.5 text-suave hover:bg-fondo hover:text-texto sm:block" onClick={() => setLineas((p) => p.filter((x) => x.clave !== l.clave))}><X className="size-4" aria-hidden /></button>}
                    {l.deCita && <span className="hidden sm:block" />}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <details className="vidrio group rounded-tarjeta">
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3.5 text-sm font-semibold">
              Notas de la venta{notas && <span className="text-xs font-normal text-suave">con nota</span>}<ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="px-5 pb-4">
              <textarea
                aria-label="Notas" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={300} rows={3} placeholder="Observaciones (opcional)"
                className="w-full rounded-xl border border-borde bg-campo p-3 text-sm"
              />
            </div>
          </details>
        </div>

        <Card className="flex flex-col self-start lg:sticky lg:top-20">
          <CardHeader titulo="Totales" />
          <dl className="space-y-2.5 p-4 text-sm">
            <div className="flex justify-between"><dt className="text-suave">Subtotal</dt><dd className="tabular-nums">{soles(totales.subtotal)}</dd></div>
            <div className="flex items-center justify-between gap-2">
              <dt><button type="button" onClick={() => setDlgDescuento(true)} disabled={totales.subtotal <= 0} className="inline-flex items-center gap-1.5 font-semibold text-marino-700 hover:underline disabled:text-suave"><Percent className="size-4" aria-hidden />Descuento</button></dt>
              <dd className="tabular-nums">{totales.descuentoMonto > 0 ? `− ${soles(totales.descuentoMonto)}${descuento?.tipo === 'porcentaje' ? ` (${descuento.valor}%)` : ''}` : '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt><button type="button" onClick={() => setDlgPropinas(true)} className="inline-flex items-center gap-1.5 font-semibold text-marino-700 hover:underline"><Wallet className="size-4" aria-hidden />Propina</button></dt>
              <dd className="tabular-nums">{totales.totalPropinas > 0 ? soles(totales.totalPropinas) : '—'}</dd>
            </div>
            <div className="flex items-baseline justify-between border-t border-borde pt-3">
              <dt className="text-base font-semibold">Total</dt>
              <dd className="font-serif text-3xl tabular-nums text-marino-800">{soles(totales.total)}</dd>
            </div>
            {adelanto > 0 && (
              <>
                <div className="flex justify-between"><dt className="text-suave">Adelanto en línea</dt><dd className="tabular-nums text-ok-700">− {soles(Math.min(adelanto, totales.total))}</dd></div>
                <div className="flex justify-between font-semibold"><dt>Saldo a cobrar</dt><dd className="tabular-nums">{soles(totales.aPagar)}</dd></div>
              </>
            )}
          </dl>
          <div className="space-y-3 border-t border-borde p-4">
            <button
              type="button" onClick={() => setDlgPagos(true)} disabled={totales.aPagar <= 0}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-borde-fuerte bg-campo px-3.5 py-2.5 text-left text-sm hover:bg-campo-foco disabled:opacity-60"
            >
              <span className="min-w-0"><span className="block text-xs text-suave">Forma de pago</span><span className="block truncate font-medium">{resumenPago}</span></span>
              {totales.aPagar > 0 && resumen.suma > 0 && (
                <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold', resumen.estado === 'cuadra' ? 'bg-ok-50 text-ok-700' : resumen.estado === 'falta' ? 'bg-aviso-50 text-aviso-700' : 'bg-error-50 text-error-700')}>
                  {resumen.estado === 'cuadra' ? 'Cuadra' : resumen.estado === 'falta' ? 'Falta' : 'Sobra'}
                </span>
              )}
            </button>
            <Button tamano="lg" className="w-full" cargando={enviando} disabled={!tabla} onClick={finalizar}><Receipt className="size-5" aria-hidden />Finalizar venta</Button>
            {!cita && (
              <Button variante="secundario" className="w-full" disabled={!tabla || enviando} onClick={cobrarConQr}><Smartphone className="size-4" aria-hidden />Cobrar con QR de pasarela</Button>
            )}
          </div>
        </Card>
      </div>

      <DialogoItems abierto={dlgItems} onCerrar={() => setDlgItems(false)} servicios={servicios} productos={productos} onAgregar={agregar} />
      <DialogoPagos
        abierto={dlgPagos} onCerrar={() => setDlgPagos(false)} aPagar={totales.aPagar} valor={forma} onAceptar={setForma}
        puntosEnSoles={puntosEnSoles} permitirPuntos={!!clientaElegida || !!cita} equipo={equipo}
      />
      <DialogoPropinas abierto={dlgPropinas} onCerrar={() => setDlgPropinas(false)} valor={propinas} equipo={equipo} onAceptar={setPropinas} />
      <DialogoDescuento abierto={dlgDescuento} onCerrar={() => setDlgDescuento(false)} valor={descuento} subtotal={totales.subtotal} onAceptar={setDescuento} />
      <AtenderCita abierto={escaneando} onCerrar={() => setEscaneando(false)} onConfirmar={(a: AtencionPorCodigo) => { setEscaneando(false); void cargarCita(a.cita.id, diaDe(a.cita.inicio)); }} />
      <CobroQr ventaId={cobroVenta} onCerrar={() => { if (cobroVenta) toast('La venta quedó pendiente: cóbrala desde el historial.'); setCobroVenta(null); }} onPagado={alPagarConQr} />
      <DialogoTicket venta={recibo} onCerrar={() => setRecibo(null)} />
    </>
  );
}

export default function PaginaVentas() {
  return (
    <Suspense fallback={<Skeleton className="h-40" />}>
      <Ventas />
    </Suspense>
  );
}
