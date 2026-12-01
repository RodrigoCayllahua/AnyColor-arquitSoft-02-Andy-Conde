'use client';
// Agenda del día: la API decide qué ve cada rol (la estilista solo lo suyo, el personal de sede su sede).
// Se actualiza sola: cada evento "agenda" de la sede vuelve a pedir las citas, sin refrescar.
import { CalendarOff, ChevronLeft, ChevronRight, LayoutGrid, List } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGestion } from '@/components/gestion/contexto';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { api, fechaDeDia, hoyEnLima, soles, type Servicio } from '@/lib/api';
import { horaCorta, reservas, sumarDias, type CitaDetalle, type ServicioDeCita } from '@/lib/api-reservas';
import { cn } from '@/lib/cn';
import { useTiempoReal } from '@/lib/tiempo-real';
import { CitaAgenda, type AccionEstado } from './cita-agenda';
import { DialogoAgregarServicio } from './dialogo-agregar-servicio';

const ROLES_CAJA = ['CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN'];
const TEXTO_ACCION: Record<AccionEstado, string> = { iniciar: 'Atención iniciada', finalizar: 'Atención finalizada', cancelar: 'Cita cancelada' };

export default function Agenda() {
  const { sesion, sedes, sedeId, esSuper } = useGestion();
  const toast = useToast();
  const router = useRouter();
  const [fecha, setFecha] = useState(hoyEnLima());
  const [citas, setCitas] = useState<CitaDetalle[] | null>(null);
  const [error, setError] = useState('');
  const [vista, setVista] = useState<'lista' | 'tarjetas'>('lista');
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [agregarA, setAgregarA] = useState<CitaDetalle | null>(null);
  const [porQuitar, setPorQuitar] = useState<{ c: CitaDetalle; s: ServicioDeCita } | null>(null);
  const [porCancelar, setPorCancelar] = useState<CitaDetalle | null>(null);
  const [quitando, setQuitando] = useState(false);
  const [nuevas, setNuevas] = useState<Set<string>>(new Set());
  const conocidas = useRef<Set<string> | null>(null);
  const puedeCobrar = ROLES_CAJA.includes(sesion.usuario.rol);

  /** silenciosa: sin esqueleto, para las recargas en vivo. */
  const cargar = useCallback((silenciosa = false) => {
    if (!silenciosa) { setCitas(null); conocidas.current = null; }
    return reservas.agenda(fecha)
      .then((lista) => {
        setError('');
        setCitas(lista);
        // Resalta unos segundos las citas que aparecieron en vivo
        const previas = conocidas.current;
        conocidas.current = new Set(lista.map((c) => c.id));
        if (previas) {
          const recientes = lista.filter((c) => !previas.has(c.id)).map((c) => c.id);
          if (recientes.length) {
            setNuevas(new Set(recientes));
            setTimeout(() => setNuevas(new Set()), 4000);
          }
        }
      })
      .catch((e) => { setError(e.message); setCitas((c) => c ?? []); });
  }, [fecha]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { api.servicios().then(setServicios).catch(() => setServicios([])); }, []);

  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const recargar = useCallback(() => {
    clearTimeout(espera.current);
    espera.current = setTimeout(() => cargar(true), 250);
  }, [cargar]);
  useEffect(() => () => clearTimeout(espera.current), []);

  const conexion = useTiempoReal(
    { sedeId: sedeId || undefined, fecha, solo: 'agenda' },
    { onEvento: (e) => { if (e.tipo === 'agenda') recargar(); }, onReconexion: recargar },
  );

  const cambiarEstado = useCallback(async (c: CitaDetalle, a: AccionEstado) => {
    setOcupada(c.id);
    try {
      await api.cambiarEstado(c.id, a);
      toast(TEXTO_ACCION[a]);
      setPorCancelar(null);
      await cargar(true);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setOcupada(null);
    }
  }, [cargar, toast]);

  const onEstado = useCallback((c: CitaDetalle, a: AccionEstado) => {
    if (a === 'cancelar') setPorCancelar(c);
    else void cambiarEstado(c, a);
  }, [cambiarEstado]);
  const onAgregar = useCallback((c: CitaDetalle) => setAgregarA(c), []);
  const onQuitar = useCallback((c: CitaDetalle, s: ServicioDeCita) => setPorQuitar({ c, s }), []);
  const onCobrar = useCallback((c: CitaDetalle) => router.push(`/gestion/ventas?citaId=${encodeURIComponent(c.id)}`), [router]);

  async function quitar() {
    if (!porQuitar) return;
    setQuitando(true);
    try {
      await reservas.quitarServicio(porQuitar.c.id, porQuitar.s.id);
      toast(`Se quitó ${porQuitar.s.nombre}`);
      setPorQuitar(null);
      await cargar(true);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setQuitando(false);
    }
  }

  // El superadministrador puede mirar una sola sede desde el selector de la barra
  const nombreSede = esSuper && sedeId ? sedes.find((s) => s.id === sedeId)?.nombre : undefined;
  const visibles = useMemo(
    () => (citas ?? []).filter((c) => !nombreSede || c.sede === nombreSede).sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio)),
    [citas, nombreSede],
  );
  const activas = visibles.filter((c) => c.estado !== 'cancelada');
  const porCobrar = activas.reduce((t, c) => t + (c.porCobrar ?? 0), 0);
  const descripcion = citas
    ? `${activas.length} ${activas.length === 1 ? 'cita activa' : 'citas activas'} · ${soles(activas.reduce((t, c) => t + c.precio, 0))} estimados${porCobrar ? ` · ${soles(porCobrar)} por cobrar` : ''}`
    : undefined;

  return (
    <>
      <EncabezadoPagina
        titulo="Agenda"
        descripcion={descripcion}
        acciones={
          <>
            <span className="flex items-center gap-1.5 text-xs font-medium text-suave" title="La agenda se actualiza sola">
              <span className="relative flex size-2" aria-hidden>
                {conexion === 'en_vivo' && <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/50 [animation-duration:2s]" />}
                <span className={cn('relative size-2 rounded-full', conexion === 'en_vivo' ? 'bg-emerald-500' : 'bg-amber-500')} />
              </span>
              {conexion === 'en_vivo' ? 'En vivo' : 'Conectando…'}
            </span>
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
              <Button variante="secundario" tamano="md" aria-label="Día anterior" onClick={() => setFecha(sumarDias(fecha, -1))}><ChevronLeft className="size-4" aria-hidden /></Button>
              <input
                type="date"
                aria-label="Fecha de la agenda"
                value={fecha}
                onChange={(e) => e.target.value && setFecha(e.target.value)}
                className="h-10 rounded-lg border border-borde bg-superficie px-3 text-sm"
              />
              <Button variante="secundario" tamano="md" aria-label="Día siguiente" onClick={() => setFecha(sumarDias(fecha, 1))}><ChevronRight className="size-4" aria-hidden /></Button>
            </div>
          </>
        }
      />
      <p className="-mt-2 mb-4 text-sm text-suave first-letter:uppercase">
        {fechaDeDia(fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}{nombreSede ? ` · ${nombreSede}` : ''}
      </p>
      {error && <AvisoError texto={error} />}

      {citas === null ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : visibles.length === 0 ? (
        <Card><EmptyState icono={CalendarOff} titulo="No hay citas para este día" texto="Las nuevas reservas aparecen aquí solas, sin refrescar." /></Card>
      ) : (
        <div className={cn(vista === 'lista' ? 'space-y-2' : 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3')}>
          {visibles.map((c) => (
            <CitaAgenda
              key={c.id}
              c={c}
              vista={vista}
              nueva={nuevas.has(c.id)}
              ocupada={ocupada === c.id}
              puedeCobrar={puedeCobrar}
              onEstado={onEstado}
              onAgregar={onAgregar}
              onQuitar={onQuitar}
              onCobrar={onCobrar}
            />
          ))}
        </div>
      )}

      <DialogoAgregarServicio
        cita={agregarA}
        servicios={servicios}
        puedeCobrar={puedeCobrar}
        onCerrar={() => setAgregarA(null)}
        onListo={(c, nombre, cobrar) => {
          setAgregarA(null);
          toast(`Se agregó ${nombre}; queda por cobrar`);
          if (cobrar) onCobrar(c);
          else void cargar(true);
        }}
      />

      <Dialog abierto={!!porQuitar} onCerrar={() => setPorQuitar(null)} titulo="¿Quitar el servicio extra?">
        {porQuitar && (
          <>
            <p className="text-sm">Se quitará <strong>{porQuitar.s.nombre}</strong> ({soles(porQuitar.s.precio)}) de la cita de {porQuitar.c.cliente} y la cita se acortará.</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variante="secundario" onClick={() => setPorQuitar(null)}>No, mantener</Button>
              <Button variante="peligro" cargando={quitando} onClick={quitar}>Quitar</Button>
            </div>
          </>
        )}
      </Dialog>

      <Dialog abierto={!!porCancelar} onCerrar={() => setPorCancelar(null)} titulo="¿Cancelar la cita?">
        {porCancelar && (
          <>
            <p className="text-sm">{porCancelar.cliente}, {horaCorta(porCancelar.inicio)} con {porCancelar.estilista}. El horario quedará libre para reservar.</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variante="secundario" onClick={() => setPorCancelar(null)}>No, mantener</Button>
              <Button variante="peligro" cargando={ocupada === porCancelar.id} onClick={() => cambiarEstado(porCancelar, 'cancelar')}>Sí, cancelar</Button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
