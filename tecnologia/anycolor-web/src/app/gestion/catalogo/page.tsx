'use client';
// Catálogo: servicios (solo lectura) y productos (el superadministrador los crea y edita).
import { Clock, PackageSearch, Pencil, Plus, ScissorsLineDashed } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGestion } from '@/components/gestion/contexto';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { api, soles, type Producto, type Servicio } from '@/lib/api';

type Editando = Producto | 'nuevo' | null;
const VACIO = { nombre: '', categoria: '', precio: '', descripcion: '' };

export default function Catalogo() {
  const { esSuper } = useGestion();
  const toast = useToast();
  const [servicios, setServicios] = useState<Servicio[] | null>(null);
  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState<Editando>(null);
  const [form, setForm] = useState(VACIO);
  const [errores, setErrores] = useState<Partial<Record<keyof typeof VACIO, string>>>({});
  const [guardando, setGuardando] = useState(false);

  const cargarProductos = () => api.productos().then(setProductos).catch((e) => { setError(e.message); setProductos([]); });

  useEffect(() => {
    api.servicios().then(setServicios).catch((e) => { setError(e.message); setServicios([]); });
    cargarProductos();
  }, []);

  function abrir(p: Editando) {
    setForm(p && p !== 'nuevo' ? { nombre: p.nombre, categoria: p.categoria, precio: String(p.precio), descripcion: p.descripcion ?? '' } : VACIO);
    setErrores({});
    setEditando(p);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const precio = Number(form.precio);
    const nuevos: typeof errores = {};
    if (form.nombre.trim().length < 2) nuevos.nombre = 'Escribe el nombre del producto.';
    if (!form.categoria.trim()) nuevos.categoria = 'Escribe la categoría.';
    if (!form.precio || !Number.isFinite(precio) || precio <= 0) nuevos.precio = 'Escribe un precio mayor a 0.';
    setErrores(nuevos);
    if (Object.keys(nuevos).length) return;

    const datos = { nombre: form.nombre.trim(), categoria: form.categoria.trim(), precio, descripcion: form.descripcion.trim() || undefined };
    setGuardando(true);
    try {
      if (editando === 'nuevo') await api.crearProducto(datos);
      else if (editando) await api.editarProducto(editando.id, datos);
      toast(editando === 'nuevo' ? 'Producto creado' : 'Producto actualizado');
      setEditando(null);
      cargarProductos();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setGuardando(false);
    }
  }

  const colServicios: Columna<Servicio>[] = [
    { clave: 'nombre', titulo: 'Servicio', principal: true, render: (s) => <span className="font-medium">{s.nombre}</span> },
    { clave: 'categoria', titulo: 'Categoría', render: (s) => s.categoria },
    { clave: 'duracion', titulo: 'Duración', render: (s) => <span className="inline-flex items-center gap-1"><Clock className="size-3.5 text-suave" aria-hidden />{s.duracionMin} min</span> },
    { clave: 'precio', titulo: 'Precio', alinear: 'der', render: (s) => <span className="font-semibold tabular-nums">{soles(s.precio)}</span> },
  ];
  const colProductos: Columna<Producto>[] = [
    { clave: 'nombre', titulo: 'Producto', principal: true, render: (p) => <span className="font-medium">{p.nombre}</span> },
    { clave: 'categoria', titulo: 'Categoría', render: (p) => p.categoria },
    { clave: 'descripcion', titulo: 'Descripción', render: (p) => <span className="text-suave">{p.descripcion ?? '—'}</span> },
    { clave: 'precio', titulo: 'Precio', alinear: 'der', render: (p) => <span className="font-semibold tabular-nums">{soles(p.precio)}</span> },
    ...(esSuper ? [{
      clave: 'acciones', titulo: 'Acciones', alinear: 'der' as const,
      render: (p: Producto) => <Button tamano="sm" variante="secundario" onClick={() => abrir(p)}><Pencil className="size-3.5" aria-hidden />Editar</Button>,
    }] : []),
  ];

  return (
    <>
      <EncabezadoPagina
        titulo="Catálogo"
        descripcion={esSuper ? 'Servicios y productos de la cadena' : 'Servicios y productos (solo lectura)'}
      />
      {error && <AvisoError texto={error} />}

      <Card className="overflow-hidden">
        <CardHeader titulo="Servicios" />
        {servicios === null ? <div className="p-4"><Skeleton className="h-24" /></div> : servicios.length === 0 ? (
          <EmptyState icono={ScissorsLineDashed} titulo="No hay servicios registrados" />
        ) : (
          <DataTable columnas={colServicios} filas={servicios} clave={(s) => s.id} />
        )}
      </Card>

      <Card className="mt-4 overflow-hidden">
        <CardHeader
          titulo="Productos"
          accion={esSuper && <Button tamano="sm" variante="marino" onClick={() => abrir('nuevo')}><Plus className="size-4" aria-hidden />Nuevo producto</Button>}
        />
        {productos === null ? <div className="p-4"><Skeleton className="h-24" /></div> : productos.length === 0 ? (
          <EmptyState icono={PackageSearch} titulo="No hay productos registrados" texto={esSuper ? 'Crea el primero con el botón Nuevo producto.' : undefined} />
        ) : (
          <DataTable columnas={colProductos} filas={productos} clave={(p) => p.id} />
        )}
      </Card>

      <Dialog abierto={!!editando} onCerrar={() => setEditando(null)} titulo={editando === 'nuevo' ? 'Nuevo producto' : 'Editar producto'}>
        <form onSubmit={guardar} noValidate className="space-y-4">
          <Input etiqueta="Nombre" value={form.nombre} error={errores.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
          <Input etiqueta="Categoría" value={form.categoria} error={errores.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
          <Input etiqueta="Precio (S/)" type="number" inputMode="decimal" min={0} step="0.01" value={form.precio} error={errores.precio} onChange={(e) => setForm({ ...form, precio: e.target.value })} />
          <Input etiqueta="Descripción (opcional)" value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
          <div className="flex justify-end gap-2 pt-1">
            <Button variante="secundario" onClick={() => setEditando(null)}>Cancelar</Button>
            <Button type="submit" variante="marino" cargando={guardando}>Guardar</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
