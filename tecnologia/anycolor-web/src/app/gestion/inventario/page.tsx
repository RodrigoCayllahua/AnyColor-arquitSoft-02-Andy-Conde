'use client';
// Inventario de la sede: stock, alertas de stock bajo y registro de movimientos (kardex).
import { ArrowDownToLine, ArrowUpFromLine, Boxes, History } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useGestion } from '@/components/gestion/contexto';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { api, fechaHora, soles, type ItemInventario, type MovimientoInventario } from '@/lib/api';

export default function Inventario() {
  const { sesion, sedes, sedeId, esSuper } = useGestion();
  const toast = useToast();
  const puedeEditar = sesion.usuario.rol !== 'CAJERO';
  const [items, setItems] = useState<ItemInventario[] | null>(null);
  const [movimientos, setMovimientos] = useState<MovimientoInventario[] | null>(null);
  const [error, setError] = useState('');
  const [dialogo, setDialogo] = useState<ItemInventario | null>(null);
  const [form, setForm] = useState({ tipo: 'entrada', cantidad: '', motivo: '', sede: '' });
  const [errores, setErrores] = useState<{ cantidad?: string; motivo?: string; sede?: string }>({});
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(() => {
    api.inventario(sedeId || undefined).then(setItems).catch((e) => { setError(e.message); setItems([]); });
    if (puedeEditar) api.movimientos().then(setMovimientos).catch(() => setMovimientos([]));
  }, [sedeId, puedeEditar]);

  useEffect(() => {
    setItems(null);
    setError('');
    cargar();
  }, [cargar]);

  function abrir(item: ItemInventario, tipo: 'entrada' | 'salida') {
    setForm({ tipo, cantidad: '', motivo: '', sede: sedeId });
    setErrores({});
    setDialogo(item);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!dialogo) return;
    const cantidad = Number(form.cantidad);
    const nuevos: typeof errores = {};
    if (!Number.isInteger(cantidad) || cantidad <= 0) nuevos.cantidad = 'Escribe una cantidad entera mayor a 0.';
    if (form.motivo.trim().length < 3) nuevos.motivo = 'Cuéntanos el motivo del movimiento.';
    if (esSuper && !form.sede) nuevos.sede = 'Elige la sede.';
    if (form.tipo === 'salida' && cantidad > dialogo.stock) nuevos.cantidad = `Solo hay ${dialogo.stock} en stock.`;
    setErrores(nuevos);
    if (Object.keys(nuevos).length) return;

    setGuardando(true);
    try {
      await api.registrarMovimiento({
        productoId: dialogo.productoId,
        cantidad: form.tipo === 'salida' ? -cantidad : cantidad,
        motivo: form.motivo.trim(),
        ...(esSuper ? { sedeId: form.sede } : {}),
      });
      toast('Movimiento registrado');
      setDialogo(null);
      cargar();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setGuardando(false);
    }
  }

  const columnas: Columna<ItemInventario>[] = [
    { clave: 'nombre', titulo: 'Producto', principal: true, render: (i) => <span className="font-medium">{i.nombre}</span> },
    { clave: 'categoria', titulo: 'Categoría', render: (i) => i.categoria },
    { clave: 'precio', titulo: 'Precio', render: (i) => <span className="tabular-nums">{soles(i.precio)}</span> },
    { clave: 'stock', titulo: 'Stock', render: (i) => <span className="font-semibold tabular-nums">{i.stock}</span> },
    { clave: 'minimo', titulo: 'Mínimo', render: (i) => <span className="tabular-nums text-suave">{i.stockMinimo}</span> },
    {
      clave: 'estado', titulo: 'Estado',
      render: (i) => (i.bajo ? <Badge tipo="pendiente">Stock bajo</Badge> : <Badge tipo="finalizada">Normal</Badge>),
    },
    ...(puedeEditar ? [{
      clave: 'acciones', titulo: 'Movimiento', alinear: 'der' as const,
      render: (i: ItemInventario) => (
        <div className="flex justify-end gap-1.5">
          <Button tamano="sm" variante="secundario" onClick={() => abrir(i, 'entrada')}><ArrowDownToLine className="size-4" aria-hidden />Entrada</Button>
          <Button tamano="sm" variante="secundario" onClick={() => abrir(i, 'salida')}><ArrowUpFromLine className="size-4" aria-hidden />Salida</Button>
        </div>
      ),
    }] : []),
  ];

  const colMov: Columna<MovimientoInventario>[] = [
    { clave: 'producto', titulo: 'Producto', principal: true, render: (m) => <span className="font-medium">{m.producto}</span> },
    { clave: 'fecha', titulo: 'Fecha', render: (m) => <span className="tabular-nums">{fechaHora(m.fecha)}</span> },
    { clave: 'cantidad', titulo: 'Cantidad', render: (m) => <span className={`font-semibold tabular-nums ${m.cantidad > 0 ? 'text-ok-700' : 'text-carmesi-700'}`}>{m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}</span> },
    { clave: 'motivo', titulo: 'Motivo', render: (m) => m.motivo },
    { clave: 'usuario', titulo: 'Usuario', render: (m) => m.usuario },
  ];

  const bajos = items?.filter((i) => i.bajo).length ?? 0;

  return (
    <>
      <EncabezadoPagina
        titulo="Inventario"
        descripcion={items ? `${items.length} productos${bajos ? ` · ${bajos} con stock bajo` : ''}` : undefined}
      />
      {error && <AvisoError texto={error} />}

      <Card className="overflow-hidden">
        {items === null ? <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : items.length === 0 ? (
          <EmptyState icono={Boxes} titulo="No hay productos en el inventario" texto={esSuper && !sedeId ? 'Elige una sede en el encabezado para ver su inventario.' : undefined} />
        ) : (
          <DataTable columnas={columnas} filas={items} clave={(i) => i.productoId} />
        )}
      </Card>

      {puedeEditar && (
        <Card className="mt-4 overflow-hidden">
          <CardHeader titulo="Últimos movimientos" />
          {movimientos === null ? <div className="p-4"><Skeleton className="h-20" /></div> : movimientos.length === 0 ? (
            <EmptyState icono={History} titulo="Aún no hay movimientos" />
          ) : (
            <DataTable columnas={colMov} filas={movimientos} clave={(m) => m.id} />
          )}
        </Card>
      )}

      <Dialog abierto={!!dialogo} onCerrar={() => setDialogo(null)} titulo={form.tipo === 'entrada' ? 'Registrar entrada' : 'Registrar salida'}>
        {dialogo && (
          <form onSubmit={guardar} noValidate className="space-y-4">
            <p className="text-sm"><span className="font-semibold">{dialogo.nombre}</span> · stock actual {dialogo.stock}</p>
            {esSuper && (
              <Select etiqueta="Sede" value={form.sede} error={errores.sede} onChange={(e) => setForm({ ...form, sede: e.target.value })}>
                <option value="">Elige una sede</option>
                {sedes.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </Select>
            )}
            <Select etiqueta="Tipo" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
              <option value="entrada">Entrada (suma al stock)</option>
              <option value="salida">Salida (resta del stock)</option>
            </Select>
            <Input etiqueta="Cantidad" type="number" inputMode="numeric" min={1} step={1} value={form.cantidad} error={errores.cantidad} onChange={(e) => setForm({ ...form, cantidad: e.target.value })} />
            <Input etiqueta="Motivo" placeholder="Ej.: reposición de proveedor" value={form.motivo} error={errores.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })} />
            <div className="flex justify-end gap-2 pt-1">
              <Button variante="secundario" onClick={() => setDialogo(null)}>Cancelar</Button>
              <Button type="submit" variante="marino" cargando={guardando}>Guardar</Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
