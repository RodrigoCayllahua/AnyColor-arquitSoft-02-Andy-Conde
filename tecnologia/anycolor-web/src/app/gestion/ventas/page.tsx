'use client';
// Caja: arma el carrito con productos de la sede y servicios, cobra y muestra el recibo.
import { Banknote, CreditCard, Minus, Plus, QrCode, Receipt, Search, ShoppingCart, Smartphone, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useGestion } from '@/components/gestion/contexto';
import { AtenderCita } from '@/components/gestion/atender-cita';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import {
  api, fechaHora, hoyEnLima, soles,
  type AtencionPorCodigo, type ItemInventario, type ItemNuevaVenta, type MetodoPago, type Servicio, type Venta, type VentaDelDia,
} from '@/lib/api';
import { cn } from '@/lib/cn';

interface LineaCarrito {
  clave: string;
  tipo: 'producto' | 'servicio';
  id: string;
  nombre: string;
  precio: number;
  cantidad: number;
  maximo: number;
  /** Servicio de la cita con pago adelantado: se quita soltando la cita. */
  deCita?: boolean;
}

const METODOS: { valor: MetodoPago; texto: string; icono: typeof Banknote }[] = [
  { valor: 'efectivo', texto: 'Efectivo', icono: Banknote },
  { valor: 'tarjeta', texto: 'Tarjeta', icono: CreditCard },
  { valor: 'yape', texto: 'Yape', icono: Smartphone },
];

export default function Ventas() {
  const { sedeId, esSuper } = useGestion();
  const toast = useToast();
  const [productos, setProductos] = useState<ItemInventario[] | null>(null);
  const [servicios, setServicios] = useState<Servicio[] | null>(null);
  const [ventas, setVentas] = useState<VentaDelDia[] | null>(null);
  const [error, setError] = useState('');
  const [pestana, setPestana] = useState<'productos' | 'servicios'>('productos');
  const [busqueda, setBusqueda] = useState('');
  const [carrito, setCarrito] = useState<LineaCarrito[]>([]);
  const [metodo, setMetodo] = useState<MetodoPago>('efectivo');
  const [cobrando, setCobrando] = useState(false);
  const [recibo, setRecibo] = useState<Venta | null>(null);
  const [escaneando, setEscaneando] = useState(false);
  const [atencion, setAtencion] = useState<AtencionPorCodigo | null>(null);

  const cargarVentas = useCallback(() => {
    api.ventas(hoyEnLima()).then(setVentas).catch(() => setVentas([]));
  }, []);
  const cargarInventario = useCallback(() => {
    api.inventario(sedeId || undefined).then(setProductos).catch((e) => { setError(e.message); setProductos([]); });
  }, [sedeId]);

  useEffect(() => {
    api.servicios().then(setServicios).catch((e) => { setError(e.message); setServicios([]); });
    cargarVentas();
  }, [cargarVentas]);
  useEffect(cargarInventario, [cargarInventario]);

  const total = carrito.reduce((t, l) => t + l.precio * l.cantidad, 0);
  const adelanto = atencion ? Math.min(total, Number(atencion.pago.monto)) : 0;
  const saldo = Math.max(0, total - adelanto);
  const texto = busqueda.trim().toLowerCase();
  const listaProductos = useMemo(
    () => (productos ?? []).filter((p) => p.nombre.toLowerCase().includes(texto) || p.categoria.toLowerCase().includes(texto)),
    [productos, texto],
  );
  const listaServicios = useMemo(
    () => (servicios ?? []).filter((s) => s.nombre.toLowerCase().includes(texto) || s.categoria.toLowerCase().includes(texto)),
    [servicios, texto],
  );

  function agregar(linea: Omit<LineaCarrito, 'cantidad' | 'clave'>) {
    const clave = `${linea.tipo}:${linea.id}`;
    setCarrito((c) => {
      const existente = c.find((l) => l.clave === clave);
      if (!existente) return [...c, { ...linea, clave, cantidad: 1 }];
      return c.map((l) => (l.clave === clave ? { ...l, cantidad: Math.min(l.maximo, l.cantidad + 1) } : l));
    });
  }
  const cambiarCantidad = (clave: string, delta: number) =>
    setCarrito((c) => c
      .map((l) => (l.clave === clave ? { ...l, cantidad: Math.min(l.maximo, l.cantidad + delta) } : l))
      .filter((l) => l.cantidad > 0));

  /** Precarga el servicio de la cita en el carrito; la cajera puede sumar servicios o productos extra. */
  function cargarCita(a: AtencionPorCodigo) {
    const servicio = (servicios ?? []).find((s) => s.id === a.cita.servicioId);
    setAtencion(a);
    setCarrito((c) => [
      { clave: 'servicio:' + a.cita.servicioId, tipo: 'servicio', id: a.cita.servicioId, nombre: a.cita.servicio, precio: servicio?.precio ?? Number(a.pago.monto), cantidad: 1, maximo: 1, deCita: true },
      ...c.filter((l) => l.clave !== 'servicio:' + a.cita.servicioId),
    ]);
    setEscaneando(false);
  }
  function soltarCita() {
    setCarrito((c) => c.filter((l) => !l.deCita));
    setAtencion(null);
  }

  async function cobrar() {
    setCobrando(true);
    setError('');
    const items: ItemNuevaVenta[] = carrito.map((l) =>
      l.tipo === 'producto'
        ? { tipo: 'producto', productoId: l.id, cantidad: l.cantidad }
        : { tipo: 'servicio', servicioId: l.id, cantidad: l.cantidad });
    try {
      const venta = await api.vender(items, metodo, atencion?.cita.id, esSuper ? (atencion?.cita.sedeId ?? sedeId) : undefined);
      setRecibo({ ...venta, adelanto: venta.adelanto ?? adelanto, saldo: venta.saldo ?? saldo });
      setCarrito([]);
      setAtencion(null);
      cargarVentas();
      cargarInventario();
    } catch (e) {
      toast((e as Error).message, 'error');
      if ((e as { estado?: number }).estado === 409) soltarCita();
    } finally {
      setCobrando(false);
    }
  }

  const columnas: Columna<VentaDelDia>[] = [
    { clave: 'hora', titulo: 'Hora', principal: true, render: (v) => <span className="tabular-nums">{fechaHora(v.fecha)}</span> },
    { clave: 'detalle', titulo: 'Detalle', render: (v) => v.items.map((i) => `${i.cantidad} × ${i.descripcion}`).join(', ') },
    { clave: 'metodo', titulo: 'Pago', render: (v) => <span className="capitalize">{v.metodoPago}</span> },
    { clave: 'cajero', titulo: 'Cajero', render: (v) => v.cajero },
    { clave: 'total', titulo: 'Total', alinear: 'der', render: (v) => <span className="font-semibold tabular-nums">{soles(v.total)}</span> },
  ];

  return (
    <>
      <EncabezadoPagina titulo="Ventas" descripcion={esSuper && !sedeId ? 'Elige una sede en el encabezado para cobrar' : 'Caja de la sede'} />
      <div className="mb-4">
        <Button variante="secundario" onClick={() => setEscaneando(true)}><QrCode className="size-4" aria-hidden />Atender cita con código</Button>
      </div>
      {error && <AvisoError texto={error} />}

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <Card>
          <div className="flex flex-wrap items-center gap-3 border-b border-borde p-3">
            <div role="tablist" aria-label="Tipo de ítem" className="flex rounded-lg bg-fondo p-1">
              {(['productos', 'servicios'] as const).map((p) => (
                <button
                  key={p}
                  role="tab"
                  aria-selected={pestana === p}
                  onClick={() => setPestana(p)}
                  className={cn('rounded-lg px-3 py-1.5 text-sm font-semibold capitalize', pestana === p ? 'bg-white/12 text-marino-800 shadow-tarjeta' : 'text-suave')}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="relative min-w-40 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-suave" aria-hidden />
              <input
                type="search"
                aria-label="Buscar"
                placeholder="Buscar por nombre o categoría"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="h-10 w-full rounded-lg border border-borde bg-superficie pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <div className="max-h-[26rem] overflow-y-auto p-3">
            {(pestana === 'productos' ? productos : servicios) === null ? (
              <div className="grid gap-2 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
            ) : pestana === 'productos' ? (
              listaProductos.length === 0 ? <EmptyState icono={Search} titulo="No hay productos para mostrar" texto="El inventario de esta sede está vacío o la búsqueda no coincide." /> : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {listaProductos.map((p) => (
                    <li key={p.productoId}>
                      <button
                        disabled={p.stock <= 0}
                        onClick={() => agregar({ tipo: 'producto', id: p.productoId, nombre: p.nombre, precio: p.precio, maximo: p.stock })}
                        className="presiona flex w-full items-center justify-between gap-2 rounded-lg border border-borde p-3 text-left text-sm hover:border-marino-200 hover:bg-fondo disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <span>
                          <span className="block font-medium">{p.nombre}</span>
                          <span className={cn('text-xs', p.bajo ? 'font-semibold text-rosa' : 'text-suave')}>
                            {p.stock <= 0 ? 'Sin stock' : `Stock: ${p.stock}`}
                          </span>
                        </span>
                        <span className="font-semibold tabular-nums text-marino-700">{soles(p.precio)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : listaServicios.length === 0 ? (
              <EmptyState icono={Search} titulo="No hay servicios para mostrar" />
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {listaServicios.map((s) => (
                  <li key={s.id}>
                    <button
                      onClick={() => agregar({ tipo: 'servicio', id: s.id, nombre: s.nombre, precio: s.precio, maximo: 99 })}
                      className="presiona flex w-full items-center justify-between gap-2 rounded-lg border border-borde p-3 text-left text-sm hover:border-marino-200 hover:bg-fondo"
                    >
                      <span>
                        <span className="block font-medium">{s.nombre}</span>
                        <span className="text-xs text-suave">{s.categoria} · {s.duracionMin} min</span>
                      </span>
                      <span className="font-semibold tabular-nums text-marino-700">{soles(s.precio)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card className="flex flex-col lg:sticky lg:top-20 lg:self-start">
          <CardHeader titulo="Carrito" accion={carrito.length > 0 && <button className="text-xs text-suave underline" onClick={() => { setCarrito([]); setAtencion(null); }}>Vaciar</button>} />
          {atencion && (
            <div className="mx-4 mt-3 flex items-start gap-2 rounded-xl bg-carmesi-50 p-3 text-xs">
              <QrCode className="mt-0.5 size-4 shrink-0 text-marino-700" aria-hidden />
              <p className="min-w-0 flex-1"><span className="block font-semibold text-texto">Cita de {atencion.cita.cliente}</span><span className="text-suave">Adelanto pagado en línea: {soles(Number(atencion.pago.monto))}</span></p>
              <button type="button" onClick={soltarCita} aria-label="Soltar la cita" className="rounded-md p-0.5 text-suave hover:text-texto"><X className="size-4" aria-hidden /></button>
            </div>
          )}
          {carrito.length === 0 ? (
            <EmptyState icono={ShoppingCart} titulo="El carrito está vacío" texto="Toca un producto o servicio para agregarlo." />
          ) : (
            <ul className="divide-y divide-borde">
              {carrito.map((l) => (
                <li key={l.clave} className="flex items-center gap-2 px-4 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{l.nombre}</p>
                    <p className="text-xs tabular-nums text-suave">{soles(l.precio)} c/u</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button aria-label={`Quitar uno de ${l.nombre}`} className="rounded-md border border-borde p-1 hover:bg-fondo" onClick={() => (l.deCita ? soltarCita() : cambiarCantidad(l.clave, -1))}>
                      {l.cantidad === 1 ? <Trash2 className="size-3.5" aria-hidden /> : <Minus className="size-3.5" aria-hidden />}
                    </button>
                    <span className="w-6 text-center font-semibold tabular-nums">{l.cantidad}</span>
                    <button aria-label={`Agregar uno de ${l.nombre}`} disabled={l.cantidad >= l.maximo} className="rounded-md border border-borde p-1 hover:bg-fondo disabled:opacity-40" onClick={() => cambiarCantidad(l.clave, 1)}>
                      <Plus className="size-3.5" aria-hidden />
                    </button>
                  </div>
                  <p className="w-20 text-right font-semibold tabular-nums">{soles(l.precio * l.cantidad)}</p>
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-borde p-4">
            <fieldset>
              <legend className="mb-2 text-xs font-semibold text-suave">Método de pago</legend>
              <div className="grid grid-cols-3 gap-2">
                {METODOS.map((m) => (
                  <label
                    key={m.valor}
                    className={cn(
                      'flex cursor-pointer flex-col items-center gap-1 rounded-lg border py-2 text-xs font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-marino-600',
                      metodo === m.valor ? 'border-marino-700 bg-marino-50 text-marino-700' : 'border-borde text-suave hover:bg-fondo',
                    )}
                  >
                    <input type="radio" name="metodo" value={m.valor} checked={metodo === m.valor} onChange={() => setMetodo(m.valor)} className="sr-only" />
                    <m.icono className="size-4" aria-hidden />{m.texto}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 flex items-baseline justify-between">
              <span className="text-sm text-suave">Total</span>
              <span className="text-2xl font-semibold tabular-nums text-marino-800">{soles(total)}</span>
            </div>
            {atencion && (
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-suave">Adelanto</dt><dd className="tabular-nums text-ok-700">− {soles(adelanto)}</dd></div>
                <div className="flex justify-between font-semibold"><dt>Saldo a cobrar</dt><dd className="tabular-nums">{soles(saldo)}</dd></div>
              </dl>
            )}
            <Button variante="primario" tamano="lg" className="mt-4 w-full" disabled={carrito.length === 0 || (esSuper && !sedeId)} cargando={cobrando} onClick={cobrar}>Cobrar</Button>
          </div>
        </Card>
      </div>

      <Card className="mt-4 overflow-hidden">
        <CardHeader titulo="Ventas de hoy" accion={ventas && <span className="text-sm font-semibold tabular-nums">{soles(ventas.reduce((t, v) => t + v.total, 0))}</span>} />
        {ventas === null ? <div className="p-4"><Skeleton className="h-20" /></div> : ventas.length === 0 ? (
          <EmptyState icono={Receipt} titulo="Aún no hay ventas hoy" />
        ) : (
          <DataTable columnas={columnas} filas={ventas} clave={(v) => v.id} />
        )}
      </Card>

      <AtenderCita abierto={escaneando} onCerrar={() => setEscaneando(false)} onConfirmar={cargarCita} />

      <Dialog abierto={!!recibo} onCerrar={() => setRecibo(null)} titulo="Recibo de venta">
        {recibo && (
          <div className="text-sm">
            <p className="text-xs text-suave">N.º {recibo.id.slice(0, 8)} · {fechaHora(recibo.fecha)}</p>
            <ul className="mt-3 divide-y divide-borde border-y border-borde">
              {recibo.items.map((i, n) => (
                <li key={n} className="flex justify-between gap-3 py-2">
                  <span>{i.cantidad} × {i.descripcion}</span>
                  <span className="tabular-nums">{soles(i.subtotal)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex justify-between text-base font-semibold"><span>Total</span><span className="tabular-nums">{soles(recibo.total)}</span></p>
            {!!recibo.adelanto && recibo.adelanto > 0 && (
              <>
                <p className="mt-1 flex justify-between text-suave"><span>Adelanto pagado en línea</span><span className="tabular-nums text-ok-700">− {soles(recibo.adelanto)}</span></p>
                <p className="mt-1 flex justify-between text-base font-semibold"><span>Saldo cobrado</span><span className="tabular-nums">{soles(recibo.saldo ?? Math.max(0, recibo.total - recibo.adelanto))}</span></p>
              </>
            )}
            <p className="mt-1 text-suave">Pagó con {recibo.metodoPago}</p>
            <Button variante="marino" className="mt-5 w-full" onClick={() => setRecibo(null)}>Listo</Button>
          </div>
        )}
      </Dialog>
    </>
  );
}
