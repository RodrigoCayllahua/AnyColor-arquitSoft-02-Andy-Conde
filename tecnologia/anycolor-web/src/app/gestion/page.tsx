'use client';
// Dashboard: cómo va el día, quién atiende, qué falta reponer y cómo se mueven los ingresos.
import { ArrowDownRight, ArrowUpRight, BarChart3, MapPin, Minus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { AvisoError } from '@/components/gestion/encabezado-pagina';
import { useGestion } from '@/components/gestion/contexto';
import { AlertasStock, LineaDelDia, Ocupacion, ResumenEstados } from '@/components/gestion/panel';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  api, fechaDeDia, hoyEnLima, soles,
  type CitaVista, type ItemInventario, type ResumenGestion,
} from '@/lib/api';
import { cn } from '@/lib/cn';

function saludo(fecha: Date) {
  const h = Number(new Intl.DateTimeFormat('es-PE', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Lima' }).format(fecha));
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

function Variacion({ hoy, ayer }: { hoy: number; ayer: number | undefined }) {
  if (!ayer) return <span className="text-sm text-marino-200">Sin ventas ayer para comparar</span>;
  const pct = Math.round(((hoy - ayer) / ayer) * 100);
  const Icono = pct > 0 ? ArrowUpRight : pct < 0 ? ArrowDownRight : Minus;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-suave">
      <span className={cn('inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums', pct >= 0 ? 'bg-emerald-300/20 text-emerald-200' : 'bg-carmesi-600/30 text-[#ffc0c8]')}>
        <Icono className="size-3.5" aria-hidden />{Math.abs(pct)}%
      </span>
      frente a ayer ({soles(ayer)})
    </span>
  );
}

function Mini({ titulo, valor, nota, alerta, href }: { titulo: string; valor: string; nota?: string; alerta?: boolean; href: string }) {
  return (
    <Link href={href} className="vidrio block rounded-tarjeta p-4 transition-[transform,border-color] duration-200 ease-[var(--ease-out)] hover:-translate-y-1 hover:border-white/25 motion-reduce:hover:translate-y-0">
      <p className="text-xs font-semibold uppercase tracking-wider text-suave">{titulo}</p>
      <p className={cn('mt-1 font-serif text-3xl font-semibold tabular-nums', alerta ? 'text-carmesi-700' : 'text-marino-800')}>{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-suave">{nota}</p>}
    </Link>
  );
}

export default function Dashboard() {
  const { sesion, sedes, sedeId, setSedeId, esSuper } = useGestion();
  const [ahora] = useState(() => new Date());
  const [datos, setDatos] = useState<ResumenGestion | null>(null);
  const [agenda, setAgenda] = useState<CitaVista[] | null>(null);
  const [stock, setStock] = useState<ItemInventario[] | null>(null);
  const [errorStock, setErrorStock] = useState(false);
  const [error, setError] = useState('');

  const sedeNombre = sedes.find((s) => s.id === sedeId)?.nombre;

  useEffect(() => {
    setDatos(null); setAgenda(null); setStock(null); setError(''); setErrorStock(false);
    const hoy = hoyEnLima();
    api.resumen(hoy, sedeId || undefined).then(setDatos).catch((e) => setError(e.message));
    api.agenda(hoy).then(setAgenda).catch(() => setAgenda([]));
    api.inventario(sedeId || undefined).then(setStock).catch(() => { setStock([]); setErrorStock(true); });
  }, [sedeId]);

  // La API de agenda no filtra por sede; si el superadministrador eligió una, se filtra aquí
  const citasDia = useMemo(
    () => agenda && (esSuper && sedeNombre ? agenda.filter((c) => c.sede === sedeNombre) : agenda),
    [agenda, esSuper, sedeNombre],
  );
  const dias = datos?.ingresos7Dias.map((d) => ({ dia: fechaDeDia(d.fecha, { weekday: 'short' }), total: d.total })) ?? [];
  const ayer = datos?.ingresos7Dias.find((d) => d.fecha === hoyEnLima(-1))?.total;
  const maxTop = Math.max(1, ...(datos?.serviciosTop.map((s) => s.cantidad) ?? [1]));
  const esDomingo = new Date(`${hoyEnLima()}T12:00:00Z`).getUTCDay() === 0;
  const primerNombre = sesion.usuario.nombre.split(' ')[0];

  return (
    <>
      <header className="mb-6">
        <p className="text-sm text-suave first-letter:uppercase">{fechaDeDia(hoyEnLima(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className="mt-0.5 font-serif text-3xl font-semibold sm:text-4xl">{saludo(ahora)}, {primerNombre}</h1>
        {esSuper && sedes.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar por sede">
            {[{ id: '', nombre: 'Todas las sedes' }, ...sedes].map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={sedeId === s.id}
                onClick={() => setSedeId(s.id)}
                className={cn(
                  'presiona inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-medium',
                  sedeId === s.id ? 'border-carmesi-600 bg-carmesi-600 text-white' : 'border-borde bg-superficie text-suave hover:text-texto',
                )}
              >
                {s.id && <MapPin className="size-3.5" aria-hidden />}{s.nombre.replace(/^AnyColor\s+/i, '') || s.nombre}
              </button>
            ))}
          </div>
        )}
      </header>
      {error && <AvisoError texto={`No se pudo cargar el resumen: ${error}`} />}

      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <section className="vidrio relative overflow-hidden rounded-2xl p-5 sm:p-6" aria-label="Ingresos de hoy">
          <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-carmesi-600/25 blur-3xl" />
          {!datos ? <Skeleton className="h-64" /> : (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-marino-200">Ingresos de hoy</p>
              <p className="mt-1 font-serif text-5xl font-semibold tabular-nums sm:text-6xl">{soles(datos.ingresosHoy)}</p>
              <div className="mt-2"><Variacion hoy={datos.ingresosHoy} ayer={ayer} /></div>
              <p className="mt-1 text-sm text-marino-200">{soles(datos.pagosOnlineHoy)} llegaron por pagos en línea</p>
              {dias.length === 0 ? (
                <p className="mt-8 flex items-center gap-2 text-sm text-marino-200"><BarChart3 className="size-4" aria-hidden />Sin movimientos en la semana</p>
              ) : (
                <div className="mt-4 h-36 sm:h-44" role="img" aria-label={`Ingresos de los últimos 7 días: ${dias.map((d) => `${d.dia} ${soles(d.total)}`).join(', ')}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dias} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                      <defs>
                        <linearGradient id="relleno-ingresos" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#ff5a72" stopOpacity={0.45} />
                          <stop offset="100%" stopColor="#ff5a72" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="dia" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#b9c9e4' }} />
                      <Tooltip
                        cursor={{ stroke: '#ffffff', strokeOpacity: 0.3 }}
                        formatter={(v) => [soles(Number(v)), 'Ingresos']}
                        contentStyle={{ borderRadius: 10, border: '1px solid rgb(255 255 255 / 0.12)', background: '#18181c', color: '#f6f6f8', fontSize: 12, boxShadow: '0 8px 24px rgb(0 0 0 / 0.5)' }} itemStyle={{ color: '#f6f6f8' }}
                      />
                      <Area type="monotone" dataKey="total" stroke="#ff7a8d" strokeWidth={2} fill="url(#relleno-ingresos)" activeDot={{ r: 4, fill: '#fff', stroke: '#dc324a', strokeWidth: 2 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </>
          )}
        </section>

        <div className="grid grid-cols-3 gap-3 lg:grid-cols-1">
          {!datos ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-[6.5rem]" />) : (
            <>
              <Mini titulo="Citas hoy" valor={String(datos.citasHoy)} nota={`${datos.citasPorEstado.finalizada ?? 0} finalizadas`} href="/gestion/agenda" />
              <Mini titulo="Ventas hoy" valor={String(datos.ventasHoy)} nota="en caja" href="/gestion/ventas" />
              <Mini titulo="Stock bajo" valor={String(datos.productosBajoStock)} nota="por reponer" alerta={datos.productosBajoStock > 0} href="/gestion/inventario" />
            </>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader titulo="Hoy en el salón" accion={<Link href="/gestion/agenda" className="text-sm font-semibold text-marino-700 hover:underline">Abrir agenda</Link>} />
          {citasDia && <div className="pt-4"><ResumenEstados citas={citasDia} /></div>}
          <LineaDelDia citas={citasDia} />
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader titulo="Ocupación por estilista" />
            <Ocupacion citas={citasDia} nombres={datos?.estilistas.map((e) => e.nombre) ?? []} jornadaMin={esDomingo ? 420 : 600} />
          </Card>
          <Card className="overflow-hidden">
            <CardHeader titulo="Alertas de stock" />
            <AlertasStock items={stock} error={errorStock} />
          </Card>
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader titulo="Servicios más pedidos" />
        {!datos ? <div className="p-5"><Skeleton className="h-24" /></div> : datos.serviciosTop.length === 0 ? (
          <EmptyState icono={BarChart3} titulo="Aún no hay servicios registrados" />
        ) : (
          <ol className="grid gap-x-10 gap-y-3 p-5 md:grid-cols-2">
            {datos.serviciosTop.map((s, i) => (
              <li key={s.nombre} className="flex items-center gap-3 text-sm">
                <span className="w-5 font-serif text-lg font-semibold text-carmesi-700">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-3"><span className="truncate">{s.nombre}</span><span className="font-medium tabular-nums">{s.cantidad}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-marino-50">
                    <div className="h-full rounded-full bg-carmesi-600" style={{ width: `${(s.cantidad / maxTop) * 100}%` }} />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}
