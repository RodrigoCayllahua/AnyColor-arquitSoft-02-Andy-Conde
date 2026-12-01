'use client';
// Citas de la clienta: las 1-2 próximas destacadas, el resto en un desplegable y el historial.
// Se actualiza sola cuando el salón cambia algo de sus citas (evento "agenda" en vivo).
import { CalendarX2, CreditCard, History, MapPin, QrCode } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReciboQR, type DatosRecibo } from '@/components/sitio/recibo-qr';
import { Acordeon } from '@/components/ui/acordeon';
import { Badge } from '@/components/ui/badge';
import { Button, estiloBoton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { api, fechaDeDia, fechaHora, soles, type Sede } from '@/lib/api';
import { diaDeLima, horaCorta, reservas, type CitaDetalle } from '@/lib/api-reservas';
import { cn } from '@/lib/cn';
import { obtenerSesion } from '@/lib/sesion';
import { conectarTiempoReal } from '@/lib/tiempo-real';

/** Chips del estado de la cita, en palabras de la clienta. */
function EstadoCita({ c }: { c: CitaDetalle }) {
  const e = c.estadoAgenda;
  const chips: { tipo: string; texto: string }[] = [];
  if (c.estado === 'cancelada' || e === 'cancelada') chips.push({ tipo: 'cancelada', texto: 'Cancelada' });
  else if (e === 'en_atencion' || c.estado === 'en_atencion') chips.push({ tipo: 'en_atencion', texto: 'En atención' });
  else if (e === 'finalizada' || e === 'cobrada' || c.estado === 'finalizada') chips.push({ tipo: 'finalizada', texto: 'Atendida' });
  else chips.push({ tipo: 'confirmada', texto: 'Confirmada' });
  if (c.estado !== 'cancelada') {
    if ((c.adelanto ?? 0) > 0 || c.pago === 'aprobado') chips.push({ tipo: 'pagado', texto: c.adelanto ? `Adelanto ${soles(c.adelanto)}` : 'Pagado' });
    if ((c.porCobrar ?? 0) > 0 && ['pagado_adelantado', 'espera_por_cobrar', 'en_atencion'].includes(e ?? '')) {
      chips.push({ tipo: 'pendiente', texto: `Por pagar en el salón ${soles(c.porCobrar ?? 0)}` });
    }
    if (c.pago === 'rechazado') chips.push({ tipo: 'rechazado', texto: 'Pago rechazado' });
  }
  return (
    <span className="flex flex-wrap gap-1.5">
      {chips.map((x) => <Badge key={x.texto} tipo={x.tipo}>{x.texto}</Badge>)}
    </span>
  );
}

function ListaServicios({ c, compacta }: { c: CitaDetalle; compacta?: boolean }) {
  const items = c.servicios?.length ? c.servicios : [{ id: c.id, nombre: c.servicio, precio: c.precio, origen: 'reserva' as const }];
  if (compacta) return <p className="truncate text-sm">{items.map((s) => s.nombre).join(' + ')}</p>;
  return (
    <ul className="divide-y divide-borde text-sm">
      {items.map((s) => (
        <li key={s.id} className="flex items-center justify-between gap-3 py-1.5">
          <span className="min-w-0 truncate">
            {s.nombre}
            {s.origen === 'agregado' && <span className="ml-1.5 rounded-full bg-aviso-50 px-1.5 py-0.5 text-[11px] font-semibold text-aviso-700">agregado en el salón</span>}
          </span>
          <span className="shrink-0 tabular-nums text-suave">{soles(s.precio)}</span>
        </li>
      ))}
    </ul>
  );
}

export default function MisCitas() {
  const router = useRouter();
  const avisar = useToast();
  const [citas, setCitas] = useState<CitaDetalle[] | null>(null);
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [error, setError] = useState('');
  const [pagando, setPagando] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [porCancelar, setPorCancelar] = useState<CitaDetalle | null>(null);
  const [abriendo, setAbriendo] = useState<string | null>(null);
  const [recibo, setRecibo] = useState<DatosRecibo | null>(null);

  const cargar = useCallback(() => reservas.misCitas().then(setCitas).catch((e) => { setError(e.message); setCitas((c) => c ?? []); }), []);

  useEffect(() => {
    if (obtenerSesion()?.usuario.rol !== 'CLIENTE') { router.push('/ingresar'); return; }
    cargar();
    api.sedes().then(setSedes).catch(() => setSedes([]));
  }, [router, cargar]);

  const { proximas, otras, historial } = useMemo(() => {
    const lista = citas ?? [];
    const ahora = Date.now();
    const activa = (c: CitaDetalle) => ['pendiente', 'confirmada', 'en_atencion'].includes(c.estado) && Date.parse(c.fin) > ahora;
    const vigentes = lista.filter((c) => !c.atencion && activa(c)).sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
    const resto = lista
      .filter((c) => !c.atencion && !activa(c))
      .sort((a, b) => Date.parse(b.inicio) - Date.parse(a.inicio));
    return {
      proximas: vigentes.slice(0, 2),
      otras: [...vigentes.slice(2), ...resto],
      historial: lista.filter((c) => c.atencion),
    };
  }, [citas]);

  // En vivo: un evento de agenda de las sedes de sus citas vuelve a pedir la lista (con espera de 400 ms)
  const sedesVivas = useMemo(() => {
    const nombres = new Set(proximas.map((c) => c.sede));
    return sedes.filter((s) => nombres.has(s.nombre)).map((s) => s.id).sort().join(',');
  }, [proximas, sedes]);
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!sedesVivas) return;
    const recargar = () => { clearTimeout(espera.current); espera.current = setTimeout(cargar, 400); };
    const cierres = sedesVivas.split(',').map((sedeId) => conectarTiempoReal({ sedeId, solo: 'agenda' }, { onEvento: recargar, onReconexion: recargar }));
    return () => { cierres.forEach((c) => c()); clearTimeout(espera.current); };
  }, [sedesVivas, cargar]);

  async function cancelar(c: CitaDetalle) {
    setCancelando(c.id);
    try {
      await api.cambiarEstado(c.id, 'cancelar');
      avisar('Cita cancelada. El horario quedó libre para otra persona.');
      setPorCancelar(null);
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCancelando(null);
    }
  }

  async function pagar(id: string) {
    setError('');
    setPagando(id);
    try {
      const { urlPago } = await api.pagar(id);
      // Se agrega la cita para que el checkout muestre el resumen antes de que exista el recibo
      window.location.href = `${urlPago}${urlPago.includes('?') ? '&' : '?'}citaId=${encodeURIComponent(id)}`;
    } catch (e) {
      setError((e as Error).message);
      setPagando(null);
    }
  }

  /** Pide el recibo a la API; si no responde, arma uno con los datos de la cita cuando ya trae el código. */
  async function verRecibo(c: CitaDetalle) {
    setAbriendo(c.id);
    setError('');
    try {
      if (!c.pagoId) throw new Error('sin pago');
      const r = await api.recibo(c.pagoId);
      setRecibo({ codigo: r.codigo, monto: r.monto, fecha: r.fecha, servicio: r.cita.servicio, estilista: r.cita.estilista, sede: r.cita.sede, inicio: r.cita.inicio });
    } catch {
      if (c.pagoCodigo) setRecibo({ codigo: c.pagoCodigo, monto: c.adelanto || c.precio, servicio: c.servicio, estilista: c.estilista, sede: c.sede, inicio: c.inicio });
      else setError('No se pudo cargar el recibo. Intenta de nuevo en un momento.');
    } finally {
      setAbriendo(null);
    }
  }

  const acciones = (c: CitaDetalle) => {
    const activa = ['pendiente', 'confirmada'].includes(c.estado);
    const pagada = c.pago === 'aprobado';
    const montoReserva = (c.servicios ?? []).filter((s) => s.origen === 'reserva').reduce((t, s) => t + s.precio, 0) || c.precio;
    if (!activa && !(pagada && c.estado !== 'cancelada')) return null;
    return (
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-borde pt-3">
        {pagada && (
          <Button variante="secundario" tamano="sm" cargando={abriendo === c.id} onClick={() => verRecibo(c)}>
            <QrCode className="size-4" aria-hidden />Ver recibo
          </Button>
        )}
        {activa && !pagada && (
          <Button variante="primario" tamano="sm" cargando={pagando === c.id} onClick={() => pagar(c.id)}>
            <CreditCard className="size-4" aria-hidden />
            {c.pago === 'rechazado' ? `Reintentar adelanto ${soles(montoReserva)}` : `Pagar adelanto ${soles(montoReserva)}`}
          </Button>
        )}
        {activa && <Button variante="peligro" tamano="sm" onClick={() => setPorCancelar(c)}>Cancelar cita</Button>}
      </div>
    );
  };

  return (
    <div className="tema-claro fondo-claro min-h-dvh pb-24 md:pb-0">
      <section className="mx-auto max-w-3xl px-4 py-8 sm:py-14">
        <div className="flex items-end justify-between gap-3">
          <h1 className="display font-serif text-4xl sm:text-6xl">Mis citas</h1>
          <Link href="/reservar" className={estiloBoton('primario', 'sm')}>Nueva reserva</Link>
        </div>
        {error && <p role="alert" className="mt-4 rounded-xl bg-error-50 p-3 text-sm text-error-700">{error}</p>}

        <div className="mt-8 space-y-3" aria-live="polite">
          {citas === null && [0, 1].map((i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
          {citas !== null && proximas.length === 0 && (
            <Card>
              <EmptyState
                icono={CalendarX2}
                titulo="No tienes citas próximas"
                texto="Reserva en un minuto: eliges tus servicios, la estilista y el horario."
                accion={<Link href="/reservar" className={estiloBoton('primario', 'md')}>Reservar cita</Link>}
              />
            </Card>
          )}
          {proximas.map((c, n) => {
            const dia = diaDeLima(c.inicio);
            return (
              <Card key={c.id} className={cn('p-4 sm:p-5', n === 0 && 'ring-1 ring-[#7AA7FF]/60')}>
                <div className="flex gap-4">
                  <div className={cn('flex w-16 shrink-0 flex-col items-center justify-center rounded-2xl py-2 leading-none', n === 0 ? 'bg-boton text-white' : 'bg-marino-50 text-marino-700')}>
                    <span className="text-[11px] font-medium first-letter:uppercase opacity-80">{fechaDeDia(dia, { weekday: 'short' }).replace('.', '')}</span>
                    <span className="mt-1 font-serif text-3xl tabular-nums">{Number(dia.slice(8))}</span>
                    <span className="mt-1 text-[11px] opacity-80">{fechaDeDia(dia, { month: 'short' }).replace('.', '')}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        {n === 0 && <p className="text-xs font-semibold text-marino-700">Tu próxima cita</p>}
                        <p className="text-lg font-semibold tabular-nums">{horaCorta(c.inicio)} – {horaCorta(c.fin)}</p>
                        <p className="text-sm text-suave">con {c.estilista}</p>
                      </div>
                      <EstadoCita c={c} />
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-sm text-suave"><MapPin className="size-3.5" aria-hidden />{c.sede}</p>
                  </div>
                </div>
                <div className="mt-3 rounded-xl bg-white/60 px-3 py-1">
                  <ListaServicios c={c} />
                </div>
                {acciones(c)}
              </Card>
            );
          })}

          {otras.length > 0 && (
            <Acordeon titulo="Ver todas" resumen={`${otras.length} ${otras.length === 1 ? 'cita más' : 'citas más'}, incluidas las pasadas y canceladas`} icono={CalendarX2}>
              <ul className="divide-y divide-borde">
                {otras.map((c) => (
                  <li key={c.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold first-letter:uppercase">{fechaDeDia(diaDeLima(c.inicio), { weekday: 'short', day: 'numeric', month: 'short' })} · {horaCorta(c.inicio)}</p>
                        <ListaServicios c={c} compacta />
                        <p className="text-xs text-suave">con {c.estilista} · {c.sede}</p>
                      </div>
                      <EstadoCita c={c} />
                    </div>
                    {acciones(c)}
                  </li>
                ))}
              </ul>
            </Acordeon>
          )}
        </div>

        {historial.length > 0 && (
          <div className="mt-14">
            <h2 className="display flex items-center gap-2.5 font-serif text-3xl sm:text-4xl"><History className="size-6 text-marino-700" aria-hidden />Historial</h2>
            <p className="mt-2 text-sm text-suave">Lo que te atendimos y cómo se cobró.</p>
            <ul className="mt-6 space-y-3">
              {historial.map((c) => c.atencion && (
                <li key={c.id}>
                  <Card className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{c.servicio}</p>
                        <p className="text-sm text-suave">con {c.estilista} · {c.sede}</p>
                      </div>
                      <Badge tipo="finalizada" />
                    </div>
                    <p className="mt-1 text-xs text-suave">{fechaHora(c.atencion.fecha)} · pagó con {c.atencion.metodoPago}</p>
                    <ul className="mt-3 divide-y divide-borde border-y border-borde text-sm">
                      {c.atencion.items.map((i, n) => (
                        <li key={n} className="flex justify-between gap-3 py-2"><span>{i.cantidad} × {i.descripcion}</span><span className="tabular-nums">{soles(i.subtotal)}</span></li>
                      ))}
                    </ul>
                    <dl className="mt-3 space-y-1 text-sm">
                      <div className="flex justify-between"><dt className="text-suave">Total</dt><dd className="font-semibold tabular-nums">{soles(c.atencion.total)}</dd></div>
                      <div className="flex justify-between"><dt className="text-suave">Adelanto pagado en línea</dt><dd className="tabular-nums text-ok-700">− {soles(c.atencion.adelanto)}</dd></div>
                      <div className="flex justify-between"><dt className="text-suave">Saldo cobrado en caja</dt><dd className="tabular-nums">{soles(c.atencion.saldo)}</dd></div>
                    </dl>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        )}

        <Dialog abierto={!!recibo} onCerrar={() => setRecibo(null)} titulo="Recibo de pago">
          {recibo && <ReciboQR datos={recibo} />}
        </Dialog>

        <Dialog abierto={!!porCancelar} onCerrar={() => setPorCancelar(null)} titulo="¿Cancelar la cita?">
          {porCancelar && (
            <>
              <p className="text-sm">
                {porCancelar.servicio} con {porCancelar.estilista}, <span className="first-letter:uppercase">{fechaDeDia(diaDeLima(porCancelar.inicio), { weekday: 'long', day: 'numeric', month: 'long' })}</span> a las {horaCorta(porCancelar.inicio)}.
              </p>
              <p className="mt-2 text-sm text-suave">El horario quedará libre para otra persona al instante.</p>
              <div className="mt-5 flex justify-end gap-2">
                <Button variante="secundario" onClick={() => setPorCancelar(null)}>Mantener cita</Button>
                <Button variante="peligro" cargando={cancelando === porCancelar.id} onClick={() => cancelar(porCancelar)}>Sí, cancelar</Button>
              </div>
            </>
          )}
        </Dialog>
      </section>
    </div>
  );
}
