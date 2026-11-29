'use client';
// Dashboard: indicadores del día, ingresos de la semana y citas por estado.
import { AlertTriangle, BarChart3, CalendarCheck, Receipt, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { useGestion } from '@/components/gestion/contexto';
import { nombreEstado } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { api, fechaDeDia, hoyEnLima, soles, type EstadoCita, type ResumenGestion } from '@/lib/api';

const COLOR_ESTADO: Record<EstadoCita, string> = {
  confirmada: '#2a4f87',
  pendiente: '#d99a1b',
  en_atencion: '#7e63c7',
  finalizada: '#2e9b62',
  cancelada: '#d4585a',
};

function Kpi({ icono: Icono, titulo, valor, nota, alerta }: {
  icono: typeof Wallet; titulo: string; valor: string; nota?: string; alerta?: boolean;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-suave">{titulo}</p>
        <span className={`flex size-8 items-center justify-center rounded-lg ${alerta ? 'bg-carmesi-50 text-carmesi-700' : 'bg-marino-50 text-marino-700'}`}>
          <Icono className="size-4" aria-hidden />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-suave">{nota}</p>}
    </Card>
  );
}

export default function Dashboard() {
  const { sedeId } = useGestion();
  const [datos, setDatos] = useState<ResumenGestion | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setDatos(null);
    setError('');
    api.resumen(hoyEnLima(), sedeId || undefined).then(setDatos).catch((e) => setError(e.message));
  }, [sedeId]);

  const estados = datos
    ? (Object.keys(COLOR_ESTADO) as EstadoCita[]).map((e) => ({ estado: e, nombre: nombreEstado(e), valor: datos.citasPorEstado[e] ?? 0 }))
    : [];
  const hayCitas = estados.some((e) => e.valor > 0);
  const dias = datos?.ingresos7Dias.map((d) => ({ dia: fechaDeDia(d.fecha, { weekday: 'short' }), total: d.total })) ?? [];
  const maxTop = Math.max(1, ...(datos?.serviciosTop.map((s) => s.cantidad) ?? [1]));

  return (
    <>
      <EncabezadoPagina titulo="Dashboard" descripcion="Resumen del día" />
      {error && <AvisoError texto={`No se pudo cargar el resumen: ${error}`} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {!datos ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[6.5rem]" />) : (
          <>
            <Kpi icono={CalendarCheck} titulo="Citas hoy" valor={String(datos.citasHoy)} />
            <Kpi icono={Wallet} titulo="Ingresos hoy" valor={soles(datos.ingresosHoy)} nota={`${soles(datos.pagosOnlineHoy)} por pagos en línea`} />
            <Kpi icono={Receipt} titulo="Ventas hoy" valor={String(datos.ventasHoy)} />
            <Kpi icono={AlertTriangle} titulo="Stock bajo" valor={String(datos.productosBajoStock)} nota="productos por reponer" alerta={datos.productosBajoStock > 0} />
          </>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader titulo="Ingresos de los últimos 7 días" />
          <div className="p-4">
            {!datos ? <Skeleton className="h-60" /> : dias.length === 0 ? (
              <EmptyState icono={BarChart3} titulo="Sin movimientos todavía" />
            ) : (
              <div className="h-60" role="img" aria-label={`Ingresos por día: ${dias.map((d) => `${d.dia} ${soles(d.total)}`).join(', ')}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dias} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
                    <XAxis dataKey="dia" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#5a6477' }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#5a6477' }} width={48} />
                    <Tooltip cursor={{ fill: '#eef2f9' }} formatter={(v) => [soles(Number(v)), 'Ingresos']} contentStyle={{ borderRadius: 8, border: '1px solid #e1e5ed', fontSize: 12 }} />
                    <Bar dataKey="total" fill="#1f3b66" radius={[6, 6, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader titulo="Citas por estado" />
          <div className="p-4">
            {!datos ? <Skeleton className="h-60" /> : !hayCitas ? (
              <EmptyState icono={CalendarCheck} titulo="No hay citas hoy" />
            ) : (
              <>
                <div className="relative h-40">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={estados.filter((e) => e.valor > 0)} dataKey="valor" nameKey="nombre" innerRadius="62%" outerRadius="95%" paddingAngle={2} stroke="none">
                        {estados.filter((e) => e.valor > 0).map((e) => <Cell key={e.estado} fill={COLOR_ESTADO[e.estado]} />)}
                      </Pie>
                      <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e1e5ed', fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-semibold tabular-nums">{datos.citasHoy}</span>
                    <span className="text-xs text-suave">citas</span>
                  </div>
                </div>
                <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
                  {estados.map((e) => (
                    <li key={e.estado} className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: COLOR_ESTADO[e.estado] }} />
                      <span className="text-suave">{e.nombre}</span>
                      <span className="ml-auto font-medium tabular-nums">{e.valor}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader titulo="Estilistas con citas hoy" />
          {!datos ? <div className="p-4"><Skeleton className="h-24" /></div> : datos.estilistas.length === 0 ? (
            <EmptyState icono={CalendarCheck} titulo="Sin estilistas con citas" />
          ) : (
            <ul className="divide-y divide-borde">
              {datos.estilistas.map((e) => (
                <li key={e.id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <span className="flex items-center gap-2.5">
                    <span className="flex size-8 items-center justify-center rounded-full bg-marino-50 text-xs font-semibold text-marino-700">{e.nombre.charAt(0)}</span>
                    {e.nombre}
                  </span>
                  <span className="font-medium tabular-nums">{e.citasHoy} {e.citasHoy === 1 ? 'cita' : 'citas'}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader titulo="Servicios más pedidos" />
          {!datos ? <div className="p-4"><Skeleton className="h-24" /></div> : datos.serviciosTop.length === 0 ? (
            <EmptyState icono={BarChart3} titulo="Aún no hay servicios registrados" />
          ) : (
            <ul className="space-y-3 p-5">
              {datos.serviciosTop.map((s) => (
                <li key={s.nombre} className="text-sm">
                  <div className="flex justify-between"><span>{s.nombre}</span><span className="font-medium tabular-nums">{s.cantidad}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-marino-50">
                    <div className="h-full rounded-full bg-carmesi-600" style={{ width: `${(s.cantidad / maxTop) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
