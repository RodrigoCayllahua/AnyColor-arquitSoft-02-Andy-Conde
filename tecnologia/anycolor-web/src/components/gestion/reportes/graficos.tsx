'use client';
// Gráficos de los reportes (recharts, en azul suave).
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fechaDeDia, soles } from '@/lib/api';

const AZUL = '#6f95d9';
const EJE = { fontSize: 11, fill: '#5b6b85' };

const diaCorto = (f: string) => fechaDeDia(f.slice(0, 10), { day: '2-digit', month: 'short' }).replace('.', '');

/** Barras por día (ingresos o producción). */
export function GraficoDias({ datos, etiqueta = 'Ingresos' }: { datos: { fecha: string; valor: number }[]; etiqueta?: string }) {
  return (
    <div className="h-56 w-full" role="img" aria-label={`${etiqueta} por día`}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={datos} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="rgb(15 27 51 / 0.08)" />
          <XAxis dataKey="fecha" tickFormatter={diaCorto} tick={EJE} tickLine={false} axisLine={false} minTickGap={16} />
          <YAxis tick={EJE} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => `${v}`} />
          <Tooltip
            cursor={{ fill: 'rgb(111 149 217 / 0.12)' }}
            labelFormatter={(f) => diaCorto(String(f))}
            formatter={(v) => [soles(Number(v)), etiqueta]}
            contentStyle={{ borderRadius: 12, border: '1px solid rgb(15 27 51 / 0.1)', fontSize: 12 }}
          />
          <Bar dataKey="valor" fill={AZUL} radius={[6, 6, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Barras horizontales por categoría (método de pago, sede...). */
export function GraficoCategorias({ datos, etiqueta = 'Monto' }: { datos: { nombre: string; valor: number }[]; etiqueta?: string }) {
  const alto = Math.max(140, datos.length * 34 + 20);
  return (
    <div className="w-full" style={{ height: alto }} role="img" aria-label={`${etiqueta} por categoría`}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={datos} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="nombre" tick={{ ...EJE, fill: '#0f1b33' }} tickLine={false} axisLine={false} width={96} />
          <Tooltip cursor={{ fill: 'rgb(111 149 217 / 0.12)' }} formatter={(v) => [soles(Number(v)), etiqueta]} contentStyle={{ borderRadius: 12, border: '1px solid rgb(15 27 51 / 0.1)', fontSize: 12 }} />
          <Bar dataKey="valor" fill={AZUL} radius={[0, 6, 6, 0]} barSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
