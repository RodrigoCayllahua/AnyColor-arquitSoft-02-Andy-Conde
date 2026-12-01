'use client';
// Servicios del catálogo: el superadministrador los crea, edita, desactiva y elige qué estilistas los hacen.
// Los demás roles solo los ven.
import { Clock, Pencil, Plus, Power, ScissorsLineDashed, Star, UsersRound } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Textarea } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { soles, type Estilista } from '@/lib/api';
import { duracionTexto, reservas, type DatosServicio, type ServicioAdmin } from '@/lib/api-reservas';
import { cn } from '@/lib/cn';

type Form = { nombre: string; categoria: string; descripcion: string; precio: string; precioOferta: string; duracionMin: string; destacado: boolean };
type Errores = Partial<Record<keyof Form, string>>;
const VACIO: Form = { nombre: '', categoria: '', descripcion: '', precio: '', precioOferta: '', duracionMin: '60', destacado: false };

function validar(f: Form): Errores {
  const e: Errores = {};
  const precio = Number(f.precio);
  const oferta = f.precioOferta.trim() ? Number(f.precioOferta) : null;
  const duracion = Number(f.duracionMin);
  if (f.nombre.trim().length < 2) e.nombre = 'Escribe el nombre del servicio.';
  if (!f.categoria.trim()) e.categoria = 'Escribe o elige la categoría.';
  if (!f.precio || !Number.isFinite(precio) || precio <= 0) e.precio = 'Escribe un precio mayor a 0.';
  if (oferta != null && (!Number.isFinite(oferta) || oferta <= 0)) e.precioOferta = 'La oferta debe ser mayor a 0, o déjala vacía.';
  else if (oferta != null && oferta >= precio) e.precioOferta = 'La oferta debe ser menor que el precio normal.';
  if (!Number.isInteger(duracion) || duracion < 5 || duracion > 480) e.duracionMin = 'Entre 5 y 480 minutos.';
  return e;
}

interface PersonaEstilista { id: string; nombre: string; sede: string | null }

export function ServiciosCatalogo({ esSuper }: { esSuper: boolean }) {
  const toast = useToast();
  const [servicios, setServicios] = useState<ServicioAdmin[] | null>(null);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState<ServicioAdmin | 'nuevo' | null>(null);
  const [form, setForm] = useState<Form>(VACIO);
  const [errores, setErrores] = useState<Errores>({});
  const [guardando, setGuardando] = useState(false);
  const [porDesactivar, setPorDesactivar] = useState<ServicioAdmin | null>(null);
  const [cambiandoActivo, setCambiandoActivo] = useState(false);
  // Estilistas habilitadas
  const [equipo, setEquipo] = useState<PersonaEstilista[] | null>(null);
  const [deServicio, setDeServicio] = useState<ServicioAdmin | null>(null);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [originales, setOriginales] = useState<Set<string>>(new Set());
  const [cargandoEstilistas, setCargandoEstilistas] = useState(false);
  const [guardandoEstilistas, setGuardandoEstilistas] = useState(false);
  const [conteo, setConteo] = useState<Record<string, number>>({});

  const cargar = useCallback(() => reservas.servicios()
    .then((lista) => setServicios((previos) => {
      // Los desactivados en esta visita se mantienen visibles para poder reactivarlos
      const inactivos = (previos ?? []).filter((s) => s.activo === false && !lista.some((x) => x.id === s.id));
      return [...lista.map((s) => ({ ...s, activo: true })), ...inactivos];
    }))
    .catch((e) => { setError(e.message); setServicios((s) => s ?? []); }), []);

  useEffect(() => { cargar(); }, [cargar]);

  // Cuántas estilistas hace cada servicio (se lee del catálogo público, con caché del servidor)
  useEffect(() => {
    if (!servicios) return;
    let vivo = true;
    Promise.all(servicios.filter((s) => s.activo !== false).map((s) => reservas.estilistasDelServicio(s.id).then((l) => [s.id, l.length] as const).catch(() => [s.id, -1] as const)))
      .then((pares) => { if (vivo) setConteo(Object.fromEntries(pares)); });
    return () => { vivo = false; };
  }, [servicios]);

  const categorias = useMemo(() => [...new Set((servicios ?? []).map((s) => s.categoria))].sort(), [servicios]);

  function abrir(s: ServicioAdmin | 'nuevo') {
    setForm(s === 'nuevo' ? VACIO : {
      nombre: s.nombre, categoria: s.categoria, descripcion: s.descripcion ?? '', precio: String(s.precio),
      precioOferta: s.precioOferta != null ? String(s.precioOferta) : '', duracionMin: String(s.duracionMin), destacado: !!s.destacado,
    });
    setErrores({});
    setEditando(s);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const nuevos = validar(form);
    setErrores(nuevos);
    if (Object.keys(nuevos).length) return;
    const datos: DatosServicio = {
      nombre: form.nombre.trim(),
      categoria: form.categoria.trim(),
      descripcion: form.descripcion.trim() || null,
      precio: Number(form.precio),
      precioOferta: form.precioOferta.trim() ? Number(form.precioOferta) : null,
      duracionMin: Number(form.duracionMin),
      destacado: form.destacado,
    };
    setGuardando(true);
    try {
      if (editando === 'nuevo') {
        const { precioOferta, descripcion, ...resto } = datos;
        const creado = await reservas.crearServicio({ ...resto, ...(precioOferta != null ? { precioOferta } : {}), ...(descripcion ? { descripcion } : {}) });
        toast('Servicio creado. Ahora elige qué estilistas lo hacen.');
        setEditando(null);
        await cargar();
        abrirEstilistas({ ...creado, activo: true });
      } else if (editando) {
        await reservas.editarServicio(editando.id, datos);
        toast('Servicio actualizado');
        setEditando(null);
        await cargar();
      }
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarActivo(s: ServicioAdmin, activo: boolean) {
    setCambiandoActivo(true);
    try {
      if (activo) await reservas.editarServicio(s.id, { activo: true });
      else await reservas.desactivarServicio(s.id);
      setServicios((l) => (l ?? []).map((x) => (x.id === s.id ? { ...x, activo } : x)));
      toast(activo ? `${s.nombre} vuelve a estar a la venta` : `${s.nombre} ya no se muestra ni se puede reservar`);
      setPorDesactivar(null);
      if (activo) await cargar();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setCambiandoActivo(false);
    }
  }

  async function abrirEstilistas(s: ServicioAdmin) {
    setDeServicio(s);
    setCargandoEstilistas(true);
    try {
      const [todas, actuales] = await Promise.all([
        equipo ? Promise.resolve(equipo) : reservas.personal().then((l) => l.filter((p) => p.rol === 'ESTILISTA').map((p) => ({ id: p.id, nombre: p.nombre, sede: p.sede }))),
        reservas.estilistasDelServicio(s.id).catch(() => [] as Estilista[]),
      ]);
      setEquipo(todas);
      const ids = new Set(actuales.map((e) => e.id));
      setMarcadas(new Set(ids));
      setOriginales(ids);
    } catch (e) {
      toast((e as Error).message, 'error');
      setDeServicio(null);
    } finally {
      setCargandoEstilistas(false);
    }
  }

  async function guardarEstilistas() {
    if (!deServicio) return;
    setGuardandoEstilistas(true);
    try {
      await reservas.guardarEstilistas(deServicio.id, [...marcadas]);
      setConteo((c) => ({ ...c, [deServicio.id]: marcadas.size }));
      toast('Estilistas actualizadas');
      setDeServicio(null);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setGuardandoEstilistas(false);
    }
  }

  const quitadas = (equipo ?? []).filter((e) => originales.has(e.id) && !marcadas.has(e.id));
  const porSede = useMemo(() => {
    const grupos = new Map<string, PersonaEstilista[]>();
    for (const e of equipo ?? []) {
      const k = e.sede ?? 'Sin sede';
      grupos.set(k, [...(grupos.get(k) ?? []), e]);
    }
    return [...grupos.entries()];
  }, [equipo]);

  const columnas: Columna<ServicioAdmin>[] = [
    {
      clave: 'nombre', titulo: 'Servicio', principal: true,
      render: (s) => (
        <span className={cn('inline-flex flex-wrap items-center gap-1.5', s.activo === false && 'opacity-60')}>
          <span className="font-medium">{s.nombre}</span>
          {s.destacado && <Star className="size-3.5 fill-amber-400 text-amber-500" aria-label="Destacado" />}
          {s.activo === false && <Badge tipo="cancelada">Inactivo</Badge>}
        </span>
      ),
    },
    { clave: 'categoria', titulo: 'Categoría', render: (s) => s.categoria },
    { clave: 'duracion', titulo: 'Duración', render: (s) => <span className="inline-flex items-center gap-1 whitespace-nowrap"><Clock className="size-3.5 text-suave" aria-hidden />{duracionTexto(s.duracionMin)}</span> },
    {
      clave: 'precio', titulo: 'Precio', alinear: 'der',
      render: (s) => s.precioOferta != null && s.precioOferta < s.precio
        ? <span className="whitespace-nowrap tabular-nums"><s className="mr-1.5 text-xs text-suave">{soles(s.precio)}</s><span className="font-semibold text-rosa">{soles(s.precioOferta)}</span></span>
        : <span className="font-semibold tabular-nums">{soles(s.precio)}</span>,
    },
    {
      clave: 'estilistas', titulo: 'Estilistas', alinear: 'der',
      render: (s) => s.activo === false ? '—' : conteo[s.id] == null ? <span className="text-suave">…</span>
        : conteo[s.id] === 0 ? <Badge tipo="pendiente">Ninguna</Badge> : <span className="tabular-nums">{conteo[s.id]}</span>,
    },
    ...(esSuper ? [{
      clave: 'acciones', titulo: 'Acciones', alinear: 'der' as const,
      render: (s: ServicioAdmin) => (
        <span className="inline-flex flex-wrap justify-end gap-1.5">
          {s.activo === false ? (
            <Button tamano="sm" variante="secundario" disabled={cambiandoActivo} onClick={() => cambiarActivo(s, true)}><Power className="size-3.5" aria-hidden />Reactivar</Button>
          ) : (
            <>
              <Button tamano="sm" variante="secundario" onClick={() => abrir(s)}><Pencil className="size-3.5" aria-hidden />Editar</Button>
              <Button tamano="sm" variante="secundario" onClick={() => abrirEstilistas(s)}><UsersRound className="size-3.5" aria-hidden />Estilistas</Button>
              <Button tamano="sm" variante="peligro" onClick={() => setPorDesactivar(s)}>Desactivar</Button>
            </>
          )}
        </span>
      ),
    }] : []),
  ];

  return (
    <>
      {error && <p role="alert" className="mb-4 rounded-lg bg-error-50 px-4 py-3 text-sm text-error-700">{error}</p>}
      <Card className="overflow-hidden">
        <CardHeader
          titulo="Servicios"
          accion={esSuper && <Button tamano="sm" variante="marino" onClick={() => abrir('nuevo')}><Plus className="size-4" aria-hidden />Nuevo servicio</Button>}
        />
        {servicios === null ? <div className="p-4"><Skeleton className="h-24" /></div> : servicios.length === 0 ? (
          <EmptyState icono={ScissorsLineDashed} titulo="No hay servicios registrados" texto={esSuper ? 'Crea el primero con el botón Nuevo servicio.' : undefined} />
        ) : (
          <DataTable columnas={columnas} filas={servicios} clave={(s) => s.id} />
        )}
      </Card>

      <Dialog abierto={!!editando} onCerrar={() => setEditando(null)} titulo={editando === 'nuevo' ? 'Nuevo servicio' : 'Editar servicio'}>
        <form onSubmit={guardar} noValidate className="space-y-4">
          <Input etiqueta="Nombre" value={form.nombre} maxLength={120} error={errores.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
          <Input
            etiqueta="Categoría"
            list="categorias-servicio"
            value={form.categoria}
            maxLength={60}
            error={errores.categoria}
            ayuda="Elige una existente o escribe una nueva."
            onChange={(e) => setForm({ ...form, categoria: e.target.value })}
          />
          <datalist id="categorias-servicio">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
          <div className="grid grid-cols-2 gap-3">
            <Input etiqueta="Precio (S/)" type="number" inputMode="decimal" min={0} step="0.5" value={form.precio} error={errores.precio} onChange={(e) => setForm({ ...form, precio: e.target.value })} />
            <Input etiqueta="Oferta (S/, opcional)" type="number" inputMode="decimal" min={0} step="0.5" value={form.precioOferta} error={errores.precioOferta} onChange={(e) => setForm({ ...form, precioOferta: e.target.value })} />
          </div>
          <Input
            etiqueta="Duración (minutos)"
            type="number"
            inputMode="numeric"
            min={5}
            max={480}
            step={5}
            value={form.duracionMin}
            error={errores.duracionMin}
            ayuda={!errores.duracionMin && Number(form.duracionMin) > 180 ? 'Más de 3 horas: se reserva solo, no junto a otros servicios.' : undefined}
            onChange={(e) => setForm({ ...form, duracionMin: e.target.value })}
          />
          <Textarea etiqueta="Descripción (opcional)" maxLength={300} value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" checked={form.destacado} onChange={(e) => setForm({ ...form, destacado: e.target.checked })} className="size-4 accent-[#163a78]" />
            Destacado en la página de inicio
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button variante="secundario" onClick={() => setEditando(null)}>Cancelar</Button>
            <Button type="submit" variante="marino" cargando={guardando}>Guardar</Button>
          </div>
        </form>
      </Dialog>

      <Dialog abierto={!!porDesactivar} onCerrar={() => setPorDesactivar(null)} titulo="¿Desactivar el servicio?">
        {porDesactivar && (
          <>
            <p className="text-sm"><strong>{porDesactivar.nombre}</strong> dejará de mostrarse en la web y ya no se podrá reservar.</p>
            <p className="mt-2 text-sm text-suave">Las citas que ya lo tienen no cambian. Puedes reactivarlo mientras sigas en esta pantalla.</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variante="secundario" onClick={() => setPorDesactivar(null)}>No, mantener</Button>
              <Button variante="peligro" cargando={cambiandoActivo} onClick={() => cambiarActivo(porDesactivar, false)}>Desactivar</Button>
            </div>
          </>
        )}
      </Dialog>

      <Dialog abierto={!!deServicio} onCerrar={() => setDeServicio(null)} titulo={deServicio ? `Estilistas de ${deServicio.nombre}` : 'Estilistas'}>
        {cargandoEstilistas || !equipo ? (
          <div className="space-y-2" aria-hidden>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-9" />)}</div>
        ) : equipo.length === 0 ? (
          <p className="text-sm text-suave">Aún no hay estilistas registradas en Personal.</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-suave">Solo las marcadas aparecen al reservar este servicio.</p>
            <div className="space-y-4">
              {porSede.map(([sede, lista]) => (
                <fieldset key={sede}>
                  <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-suave">{sede}</legend>
                  <div className="space-y-1">
                    {lista.map((e) => (
                      <label key={e.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-hover">
                        <input
                          type="checkbox"
                          className="size-4 accent-[#163a78]"
                          checked={marcadas.has(e.id)}
                          onChange={(ev) => setMarcadas((m) => {
                            const n = new Set(m);
                            if (ev.target.checked) n.add(e.id); else n.delete(e.id);
                            return n;
                          })}
                        />
                        {e.nombre}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
            {(quitadas.length > 0 || marcadas.size === 0) && (
              <p role="status" className="mt-4 rounded-lg bg-aviso-50 px-3 py-2 text-xs text-aviso-700">
                {marcadas.size === 0
                  ? 'Sin estilistas, nadie podrá reservar este servicio en línea.'
                  : `Quitarás a ${quitadas.map((e) => e.nombre).join(', ')}. Sus citas ya reservadas no cambian.`}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Button variante="secundario" onClick={() => setDeServicio(null)}>Cancelar</Button>
              <Button variante="marino" cargando={guardandoEstilistas} onClick={guardarEstilistas}>Guardar</Button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
