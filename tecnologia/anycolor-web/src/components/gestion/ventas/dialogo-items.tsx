'use client';
// Diálogo "Agregar": pestañas Servicios y Productos, buscador, categorías y cantidades.
import { Minus, Plus, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Chip, Pestanas } from '@/components/gestion/comunes';
import type { LineaVenta } from '@/components/gestion/ventas/modelo';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { precioFinal, soles, type ItemInventario, type Servicio } from '@/lib/api';
import { cn } from '@/lib/cn';

type Nueva = Omit<LineaVenta, 'clave' | 'cantidad' | 'estilistaId'> & { cantidad: number };

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  servicios: Servicio[] | null;
  productos: ItemInventario[] | null;
  onAgregar: (items: Nueva[]) => void;
}

interface Opcion { clave: string; tipo: 'servicio' | 'producto'; id: string; nombre: string; categoria: string; precio: number; maximo: number; detalle: string; enOferta?: boolean }

export function DialogoItems({ abierto, onCerrar, servicios, productos, onAgregar }: Props) {
  const [pestana, setPestana] = useState<'servicio' | 'producto'>('servicio');
  const [texto, setTexto] = useState('');
  const [categoria, setCategoria] = useState('');
  const [cantidades, setCantidades] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!abierto) { setTexto(''); setCategoria(''); setCantidades({}); }
  }, [abierto]);

  const opciones = useMemo<Opcion[]>(() => {
    if (pestana === 'servicio') {
      return (servicios ?? []).map((s) => ({
        clave: `servicio:${s.id}`, tipo: 'servicio', id: s.id, nombre: s.nombre, categoria: s.categoria, precio: precioFinal(s), maximo: 99,
        detalle: `${s.duracionMin} min`, enOferta: precioFinal(s) < s.precio,
      }));
    }
    return (productos ?? []).map((p) => ({
      clave: `producto:${p.productoId}`, tipo: 'producto', id: p.productoId, nombre: p.nombre, categoria: p.categoria, precio: p.precio, maximo: Math.max(0, p.stock),
      detalle: p.stock <= 0 ? 'Sin stock' : `Stock ${p.stock}`,
    }));
  }, [pestana, servicios, productos]);

  const categorias = useMemo(() => [...new Set(opciones.map((o) => o.categoria))].sort((a, b) => a.localeCompare(b)), [opciones]);
  const filtradas = useMemo(() => {
    const t = texto.trim().toLowerCase();
    return opciones.filter((o) => (!categoria || o.categoria === categoria) && (!t || o.nombre.toLowerCase().includes(t) || o.categoria.toLowerCase().includes(t)));
  }, [opciones, texto, categoria]);

  const cargando = (pestana === 'servicio' ? servicios : productos) === null;
  const seleccionados = Object.values(cantidades).reduce((t, n) => t + n, 0);
  const cambiar = (o: Opcion, delta: number) =>
    setCantidades((c) => {
      const n = Math.max(0, Math.min(o.maximo, (c[o.clave] ?? 0) + delta));
      const nuevo = { ...c, [o.clave]: n };
      if (n === 0) delete nuevo[o.clave];
      return nuevo;
    });

  function confirmar() {
    const todas = [...(servicios ?? []).map((s) => ({ clave: `servicio:${s.id}`, tipo: 'servicio' as const, id: s.id, nombre: s.nombre, categoria: s.categoria, precio: precioFinal(s), maximo: 99 })),
      ...(productos ?? []).map((p) => ({ clave: `producto:${p.productoId}`, tipo: 'producto' as const, id: p.productoId, nombre: p.nombre, categoria: p.categoria, precio: p.precio, maximo: p.stock }))];
    onAgregar(Object.entries(cantidades).flatMap(([clave, cantidad]) => {
      const o = todas.find((x) => x.clave === clave);
      return o ? [{ tipo: o.tipo, id: o.id, nombre: o.nombre, categoria: o.categoria, precio: o.precio, maximo: o.maximo, cantidad }] : [];
    }));
    onCerrar();
  }

  return (
    <Dialog abierto={abierto} onCerrar={onCerrar} titulo="Agregar servicios y productos" ancho="w-[40rem]">
      <div className="space-y-3">
        <Pestanas
          etiqueta="Tipo de ítem" valor={pestana} onCambiar={(v) => { setPestana(v); setCategoria(''); }}
          opciones={[{ valor: 'servicio', texto: 'Servicios' }, { valor: 'producto', texto: 'Productos' }]}
        />
        <label className="relative block">
          <span className="sr-only">Buscar</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-suave" aria-hidden />
          <input
            type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar por nombre o categoría"
            className="h-10 w-full rounded-lg border border-borde bg-superficie pl-9 pr-3 text-sm"
          />
        </label>
        {categorias.length > 1 && (
          <div className="sin-barra -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Categorías">
            <Chip activo={!categoria} onClick={() => setCategoria('')}>Todas</Chip>
            {categorias.map((c) => <Chip key={c} activo={categoria === c} onClick={() => setCategoria(c)}>{c}</Chip>)}
          </div>
        )}
        <div className="max-h-[22rem] overflow-y-auto">
          {cargando ? (
            <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
          ) : filtradas.length === 0 ? (
            <EmptyState icono={Search} titulo="No hay resultados" texto={pestana === 'producto' ? 'El inventario de esta sede está vacío o la búsqueda no coincide.' : 'Prueba con otra búsqueda o categoría.'} />
          ) : (
            <ul className="space-y-1.5">
              {filtradas.map((o) => {
                const n = cantidades[o.clave] ?? 0;
                return (
                  <li key={o.clave} className={cn('flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm', n > 0 ? 'border-marino-600 bg-marino-50' : 'border-borde')}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{o.nombre}</p>
                      <p className={cn('text-xs', o.maximo === 0 ? 'font-semibold text-rosa' : 'text-suave')}>{o.categoria} · {o.detalle}{o.enOferta && ' · Oferta'}</p>
                    </div>
                    <span className="font-semibold tabular-nums text-marino-700">{soles(o.precio)}</span>
                    <div className="flex items-center gap-1">
                      <button type="button" aria-label={`Quitar ${o.nombre}`} disabled={n === 0} onClick={() => cambiar(o, -1)} className="rounded-md border border-borde p-1.5 hover:bg-fondo disabled:opacity-30"><Minus className="size-3.5" aria-hidden /></button>
                      <span className="w-6 text-center font-semibold tabular-nums">{n}</span>
                      <button type="button" aria-label={`Agregar ${o.nombre}`} disabled={n >= o.maximo} onClick={() => cambiar(o, 1)} className="rounded-md border border-borde p-1.5 hover:bg-fondo disabled:opacity-30"><Plus className="size-3.5" aria-hidden /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <Button className="w-full" disabled={seleccionados === 0} onClick={confirmar}>
          {seleccionados === 0 ? 'Elige al menos un ítem' : `Agregar ${seleccionados} ${seleccionados === 1 ? 'ítem' : 'ítems'}`}
        </Button>
      </div>
    </Dialog>
  );
}
