'use client';
// CRM: clientas con su historial resumido. En móvil la tabla pasa a tarjetas.
import { Search, UsersRound } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { Card } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { api, ErrorApi, fechaDeDia, soles, type Clienta } from '@/lib/api';

const ultima = (iso: string | null) =>
  iso ? fechaDeDia(iso.slice(0, 10), { day: '2-digit', month: 'short', year: 'numeric' }) : 'Sin visitas';

const COLUMNAS: Columna<Clienta>[] = [
  {
    clave: 'nombre', titulo: 'Clienta', principal: true,
    render: (c) => (
      <span className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-carmesi-50 text-sm font-semibold text-carmesi-700" aria-hidden>{c.nombre.charAt(0).toUpperCase()}</span>
        <span className="min-w-0">
          <span className="block truncate font-medium">{c.nombre}</span>
          <span className="block truncate text-xs font-normal text-suave">{c.email}</span>
        </span>
      </span>
    ),
  },
  { clave: 'tel', titulo: 'Teléfono', render: (c) => c.telefono ? <a href={`tel:${c.telefono}`} className="hover:underline">{c.telefono}</a> : <span className="text-suave">—</span> },
  { clave: 'citas', titulo: 'Citas', alinear: 'der', render: (c) => <span className="tabular-nums">{c.totalCitas}</span> },
  { clave: 'ultima', titulo: 'Última visita', render: (c) => ultima(c.ultimaVisita) },
  { clave: 'fav', titulo: 'Servicio favorito', render: (c) => c.servicioFavorito ?? <span className="text-suave">—</span> },
  { clave: 'pagado', titulo: 'Total pagado', alinear: 'der', render: (c) => <span className="font-semibold tabular-nums">{soles(c.totalPagado)}</span> },
];

export default function Clientas() {
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<Clienta[] | null>(null);
  const [error, setError] = useState('');

  // Espera a que termine de escribir antes de consultar
  useEffect(() => {
    let vigente = true;
    const t = setTimeout(() => {
      setLista(null);
      api.clientas(q)
        .then((d) => { if (vigente) { setLista(d); setError(''); } })
        .catch((e) => {
          if (!vigente) return;
          setLista([]);
          if (!(e instanceof ErrorApi && e.estado === 404)) setError(e.message);
        });
    }, q ? 300 : 0);
    return () => { vigente = false; clearTimeout(t); };
  }, [q]);

  const resumen = useMemo(() => ({
    pagado: (lista ?? []).reduce((s, c) => s + Number(c.totalPagado), 0),
    citas: (lista ?? []).reduce((s, c) => s + c.totalCitas, 0),
  }), [lista]);

  return (
    <>
      <EncabezadoPagina titulo="Clientas" descripcion="Quién viene, cuánto vuelve y qué se hace más." />
      {error && <AvisoError texto={error} />}

      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative block">
          <span className="sr-only">Buscar clienta por nombre, correo o teléfono</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-suave" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre, correo o teléfono"
            className="h-11 w-full rounded-xl border border-borde bg-superficie pl-10 pr-3 text-sm placeholder:text-suave/80"
          />
        </label>
        <div className="vidrio rounded-xl px-4 py-2"><p className="text-xs text-suave">Clientas</p><p className="font-serif text-xl font-semibold tabular-nums">{lista?.length ?? '—'}</p></div>
        <div className="vidrio rounded-xl px-4 py-2"><p className="text-xs text-suave">Pagado en total</p><p className="font-serif text-xl font-semibold tabular-nums">{lista ? soles(resumen.pagado) : '—'}</p></div>
      </div>

      <Card className="overflow-hidden">
        {lista === null ? (
          <div className="space-y-3 p-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : lista.length === 0 ? (
          <EmptyState icono={UsersRound} titulo={q ? 'Nadie coincide con tu búsqueda' : 'Aún no hay clientas registradas'} texto={q ? 'Prueba con otro nombre, correo o teléfono.' : 'Aparecerán cuando se registren o reserven.'} />
        ) : (
          <DataTable columnas={COLUMNAS} filas={lista} clave={(c) => c.id} />
        )}
      </Card>
    </>
  );
}
