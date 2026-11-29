'use client';
// Página de inicio: presenta el salón y muestra el catálogo que viene de la API.
import { Clock, MapPin, PackageSearch, ScissorsLineDashed, Timer, CalendarCheck, UserRoundCheck } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SEDES } from '@/components/sitio/sedes';
import { estiloBoton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Reveal } from '@/components/ui/reveal';
import { Skeleton } from '@/components/ui/skeleton';
import { api, soles, type Producto, type Servicio } from '@/lib/api';

const PASOS = [
  { icono: ScissorsLineDashed, titulo: 'Elige el servicio', texto: 'Mira precios y duración antes de decidir.' },
  { icono: UserRoundCheck, titulo: 'Escoge estilista y horario', texto: 'Solo ves los turnos que están libres de verdad.' },
  { icono: CalendarCheck, titulo: 'Confirma y paga', texto: 'Te guardamos el turno 5 minutos mientras confirmas.' },
];

function Seccion({ id, titulo, texto, children }: { id: string; titulo: string; texto?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12">
      <Reveal>
        <h2 className="font-serif text-2xl font-semibold text-marino-700 sm:text-3xl">{titulo}</h2>
        {texto && <p className="mt-1.5 max-w-xl text-suave">{texto}</p>}
      </Reveal>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export default function Inicio() {
  const [servicios, setServicios] = useState<Servicio[] | null>(null);
  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [errorServicios, setErrorServicios] = useState('');

  useEffect(() => {
    api.servicios().then(setServicios).catch((e) => { setErrorServicios(e.message); setServicios([]); });
    api.productos().then(setProductos).catch(() => setProductos([]));
  }, []);

  const categorias = [...new Set((servicios ?? []).map((s) => s.categoria))];

  return (
    <>
      <section className="malla-suave border-b border-borde">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div>
            <p className="text-sm font-semibold text-carmesi-700">Ayacucho · 2 sedes</p>
            <h1 className="mt-3 font-serif text-4xl font-semibold leading-tight text-marino-800 sm:text-5xl">
              Reserva tu cita sin esperar respuesta por WhatsApp
            </h1>
            <p className="mt-4 max-w-lg text-lg text-suave">
              Elige servicio, estilista y un horario libre. Confirmas en un minuto y llegas con tu turno asegurado.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/reservar" className={estiloBoton('primario', 'lg')}>Reservar cita</Link>
              <Link href="/#servicios" className={estiloBoton('secundario', 'lg')}>Ver servicios</Link>
            </div>
          </div>
          <div className="flex justify-center md:justify-end">
            <div className="rounded-3xl border border-borde bg-white p-6 shadow-flota">
              <Image src="/logo-anycolor.png" alt="Logo de AnyColor Salón" width={260} height={260} priority className="size-48 sm:size-60" />
            </div>
          </div>
        </div>
      </section>

      <Seccion id="como-funciona" titulo="Cómo funciona">
        <ol className="grid gap-4 md:grid-cols-3">
          {PASOS.map((p, i) => (
            <li key={p.titulo}>
              <Reveal retraso={i * 0.08}>
                <Card className="h-full p-5">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-marino-50 text-marino-700">
                      <p.icono className="size-5" aria-hidden />
                    </span>
                    <span className="text-xs font-semibold text-suave">Paso {i + 1}</span>
                  </div>
                  <h3 className="mt-3 font-semibold">{p.titulo}</h3>
                  <p className="mt-1 text-sm text-suave">{p.texto}</p>
                </Card>
              </Reveal>
            </li>
          ))}
        </ol>
      </Seccion>

      <Seccion id="servicios" titulo="Servicios" texto="Precios en soles. La duración incluye la atención completa.">
        {errorServicios && <p role="alert" className="mb-4 rounded-lg bg-error-50 p-3 text-sm text-error-700">No se pudo cargar el catálogo: {errorServicios}</p>}
        {servicios === null ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        ) : servicios.length === 0 ? (
          !errorServicios && <Card><EmptyState icono={ScissorsLineDashed} titulo="Aún no hay servicios publicados" /></Card>
        ) : (
          <div className="space-y-6">
            {categorias.map((cat) => (
              <div key={cat}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-carmesi-700">{cat}</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {servicios.filter((s) => s.categoria === cat).map((s) => (
                    <Card key={s.id} className="flex items-start justify-between gap-3 p-4">
                      <div>
                        <p className="font-semibold">{s.nombre}</p>
                        <p className="mt-1 flex items-center gap-1 text-sm text-suave"><Clock className="size-3.5" aria-hidden />{s.duracionMin} min</p>
                      </div>
                      <p className="whitespace-nowrap font-semibold text-marino-700">{soles(s.precio)}</p>
                    </Card>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Seccion>

      <Seccion id="productos" titulo="Productos" texto="Cuidado capilar que usamos y vendemos en el salón.">
        {productos === null ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        ) : productos.length === 0 ? (
          <Card><EmptyState icono={PackageSearch} titulo="Pronto tendremos productos para ti" texto="Consulta en tu próxima visita por la disponibilidad en sede." /></Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {productos.map((p) => (
              <Card key={p.id} className="flex flex-col p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-suave">{p.categoria}</p>
                <p className="mt-1 font-semibold">{p.nombre}</p>
                {p.descripcion && <p className="mt-1 line-clamp-2 text-sm text-suave">{p.descripcion}</p>}
                <p className="mt-auto pt-3 font-semibold text-marino-700">{soles(p.precio)}</p>
              </Card>
            ))}
          </div>
        )}
      </Seccion>

      <Seccion id="sedes" titulo="Nuestras sedes">
        <div className="grid gap-3 sm:grid-cols-2">
          {SEDES.map((s) => (
            <Card key={s.nombre} className="flex items-start gap-3 p-5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-carmesi-50 text-carmesi-700">
                <MapPin className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-semibold">{s.nombre}</p>
                <p className="text-sm text-suave">{s.direccion}</p>
              </div>
            </Card>
          ))}
        </div>
        <p className="mt-4 flex items-center gap-1.5 text-sm text-suave"><Timer className="size-4" aria-hidden />Tu horario se bloquea 5 minutos mientras confirmas la reserva.</p>
      </Seccion>
    </>
  );
}
