'use client';
// Personal del salón: alta, edición, papelera con restauración (30 días) y horario de cada persona.
import { Clock, Pencil, Plus, Search, Trash2, Undo2, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Confirmar, nombreDia, useRetraso } from '@/components/gestion/comunes';
import { useGestion } from '@/components/gestion/contexto';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { DialogoTrabajador } from '@/components/gestion/dialogo-trabajador';
import { NOMBRE_ROL } from '@/components/gestion/modulos';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { gestion, type Trabajador } from '@/lib/api-gestion';

const horario = (p: Trabajador) =>
  p.horaEntrada && p.horaSalida ? `${p.horaEntrada.slice(0, 5)} – ${p.horaSalida.slice(0, 5)}` : 'Estándar 10:00 – 19:00';

export default function Personal() {
  const { sedeId, sesion } = useGestion();
  const toast = useToast();
  const [lista, setLista] = useState<Trabajador[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const consulta = useRetraso(q.trim());
  const [form, setForm] = useState<{ abierto: boolean; trabajador: Trabajador | null }>({ abierto: false, trabajador: null });
  const [eliminar, setEliminar] = useState<Trabajador | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [papelera, setPapelera] = useState<Trabajador[] | null>(null);
  const [verPapelera, setVerPapelera] = useState(false);

  const cargar = useCallback(() => {
    gestion.personal({ sedeId: sedeId || undefined, q: consulta || undefined })
      .then((d) => { setLista(d); setError(''); })
      .catch((e) => { setError(e.message); setLista([]); });
  }, [sedeId, consulta]);
  useEffect(() => { setLista(null); cargar(); }, [cargar]);

  const cargarPapelera = useCallback(() => {
    setPapelera(null);
    gestion.papeleraPersonal(sedeId || undefined).then(setPapelera).catch((e) => { toast(e.message, 'error'); setPapelera([]); });
  }, [sedeId, toast]);
  useEffect(() => { if (verPapelera) cargarPapelera(); }, [verPapelera, cargarPapelera]);

  async function confirmarEliminar() {
    if (!eliminar) return;
    setEliminando(true);
    try {
      await gestion.eliminarPersonal(eliminar.id);
      toast(`${eliminar.alias ?? eliminar.nombre} pasó a la papelera`);
      setEliminar(null); cargar();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setEliminando(false);
    }
  }
  async function restaurar(p: Trabajador) {
    try {
      await gestion.restaurarPersonal(p.id);
      toast(`${p.alias ?? p.nombre} fue restaurado`);
      cargarPapelera(); cargar();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  const columnas: Columna<Trabajador>[] = [
    {
      clave: 'alias', titulo: 'Trabajador', principal: true,
      render: (p) => (
        <span className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-marino-50 text-sm font-semibold text-marino-700" aria-hidden>{(p.alias ?? p.nombre).charAt(0).toUpperCase()}</span>
          <span className="min-w-0">
            <span className="block truncate font-semibold tracking-wide">{(p.alias ?? p.nombre.split(' ')[0]).toUpperCase()}</span>
            <span className="block truncate text-xs font-normal text-suave">{p.nombres ? `${p.nombres} ${p.apellidos ?? ''}`.trim() : p.nombre}</span>
          </span>
        </span>
      ),
    },
    { clave: 'rol', titulo: 'Rol', render: (p) => <Badge tipo="neutro">{NOMBRE_ROL[p.rol] ?? p.rol}</Badge> },
    { clave: 'sede', titulo: 'Sede', render: (p) => p.sede ?? <span className="text-suave">Todas</span> },
    { clave: 'com', titulo: 'Comisión', render: (p) => <span className="tabular-nums">{p.porcentajeComision}% serv. · {p.porcentajeComisionProductos}% prod.</span> },
    {
      clave: 'hor', titulo: 'Horario',
      render: (p) => <span className="inline-flex items-center gap-1.5 tabular-nums"><Clock className="size-3.5 text-suave" aria-hidden />{horario(p)}{p.diaDescanso !== null && p.diaDescanso !== undefined && <span className="text-xs text-suave"> · descansa {nombreDia[p.diaDescanso].toLowerCase()}</span>}</span>,
    },
    { clave: 'tel', titulo: 'Teléfono', render: (p) => p.telefono ?? <span className="text-suave">—</span> },
    {
      clave: 'acc', titulo: '', alinear: 'der',
      render: (p) => (
        <span className="inline-flex gap-1">
          <Button variante="fantasma" tamano="sm" aria-label={`Editar ${p.alias ?? p.nombre}`} onClick={() => setForm({ abierto: true, trabajador: p })}><Pencil className="size-4" aria-hidden /></Button>
          {p.id !== sesion.usuario.sub && <Button variante="fantasma" tamano="sm" aria-label={`Eliminar ${p.alias ?? p.nombre}`} onClick={() => setEliminar(p)}><Trash2 className="size-4" aria-hidden /></Button>}
        </span>
      ),
    },
  ];

  return (
    <>
      <EncabezadoPagina
        titulo="Personal"
        descripcion={lista ? `${lista.length} ${lista.length === 1 ? 'persona' : 'personas'} en el equipo` : undefined}
        acciones={(
          <>
            <Button variante="secundario" onClick={() => setVerPapelera(true)}><Undo2 className="size-4" aria-hidden />Papelera</Button>
            <Button onClick={() => setForm({ abierto: true, trabajador: null })}><Plus className="size-4" aria-hidden />Nuevo trabajador</Button>
          </>
        )}
      />
      {error && <AvisoError texto={error} />}
      <label className="relative mb-4 block">
        <span className="sr-only">Buscar por nombre, alias o DNI</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-suave" aria-hidden />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, alias o DNI" className="h-11 w-full rounded-xl border border-borde bg-superficie pl-10 pr-3 text-sm" />
      </label>

      <Card className="overflow-hidden">
        {lista === null ? (
          <div className="space-y-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : lista.length === 0 ? (
          <EmptyState icono={Users} titulo={q ? 'Nadie coincide con tu búsqueda' : 'Aún no hay personal'} texto={q ? undefined : 'Crea al primer trabajador con el botón Nuevo trabajador.'} />
        ) : (
          <DataTable columnas={columnas} filas={lista} clave={(p) => p.id} />
        )}
      </Card>

      <DialogoTrabajador abierto={form.abierto} trabajador={form.trabajador} onCerrar={() => setForm({ abierto: false, trabajador: null })} onGuardado={cargar} />

      <Confirmar
        abierto={!!eliminar} onCerrar={() => setEliminar(null)} titulo="Eliminar trabajador" boton="Mover a la papelera" peligro cargando={eliminando} onConfirmar={confirmarEliminar}
        texto={eliminar ? `${eliminar.alias ?? eliminar.nombre} dejará de aparecer y no podrá ingresar. Su historial se conserva y puedes restaurarlo durante 30 días.` : undefined}
      />

      <Dialog abierto={verPapelera} onCerrar={() => setVerPapelera(false)} titulo="Papelera de personal" ancho="w-[34rem]">
        <p className="mb-3 text-sm text-suave">Los eliminados se pueden restaurar durante 30 días.</p>
        {papelera === null ? <Skeleton className="h-16" /> : papelera.length === 0 ? (
          <EmptyState icono={Trash2} titulo="La papelera está vacía" />
        ) : (
          <ul className="divide-y divide-borde">
            {papelera.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{(p.alias ?? p.nombre).toUpperCase()}</p><p className="truncate text-xs text-suave">{p.nombre} · {NOMBRE_ROL[p.rol]}</p></div>
                <Button variante="secundario" tamano="sm" onClick={() => restaurar(p)}><Undo2 className="size-4" aria-hidden />Restaurar</Button>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
    </>
  );
}
