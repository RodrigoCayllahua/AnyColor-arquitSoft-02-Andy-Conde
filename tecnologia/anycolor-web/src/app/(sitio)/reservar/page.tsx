'use client';
// Reserva en 4 pasos: servicio → estilista → horario (se bloquea 5 min) → confirmar.
import { Check, CheckCircle2, Clock, MapPin, Timer } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { api, fechaLarga, hora, hoyEnLima, precioFinal, soles, type Estilista, type Servicio, type Turno } from '@/lib/api';
import { cn } from '@/lib/cn';
import { obtenerSesion } from '@/lib/sesion';

const PASOS = ['Servicio', 'Estilista', 'Horario', 'Confirmar'];
const BLOQUEO_SEG = 300;

const ESTILO_TURNO: Record<Turno['estado'], string> = {
  libre: 'border-marino-200 bg-white text-marino-700 hover:border-marino-700 hover:bg-marino-50',
  ocupado: 'border-borde bg-fondo text-suave line-through',
  en_proceso: 'border-aviso-50 bg-aviso-50 text-aviso-700',
  pasado: 'border-borde bg-white text-suave/60',
};

function Progreso({ actual }: { actual: number }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Progreso de la reserva">
      {PASOS.map((p, i) => (
        <li key={p} className="flex flex-1 items-center gap-2 last:flex-none" aria-current={i === actual ? 'step' : undefined}>
          <span className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
            i < actual ? 'bg-marino-700 text-white' : i === actual ? 'bg-carmesi-600 text-white' : 'bg-marino-100 text-suave',
          )}>
            {i < actual ? <Check className="size-4" aria-hidden /> : i + 1}
          </span>
          <span className={cn('hidden text-sm font-medium sm:inline', i === actual ? 'text-texto' : 'text-suave')}>{p}</span>
          {i < PASOS.length - 1 && <span className={cn('h-px flex-1', i < actual ? 'bg-marino-700' : 'bg-borde')} />}
        </li>
      ))}
    </ol>
  );
}

function Opcion({ activa, onClick, children }: { activa: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-pressed={activa}
      onClick={onClick}
      className={cn(
        'rounded-lg border p-3 text-left text-sm transition-colors',
        activa ? 'border-carmesi-600 bg-carmesi-50' : 'border-borde bg-white hover:border-marino-200 hover:bg-fondo',
      )}
    >
      {children}
    </button>
  );
}

export default function Reservar() {
  const router = useRouter();
  const [servicios, setServicios] = useState<Servicio[] | null>(null);
  const [estilistas, setEstilistas] = useState<Estilista[] | null>(null);
  const [turnos, setTurnos] = useState<Turno[] | null>(null);
  const [servicio, setServicio] = useState<Servicio | null>(null);
  const [estilista, setEstilista] = useState<Estilista | null>(null);
  const [fecha, setFecha] = useState(hoyEnLima(1));
  const [bloqueo, setBloqueo] = useState<{ inicio: string; expiraEn: string } | null>(null);
  const [segundos, setSegundos] = useState(0);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [confirmando, setConfirmando] = useState(false);

  // Solo una clienta con sesión puede reservar.
  useEffect(() => {
    const sesion = obtenerSesion();
    if (!sesion || sesion.usuario.rol !== 'CLIENTE') router.push('/ingresar');
    else {
      api.servicios()
        .then((lista) => {
          setServicios(lista);
          // Si viene desde una tarjeta del inicio, el servicio ya queda elegido
          const elegido = new URLSearchParams(window.location.search).get('servicio');
          const previo = lista.find((s) => s.id === elegido);
          if (previo) setServicio(previo);
        })
        .catch((e) => { setError(e.message); setServicios([]); });
    }
  }, [router]);

  // Al elegir servicio, se cargan las estilistas que lo hacen.
  useEffect(() => {
    if (!servicio) return;
    setEstilistas(null);
    api.estilistas(servicio.id).then(setEstilistas).catch((e) => { setError(e.message); setEstilistas([]); });
  }, [servicio]);

  // Al tener servicio, estilista y fecha, se piden los horarios.
  const cargarTurnos = useCallback(() => {
    if (!servicio || !estilista) return;
    api.disponibilidad(servicio.id, estilista.id, fecha)
      .then((d) => setTurnos(d.turnos))
      .catch((e) => { setError(e.message); setTurnos([]); });
  }, [servicio, estilista, fecha]);
  useEffect(() => {
    setTurnos(null);
    cargarTurnos();
  }, [cargarTurnos]);

  // Cuenta regresiva del bloqueo de 5 minutos.
  useEffect(() => {
    if (!bloqueo) return;
    const reloj = setInterval(() => {
      const restante = Math.max(0, Math.round((new Date(bloqueo.expiraEn).getTime() - Date.now()) / 1000));
      setSegundos(restante);
      if (restante === 0) {
        setBloqueo(null);
        setError('Se acabaron los 5 minutos. Elige el horario otra vez.');
        cargarTurnos();
      }
    }, 1000);
    return () => clearInterval(reloj);
  }, [bloqueo, cargarTurnos]);

  async function elegirTurno(t: Turno) {
    if (!servicio || !estilista) return;
    setError('');
    try {
      const b = await api.bloquear(servicio.id, estilista.id, t.inicio);
      setSegundos(Math.max(0, Math.round((new Date(b.expiraEn).getTime() - Date.now()) / 1000)));
      setBloqueo(b);
    } catch (e) {
      setError((e as Error).message);     // por ejemplo: "Otra persona está reservando este horario" (409)
      cargarTurnos();
    }
  }

  async function confirmar() {
    if (!servicio || !estilista || !bloqueo) return;
    setConfirmando(true);
    try {
      await api.confirmar(servicio.id, estilista.id, bloqueo.inicio);
      setMensaje(`${servicio.nombre} con ${estilista.nombre}, el ${fechaLarga(bloqueo.inicio)} a las ${hora(bloqueo.inicio)}.`);
      setBloqueo(null);
    } catch (e) {
      setError((e as Error).message);
      setBloqueo(null);
      cargarTurnos();
    } finally {
      setConfirmando(false);
    }
  }

  if (mensaje) {
    return (
      <section className="mx-auto max-w-lg px-4 py-12 sm:py-20">
        <Card className="p-8 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-ok-50 text-ok-700">
            <CheckCircle2 className="size-7" aria-hidden />
          </span>
          <h1 className="mt-4 font-serif text-2xl font-semibold text-marino-800">Tu cita quedó confirmada</h1>
          <p className="mt-2 text-sm text-suave">{mensaje}</p>
          <Button variante="marino" className="mt-6" onClick={() => router.push('/mis-citas')}>Ver mis citas</Button>
        </Card>
      </section>
    );
  }

  const paso = !servicio ? 0 : !estilista ? 1 : !bloqueo ? 2 : 3;
  const categorias = [...new Set((servicios ?? []).map((s) => s.categoria))];
  const minutos = Math.floor(segundos / 60);
  const tiempo = `${minutos}:${String(segundos % 60).padStart(2, '0')}`;

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <h1 className="font-serif text-3xl font-semibold text-marino-800">Reservar una cita</h1>
      <div className="mt-5"><Progreso actual={paso} /></div>

      {error && <p role="alert" className="mt-5 rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="font-semibold">1. Elige el servicio</h2>
            {servicios === null ? <Skeleton className="mt-3 h-24" /> : (
              <div className="mt-3 space-y-4">
                {categorias.map((cat) => (
                  <div key={cat}>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-carmesi-700">{cat}</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {servicios.filter((s) => s.categoria === cat).map((s) => (
                        <Opcion
                          key={s.id}
                          activa={servicio?.id === s.id}
                          onClick={() => { setServicio(s); setEstilista(null); setTurnos(null); setBloqueo(null); }}
                        >
                          <span className="block font-semibold">{s.nombre}</span>
                          <span className="mt-0.5 flex items-center justify-between text-suave">
                            <span className="flex items-center gap-1"><Clock className="size-3.5" aria-hidden />{s.duracionMin} min</span>
                            <span className="font-semibold text-marino-700">
                              {s.precioOferta != null && s.precioOferta < s.precio && <s className="mr-1.5 text-xs font-normal text-suave">{soles(s.precio)}</s>}
                              {soles(precioFinal(s))}
                            </span>
                          </span>
                        </Opcion>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {servicio && (
            <Card className="p-5">
              <h2 className="font-semibold">2. Elige la estilista</h2>
              {estilistas === null ? <Skeleton className="mt-3 h-16" /> : estilistas.length === 0 ? (
                <p className="mt-3 text-sm text-suave">Por ahora no hay estilistas disponibles para este servicio.</p>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {estilistas.map((e) => (
                    <Opcion key={e.id} activa={estilista?.id === e.id} onClick={() => { setEstilista(e); setBloqueo(null); }}>
                      <span className="block font-semibold">{e.nombre}</span>
                      <span className="mt-0.5 flex items-center gap-1 text-suave"><MapPin className="size-3.5" aria-hidden />{e.sede}</span>
                    </Opcion>
                  ))}
                </div>
              )}
            </Card>
          )}

          {estilista && (
            <Card className="p-5">
              <h2 className="font-semibold">3. Elige fecha y hora</h2>
              <div className="mt-3 max-w-[12rem]">
                <Input etiqueta="Fecha" type="date" value={fecha} min={hoyEnLima()} onChange={(e) => { setFecha(e.target.value); setBloqueo(null); }} />
              </div>
              {turnos === null ? <Skeleton className="mt-4 h-24" /> : turnos.length === 0 ? (
                <p className="mt-4 text-sm text-suave">No hay horarios para este día. Prueba con otra fecha.</p>
              ) : (
                <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
                  {turnos.map((t) => {
                    const elegido = bloqueo?.inicio === t.inicio;
                    return (
                      <button
                        key={t.inicio}
                        disabled={t.estado !== 'libre' || !!bloqueo}
                        onClick={() => elegirTurno(t)}
                        aria-label={`${hora(t.inicio)}, ${t.estado.replace('_', ' ')}`}
                        className={cn(
                          'h-10 rounded-lg border text-sm font-semibold transition-colors disabled:cursor-not-allowed',
                          elegido ? 'border-carmesi-600 bg-carmesi-600 text-white' : ESTILO_TURNO[t.estado],
                        )}
                      >
                        {hora(t.inicio)}
                      </button>
                    );
                  })}
                </div>
              )}
              <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave">
                <li className="flex items-center gap-1.5"><span className="size-3 rounded border border-marino-200 bg-white" />Libre</li>
                <li className="flex items-center gap-1.5"><span className="size-3 rounded border border-borde bg-fondo" />Ocupado</li>
                <li className="flex items-center gap-1.5"><span className="size-3 rounded bg-aviso-50 ring-1 ring-aviso-700/30" />En proceso por otra persona</li>
                <li className="flex items-center gap-1.5"><span className="size-3 rounded border border-borde bg-white" />Ya pasó</li>
              </ul>
            </Card>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card className={cn('p-5', bloqueo && 'border-carmesi-600')}>
            <h2 className="font-semibold">Tu reserva</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-suave">Servicio</dt><dd className="text-right font-medium">{servicio?.nombre ?? '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-suave">Estilista</dt><dd className="text-right font-medium">{estilista?.nombre ?? '—'}</dd></div>
              <div className="flex justify-between gap-3">
                <dt className="text-suave">Horario</dt>
                <dd className="text-right font-medium first-letter:uppercase">{bloqueo ? `${fechaLarga(bloqueo.inicio)}, ${hora(bloqueo.inicio)}` : '—'}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-borde pt-2">
                <dt className="text-suave">Total</dt><dd className="font-semibold text-marino-700">{servicio ? soles(precioFinal(servicio)) : '—'}</dd>
              </div>
            </dl>
            {bloqueo ? (
              <>
                <div className="mt-4" role="timer" aria-label={`Tiempo restante ${tiempo}`}>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-carmesi-700">
                    <Timer className="size-4" aria-hidden />Horario guardado por {tiempo}
                  </p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-carmesi-100">
                    <div className="h-full bg-carmesi-600 transition-[width] duration-1000 ease-linear" style={{ width: `${(segundos / BLOQUEO_SEG) * 100}%` }} />
                  </div>
                </div>
                <Button variante="primario" tamano="lg" className="mt-4 w-full" cargando={confirmando} onClick={confirmar}>Confirmar cita</Button>
              </>
            ) : (
              <p className="mt-4 text-xs text-suave">Al elegir un horario libre lo guardamos 5 minutos para que confirmes.</p>
            )}
          </Card>
        </aside>
      </div>
    </section>
  );
}
