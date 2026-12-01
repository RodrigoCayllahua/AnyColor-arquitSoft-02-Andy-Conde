'use client';
// Reportes por secciones: administración, producción por estilista, horas extra y mi reporte.
import { Download, FileBarChart, Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Cifra, descargarCsv, horasTexto, Pestanas, rangoDelMes, useEquipo } from '@/components/gestion/comunes';
import { useGestion } from '@/components/gestion/contexto';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { PanelHorasExtra } from '@/components/gestion/horas-extra';
import { GraficoCategorias, GraficoDias } from '@/components/gestion/reportes/graficos';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { fechaDeDia, hoyEnLima, soles } from '@/lib/api';
import { gestion, nombreMetodo, type MiReporte, type ProduccionPersona, type Ranking, type ReporteAdmin, type ReporteProduccion } from '@/lib/api-gestion';
import { cn } from '@/lib/cn';

type Seccion = 'admin' | 'produccion' | 'extra' | 'mio';
const clasesCampo = 'h-10 w-full rounded-lg border border-borde bg-campo px-2.5 text-sm text-texto';
const nombrePersona = (p: { alias: string | null; nombre: string }) => (p.alias ?? p.nombre).toUpperCase();
const montoDe = (r: Ranking) => r.monto ?? r.ingresos ?? 0;

function Cargando() {
  return <div className="space-y-3"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Skeleton className="h-20" /><Skeleton className="h-20" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div><Skeleton className="h-60" /></div>;
}

function ListaTop({ titulo, filas, unidad }: { titulo: string; filas: Ranking[]; unidad: string }) {
  const max = Math.max(1, ...filas.map(montoDe));
  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader titulo={titulo} />
      {filas.length === 0 ? <p className="p-5 text-sm text-suave">Sin datos en el rango.</p> : (
        <ol className="space-y-2.5 p-4">
          {filas.slice(0, 6).map((r, i) => (
            <li key={`${r.nombre}-${i}`} className="text-sm">
              <div className="flex min-w-0 justify-between gap-3"><span className="min-w-0 truncate font-medium">{i + 1}. {r.nombre}</span><span className="shrink-0 tabular-nums">{soles(montoDe(r))}{r.cantidad !== undefined && <span className="text-xs text-suave"> · {r.cantidad} {unidad}</span>}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-marino-50"><div className="h-full rounded-full bg-[#6f95d9]" style={{ width: `${(montoDe(r) / max) * 100}%` }} /></div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function ReporteAdminPanel({ datos }: { datos: ReporteAdmin }) {
  const metodos = Object.entries(datos.porMetodo).filter(([, v]) => v > 0).map(([m, v]) => ({ nombre: nombreMetodo(m), valor: v })).sort((a, b) => b.valor - a.valor);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra titulo="Ingresos" valor={soles(datos.ingresos)} nota={`${datos.ventas.finalizadas} ventas`} />
        <Cifra titulo="Ticket promedio" valor={soles(datos.ticketPromedio)} />
        <Cifra titulo="Descuentos" valor={soles(datos.descuentos)} />
        <Cifra titulo="Propinas" valor={soles(datos.propinas)} nota={`${datos.ventas.anuladas} anuladas · ${datos.ventas.pendientes} pendientes`} />
      </div>
      <Card>
        <CardHeader titulo="Ingresos por día" />
        <div className="p-4">{datos.porDia.length === 0 ? <p className="py-8 text-center text-sm text-suave">Sin ventas en el rango.</p> : <GraficoDias datos={datos.porDia.map((d) => ({ fecha: d.fecha, valor: d.ingresos }))} />}</div>
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader titulo="Ingresos por método de pago" />
          <div className="p-4">{metodos.length === 0 ? <p className="py-6 text-center text-sm text-suave">Sin datos.</p> : <GraficoCategorias datos={metodos} />}</div>
        </Card>
        <Card>
          <CardHeader titulo="Ingresos por sede" />
          {datos.porSede.length === 0 ? <p className="p-5 text-sm text-suave">Sin datos.</p> : (
            <ul className="divide-y divide-borde">
              {datos.porSede.map((s) => (
                <li key={s.sedeId} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span className="font-medium">{s.sede}</span><span className="tabular-nums"><b>{soles(s.ingresos)}</b> <span className="text-xs text-suave">· {s.ventas} ventas</span></span></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ListaTop titulo="Servicios más vendidos" filas={datos.topServicios} unidad="u." />
        <ListaTop titulo="Productos más vendidos" filas={datos.topProductos} unidad="u." />
        <ListaTop titulo="Estilistas con más producción" filas={datos.topEstilistas} unidad="serv." />
      </div>
    </div>
  );
}

function DetallePersona({ p, onCerrar }: { p: ProduccionPersona | null; onCerrar: () => void }) {
  return (
    <Dialog abierto={!!p} onCerrar={onCerrar} titulo={p ? `Producción de ${nombrePersona(p)}` : 'Producción'} ancho="w-[40rem]">
      {p && (
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Cifra titulo="Servicios" valor={soles(p.servicios.monto)} nota={`${p.servicios.cantidad} realizados`} />
            <Cifra titulo="Productos" valor={soles(p.productos.monto)} nota={`${p.productos.unidades} unidades`} />
            <Cifra titulo="Comisión" valor={soles(p.comisionTotal)} nota={`${p.porcentajeComision}% serv. · ${p.porcentajeComisionProductos}% prod.`} />
            <Cifra titulo="Propinas" valor={soles(p.propinas)} />
          </div>
          {p.porDia.length > 0 && <GraficoDias datos={p.porDia.map((d) => ({ fecha: d.fecha, valor: d.monto }))} etiqueta="Producción" />}
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-suave">Por servicio</h3>
            {p.porServicio.length === 0 ? <p className="text-suave">Sin servicios en el rango.</p> : (
              <ul className="divide-y divide-borde rounded-xl border border-borde">
                {p.porServicio.map((s) => <li key={s.nombre} className="flex justify-between gap-3 px-3 py-2"><span className="min-w-0 truncate">{s.nombre} <span className="text-suave">× {s.cantidad}</span></span><span className="font-semibold tabular-nums">{soles(s.monto)}</span></li>)}
              </ul>
            )}
          </section>
        </div>
      )}
    </Dialog>
  );
}

function ProduccionPanel({ datos }: { datos: ReporteProduccion }) {
  const [detalle, setDetalle] = useState<ProduccionPersona | null>(null);
  const columnas: Columna<ProduccionPersona>[] = [
    { clave: 'per', titulo: 'Estilista', principal: true, render: (p) => <button type="button" onClick={() => setDetalle(p)} className="font-semibold hover:underline">{nombrePersona(p)}<span className="ml-2 text-xs font-normal text-suave">{p.sede}</span></button> },
    { clave: 'sv', titulo: 'Servicios', alinear: 'der', render: (p) => <span className="tabular-nums">{p.servicios.cantidad} · {soles(p.servicios.monto)}</span> },
    { clave: 'pr', titulo: 'Productos', alinear: 'der', render: (p) => <span className="tabular-nums">{p.productos.unidades} · {soles(p.productos.monto)}</span> },
    { clave: 'prod', titulo: 'Producción', alinear: 'der', render: (p) => <span className="font-semibold tabular-nums">{soles(p.produccion)}</span> },
    { clave: 'cs', titulo: 'Comisión serv.', alinear: 'der', render: (p) => <span className="tabular-nums">{soles(p.comisionServicios)} <span className="text-xs text-suave">({p.porcentajeComision}%)</span></span> },
    { clave: 'cp', titulo: 'Comisión prod.', alinear: 'der', render: (p) => <span className="tabular-nums">{soles(p.comisionProductos)} <span className="text-xs text-suave">({p.porcentajeComisionProductos}%)</span></span> },
    { clave: 'ct', titulo: 'Comisión total', alinear: 'der', render: (p) => <span className="font-semibold tabular-nums text-marino-700">{soles(p.comisionTotal)}</span> },
    { clave: 'pp', titulo: 'Propinas', alinear: 'der', render: (p) => <span className="tabular-nums">{soles(p.propinas)}</span> },
  ];
  const grafico = datos.personal.map((p) => ({ nombre: nombrePersona(p), valor: p.produccion })).sort((a, b) => b.valor - a.valor);

  function exportar() {
    descargarCsv(`produccion-${datos.desde}-${datos.hasta}.csv`, [
      ['Estilista', 'Sede', 'Servicios (cant.)', 'Servicios (S/)', 'Productos (unid.)', 'Productos (S/)', 'Producción', 'Comisión servicios', 'Comisión productos', 'Comisión total', 'Propinas'],
      ...datos.personal.map((p) => [nombrePersona(p), p.sede ?? '', p.servicios.cantidad, p.servicios.monto, p.productos.unidades, p.productos.monto, p.produccion, p.comisionServicios, p.comisionProductos, p.comisionTotal, p.propinas]),
    ]);
  }

  return (
    <div className="space-y-4">
      <div className="no-imprime flex flex-wrap justify-end gap-2">
        <Button variante="secundario" onClick={exportar} disabled={datos.personal.length === 0}><Download className="size-4" aria-hidden />Exportar CSV</Button>
        <Button variante="secundario" onClick={() => window.print()}><Printer className="size-4" aria-hidden />Imprimir</Button>
      </div>
      <div className="imprime-solo space-y-4">
        <p className="hidden text-sm print:block">Reporte de producción · {datos.desde} al {datos.hasta}</p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Cifra titulo="Producción" valor={soles(datos.totales.produccion)} />
          <Cifra titulo="Servicios" valor={soles(datos.totales.servicios)} />
          <Cifra titulo="Productos" valor={soles(datos.totales.productos)} />
          <Cifra titulo="Comisiones" valor={soles(datos.totales.comision)} />
          <Cifra titulo="Propinas" valor={soles(datos.totales.propinas)} />
        </div>
        {grafico.length > 0 && <Card><CardHeader titulo="Producción por estilista" /><div className="p-4"><GraficoCategorias datos={grafico} etiqueta="Producción" /></div></Card>}
        <Card className="overflow-hidden">
          {datos.personal.length === 0 ? <EmptyState icono={FileBarChart} titulo="Sin producción en el rango" texto="Cambia las fechas o la sede." /> : <DataTable columnas={columnas} filas={datos.personal} clave={(p) => p.personalId} />}
        </Card>
      </div>
      <DetallePersona p={detalle} onCerrar={() => setDetalle(null)} />
    </div>
  );
}

function MiReportePanel({ datos }: { datos: MiReporte }) {
  const p = datos.produccion;
  const metodos = datos.caja ? Object.entries(datos.caja.porMetodo).filter(([, v]) => v > 0).map(([m, v]) => ({ nombre: nombreMetodo(m), valor: v })) : [];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra titulo="Mi producción" valor={soles(p.produccion)} nota={`${p.servicios.cantidad} servicios · ${p.productos.unidades} productos`} />
        <Cifra titulo="Mi comisión" valor={soles(p.comisionTotal)} nota={`${p.porcentajeComision}% serv. · ${p.porcentajeComisionProductos}% prod.`} />
        <Cifra titulo="Propinas" valor={soles(p.propinas)} />
        <Cifra titulo="Servicios" valor={soles(p.servicios.monto)} nota={`Productos ${soles(p.productos.monto)}`} />
      </div>
      {p.porDia.length > 0 && <Card><CardHeader titulo="Mi producción por día" /><div className="p-4"><GraficoDias datos={p.porDia.map((d) => ({ fecha: d.fecha, valor: d.monto }))} etiqueta="Producción" /></div></Card>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader titulo="Mi asistencia" />
          <dl className="grid grid-cols-2 gap-3 p-4 text-sm">
            <div><dt className="text-xs text-suave">Días asistidos</dt><dd className="font-serif text-2xl tabular-nums">{datos.asistencia.diasAsistidos}</dd></div>
            <div><dt className="text-xs text-suave">Tardanzas</dt><dd className="font-serif text-2xl tabular-nums">{datos.asistencia.tardanzas}<span className="text-xs text-suave"> ({datos.asistencia.tardanzasMayores} mayores)</span></dd></div>
            <div><dt className="text-xs text-suave">Horas extra</dt><dd className="font-serif text-2xl tabular-nums">{horasTexto(datos.asistencia.horasExtra)}</dd></div>
            <div><dt className="text-xs text-suave">Saldo de horas</dt><dd className={cn('font-serif text-2xl tabular-nums', datos.asistencia.saldoHoras < 0 && 'text-error-700')}>{horasTexto(datos.asistencia.saldoHoras)}</dd></div>
          </dl>
        </Card>
        <Card>
          <CardHeader titulo="Mis servicios" />
          {p.porServicio.length === 0 ? <p className="p-5 text-sm text-suave">Sin servicios en el rango.</p> : (
            <ul className="max-h-64 divide-y divide-borde overflow-y-auto">
              {p.porServicio.map((s) => <li key={s.nombre} className="flex justify-between gap-3 px-5 py-2.5 text-sm"><span className="min-w-0 truncate">{s.nombre} <span className="text-suave">× {s.cantidad}</span></span><span className="font-semibold tabular-nums">{soles(s.monto)}</span></li>)}
            </ul>
          )}
        </Card>
      </div>
      {datos.caja && (
        <Card>
          <CardHeader titulo="Mi caja" />
          <div className="grid gap-4 p-4 lg:grid-cols-[18rem_1fr]">
            <div className="grid grid-cols-3 gap-3 lg:grid-cols-1">
              <Cifra titulo="Cobrado" valor={soles(datos.caja.total)} />
              <Cifra titulo="Ventas" valor={datos.caja.ventas} />
              <Cifra titulo="Anuladas" valor={datos.caja.anuladas} />
            </div>
            {metodos.length > 0 ? <GraficoCategorias datos={metodos} etiqueta="Cobrado" /> : <p className="self-center text-sm text-suave">Sin cobros en el rango.</p>}
          </div>
        </Card>
      )}
    </div>
  );
}

export default function Reportes() {
  const { sesion, sedeId } = useGestion();
  const esAdmin = sesion.usuario.rol === 'ADMIN_SEDE' || sesion.usuario.rol === 'SUPER_ADMIN';
  const equipo = useEquipo();
  const [seccion, setSeccion] = useState<Seccion>(esAdmin ? 'admin' : 'mio');
  const [rango, setRango] = useState(rangoDelMes);
  const [periodo, setPeriodo] = useState(() => hoyEnLima().slice(0, 7));
  const [personal, setPersonal] = useState('');
  const [admin, setAdmin] = useState<ReporteAdmin | null>(null);
  const [produccion, setProduccion] = useState<ReporteProduccion | null>(null);
  const [mio, setMio] = useState<MiReporte | null>(null);
  const [error, setError] = useState('');
  const sede = sedeId || undefined;

  useEffect(() => {
    if (seccion === 'extra') return;
    let vivo = true;
    setError('');
    const ok = <T,>(set: (d: T) => void) => (d: T) => { if (vivo) set(d); };
    const mal = (e: Error) => { if (vivo) setError(e.message); };
    if (seccion === 'admin') { setAdmin(null); gestion.reporteAdmin({ ...rango, sedeId: sede }).then(ok(setAdmin)).catch(mal); }
    if (seccion === 'produccion') { setProduccion(null); gestion.reporteProduccion({ ...rango, sedeId: sede, personal: personal || undefined }).then(ok(setProduccion)).catch(mal); }
    if (seccion === 'mio') { setMio(null); gestion.miReporte(rango).then(ok(setMio)).catch(mal); }
    return () => { vivo = false; };
  }, [seccion, rango, sede, personal]);

  const opciones = useMemo(() => [
    ...(esAdmin ? [{ valor: 'admin' as const, texto: 'Reporte admin' }, { valor: 'produccion' as const, texto: 'Producción' }, { valor: 'extra' as const, texto: 'Horas extra' }] : []),
    { valor: 'mio' as const, texto: 'Mi reporte' },
  ], [esAdmin]);
  const hoy = hoyEnLima();

  return (
    <>
      <EncabezadoPagina titulo="Reportes" descripcion={esAdmin ? 'Ingresos, producción y horas del equipo.' : 'Tu producción y tu asistencia.'} />
      <Pestanas className="mb-4" etiqueta="Sección del reporte" valor={seccion} onCambiar={setSeccion} opciones={opciones} />
      {error && <AvisoError texto={error} />}

      <Card className="no-imprime mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {seccion === 'extra' ? (
            <label className="block text-xs font-medium text-suave">Periodo<input type="month" value={periodo} max={hoy.slice(0, 7)} onChange={(e) => e.target.value && setPeriodo(e.target.value)} className={cn(clasesCampo, 'mt-1')} /></label>
          ) : (
            <>
              <label className="block text-xs font-medium text-suave">Desde<input type="date" value={rango.desde} max={rango.hasta} onChange={(e) => e.target.value && setRango({ ...rango, desde: e.target.value })} className={cn(clasesCampo, 'mt-1')} /></label>
              <label className="block text-xs font-medium text-suave">Hasta<input type="date" value={rango.hasta} min={rango.desde} max={hoy} onChange={(e) => e.target.value && setRango({ ...rango, hasta: e.target.value })} className={cn(clasesCampo, 'mt-1')} /></label>
            </>
          )}
          {(seccion === 'produccion' || seccion === 'extra') && (
            <label className="block text-xs font-medium text-suave">Persona
              <select value={personal} onChange={(e) => setPersonal(e.target.value)} className={cn(clasesCampo, 'mt-1')}>
                <option value="">Todas</option>{equipo.map((p) => <option key={p.id} value={p.id}>{p.alias ?? p.nombre}</option>)}
              </select>
            </label>
          )}
        </div>
        {seccion !== 'extra' && <p className="mt-2 text-xs text-suave">Del {fechaDeDia(rango.desde, { day: 'numeric', month: 'long' })} al {fechaDeDia(rango.hasta, { day: 'numeric', month: 'long', year: 'numeric' })}. Solo ventas finalizadas.</p>}
      </Card>

      {seccion === 'admin' && (admin ? <ReporteAdminPanel datos={admin} /> : !error && <Cargando />)}
      {seccion === 'produccion' && (produccion ? <ProduccionPanel datos={produccion} /> : !error && <Cargando />)}
      {seccion === 'extra' && <PanelHorasExtra periodo={periodo} sedeId={sede} personal={personal || undefined} alFallar={setError} />}
      {seccion === 'mio' && (mio ? <MiReportePanel datos={mio} /> : !error && <Cargando />)}
    </>
  );
}
