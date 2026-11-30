'use client';
// Agenda del día: la API decide qué ve cada rol (la estilista solo lo suyo, el personal de sede su sede).
import { CalendarOff, ChevronLeft, ChevronRight, LayoutGrid, List } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { api, fechaDeDia, hora, hoyEnLima, soles, type CitaVista } from '@/lib/api';
import { cn } from '@/lib/cn';

type Accion = 'iniciar' | 'finalizar' | 'cancelar';

/** Suma días a una fecha "AAAA-MM-DD" sin depender de la zona horaria del navegador. */
const moverDia = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export default function Agenda() {
  const toast = useToast();
  const [fecha, setFecha] = useState(hoyEnLima());
  const [citas, setCitas] = useState<CitaVista[] | null>(null);
  const [error, setError] = useState('');
  const [vista, setVista] = useState<'lista' | 'tarjetas'>('lista');
  const [ocupada, setOcupada] = useState<string | null>(null);

  const cargar = useCallback(() => {
    api.agenda(fecha).then(setCitas).catch((e) => { setError(e.message); setCitas([]); });
  }, [fecha]);

  useEffect(() => {
    setCitas(null);
    setError('');
    cargar();
  }, [cargar]);

  async function accion(id: string, a: Accion) {
    setOcupada(id);
    try {
      await api.cambiarEstado(id, a);
      toast(a === 'iniciar' ? 'Atención iniciada' : a === 'finalizar' ? 'Atención finalizada' : 'Cita cancelada');
      cargar();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setOcupada(null);
    }
  }

  const botones = (c: CitaVista) => (
    <div className="flex flex-wrap justify-end gap-1.5">
      {c.estado === 'confirmada' && <Button tamano="sm" variante="marino" disabled={ocupada === c.id} onClick={() => accion(c.id, 'iniciar')}>Iniciar</Button>}
      {c.estado === 'en_atencion' && <Button tamano="sm" variante="marino" disabled={ocupada === c.id} onClick={() => accion(c.id, 'finalizar')}>Finalizar</Button>}
      {['pendiente', 'confirmada'].includes(c.estado) && <Button tamano="sm" variante="peligro" disabled={ocupada === c.id} onClick={() => accion(c.id, 'cancelar')}>Cancelar</Button>}
    </div>
  );

  const estadoYPago = (c: CitaVista) => (
    <span className="inline-flex flex-wrap justify-end gap-1">
      <Badge tipo={c.estado} />
      {c.pago === 'aprobado' && <Badge tipo="pagado">Pagado</Badge>}
    </span>
  );

  const columnas: Columna<CitaVista>[] = [
    { clave: 'hora', titulo: 'Hora y clienta', principal: true, render: (c) => <><span className="font-semibold tabular-nums">{hora(c.inicio)}</span> <span className="font-medium">{c.cliente}</span></> },
    { clave: 'servicio', titulo: 'Servicio', render: (c) => c.servicio },
    { clave: 'estilista', titulo: 'Estilista', render: (c) => c.estilista },
    { clave: 'precio', titulo: 'Monto', render: (c) => <span className="tabular-nums">{soles(c.precio)}</span> },
    { clave: 'estado', titulo: 'Estado', render: estadoYPago },
    { clave: 'acciones', titulo: 'Acciones', alinear: 'der', render: botones },
  ];
  const activas = (citas ?? []).filter((c) => c.estado !== 'cancelada');

  return (
    <>
      <EncabezadoPagina
        titulo="Agenda"
        descripcion={citas ? `${activas.length} ${activas.length === 1 ? 'cita activa' : 'citas activas'} · ${soles(activas.reduce((t, c) => t + c.precio, 0))} estimados` : undefined}
        acciones={
          <>
            <div className="flex items-center rounded-lg border border-borde bg-superficie p-0.5" role="group" aria-label="Tipo de vista">
              {([['lista', List, 'Lista'], ['tarjetas', LayoutGrid, 'Tarjetas']] as const).map(([clave, Icono, texto]) => (
                <button
                  key={clave}
                  aria-label={texto}
                  aria-pressed={vista === clave}
                  onClick={() => setVista(clave)}
                  className={cn('rounded-md p-1.5', vista === clave ? 'bg-carmesi-600 text-white' : 'text-suave hover:bg-fondo')}
                >
                  <Icono className="size-4" aria-hidden />
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Button variante="secundario" tamano="md" aria-label="Día anterior" onClick={() => setFecha(moverDia(fecha, -1))}><ChevronLeft className="size-4" aria-hidden /></Button>
              <input
                type="date"
                aria-label="Fecha de la agenda"
                value={fecha}
                onChange={(e) => e.target.value && setFecha(e.target.value)}
                className="h-10 rounded-lg border border-borde bg-superficie px-3 text-sm"
              />
              <Button variante="secundario" tamano="md" aria-label="Día siguiente" onClick={() => setFecha(moverDia(fecha, 1))}><ChevronRight className="size-4" aria-hidden /></Button>
            </div>
          </>
        }
      />
      <p className="-mt-2 mb-4 text-sm text-suave first-letter:uppercase">{fechaDeDia(fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      {error && <AvisoError texto={error} />}

      {citas === null ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : citas.length === 0 ? (
        <Card><EmptyState icono={CalendarOff} titulo="No hay citas para este día" texto="Cambia la fecha para ver otra agenda." /></Card>
      ) : vista === 'lista' ? (
        <Card className="overflow-hidden">
          <DataTable columnas={columnas} filas={citas} clave={(c) => c.id} />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {citas.map((c) => (
            <Card key={c.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-lg font-semibold tabular-nums">{hora(c.inicio)}</p>
                {estadoYPago(c)}
              </div>
              <p className="mt-1 font-medium">{c.cliente}</p>
              <p className="text-sm text-suave">{c.servicio} · {c.estilista}</p>
              <p className="mt-1 text-sm font-medium tabular-nums">{soles(c.precio)}</p>
              <div className="mt-auto pt-3">{botones(c)}</div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
