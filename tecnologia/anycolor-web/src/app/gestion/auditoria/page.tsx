'use client';
// Bitácora de auditoría: quién hizo qué y cuándo.
import { ScrollText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { api, fechaHora, type RegistroAuditoria } from '@/lib/api';

const ACCIONES: Record<string, string> = {
  'venta.crear': 'Venta registrada',
  'inventario.movimiento': 'Movimiento de inventario',
  'cita.estado': 'Cambio de estado de cita',
  'pago.aprobado': 'Pago aprobado',
  'producto.crear': 'Producto creado',
  'producto.editar': 'Producto editado',
};

/** Resume el detalle (objeto JSON) en una línea legible. */
function resumen(detalle: unknown): string {
  if (detalle == null || detalle === '') return '—';
  if (typeof detalle !== 'object') return String(detalle);
  return Object.entries(detalle as Record<string, unknown>)
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' · ');
}

export default function Auditoria() {
  const [registros, setRegistros] = useState<RegistroAuditoria[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.auditoria().then(setRegistros).catch((e) => { setError(e.message); setRegistros([]); });
  }, []);

  const columnas: Columna<RegistroAuditoria>[] = [
    { clave: 'accion', titulo: 'Acción', principal: true, render: (r) => ACCIONES[r.accion] ?? r.accion },
    { clave: 'fecha', titulo: 'Fecha', render: (r) => <span className="tabular-nums">{fechaHora(r.fecha)}</span> },
    { clave: 'usuario', titulo: 'Usuario', render: (r) => <span>{r.usuario} <Badge tipo="neutro">{r.rol}</Badge></span> },
    { clave: 'entidad', titulo: 'Entidad', render: (r) => r.entidad },
    { clave: 'detalle', titulo: 'Detalle', render: (r) => <span className="break-words text-suave">{resumen(r.detalle)}</span> },
  ];

  return (
    <>
      <EncabezadoPagina titulo="Auditoría" descripcion="Últimas 100 acciones registradas" />
      {error && <AvisoError texto={error} />}
      <Card className="overflow-hidden">
        {registros === null ? <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : registros.length === 0 ? (
          <EmptyState icono={ScrollText} titulo="La bitácora está vacía" texto="Aquí aparecerán las ventas, movimientos y cambios de estado." />
        ) : (
          <DataTable columnas={columnas} filas={registros} clave={(r) => r.id} />
        )}
      </Card>
    </>
  );
}
