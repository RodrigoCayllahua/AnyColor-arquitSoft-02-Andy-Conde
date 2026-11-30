'use client';
// Página de inicio: presenta el salón y muestra el catálogo que viene de la API.
import { CalendarCheck, Clock, PackageSearch, ScissorsLineDashed, UserRoundCheck } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { CarruselDestacados } from '@/components/sitio/carrusel-destacados';
import { estiloCategoria } from '@/components/sitio/categorias';
import { ahorro, enOferta, Precio } from '@/components/sitio/precio';
import { SeccionSedes, EstadoHorario } from '@/components/sitio/seccion-sedes';
import { estiloBoton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Reveal } from '@/components/ui/reveal';
import { Skeleton } from '@/components/ui/skeleton';
import { api, soles, type Producto, type Servicio } from '@/lib/api';

const PASOS = [
  { icono: ScissorsLineDashed, titulo: 'Elige el servicio', texto: 'Con precio y duración a la vista, antes de decidir.' },
  { icono: UserRoundCheck, titulo: 'Escoge estilista y horario', texto: 'Solo aparecen los turnos que están libres de verdad.' },
  { icono: CalendarCheck, titulo: 'Confirma y paga', texto: 'Te guardamos el turno 5 minutos mientras confirmas.' },
];

function Seccion({ id, titulo, texto, children, completa }: {
  id: string; titulo: string; texto?: string; children: React.ReactNode; completa?: boolean;
}) {
  return (
    <section id={id} className="scroll-mt-20 py-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal>
          <h2 className="font-serif text-3xl font-semibold text-marino-800 sm:text-4xl">{titulo}</h2>
          {texto && <p className="mt-2 max-w-xl text-suave">{texto}</p>}
        </Reveal>
      </div>
      <div className={completa ? 'mt-6' : 'mx-auto mt-7 max-w-6xl px-4 sm:px-6'}>{children}</div>
    </section>
  );
}

function Hero() {
  return (
    <section className="malla-suave grano relative overflow-hidden border-b border-borde">
      <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 md:grid-cols-[1.2fr_1fr] md:py-24">
        <div>
          <p className="text-sm font-semibold tracking-wide text-carmesi-700">Santiago de Surco · San Borja · Miraflores</p>
          <h1 className="mt-4 font-serif text-5xl font-semibold leading-[1.04] text-marino-800 sm:text-6xl">
            Color, corte y uñas, con tu turno asegurado.
          </h1>
          <p className="mt-5 max-w-lg text-lg text-suave">
            Elige el servicio, la estilista y un horario libre. Mientras confirmas, nadie más puede tomar tu turno.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/reservar" className={estiloBoton('primario', 'lg')}>Reservar cita</Link>
            <Link href="/#servicios" className={estiloBoton('secundario', 'lg')}>Ver servicios</Link>
          </div>
          <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-suave">
            <span>Lun a sáb 10:00 – 20:00 · Dom 10:00 – 17:00</span>
            <EstadoHorario />
          </p>
        </div>

        <div className="relative mx-auto w-60 sm:w-72" aria-hidden>
          <div className="absolute inset-0 translate-x-4 translate-y-4 rounded-t-[999px] rounded-b-[2rem] border border-carmesi-600/30" />
          <div className="relative flex aspect-[4/5] items-center justify-center rounded-t-[999px] rounded-b-[2rem] border border-borde bg-gradient-to-b from-white to-carmesi-50 shadow-flota">
            <Image src="/logo-anycolor.png" alt="" width={260} height={260} priority className="size-44 sm:size-52" />
          </div>
          <p className="absolute -left-4 bottom-10 rounded-full bg-marino-800 px-3.5 py-1.5 text-xs font-semibold text-white shadow-flota sm:-left-8">3 sedes en Lima</p>
        </div>
      </div>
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

  const categorias = useMemo(() => [...new Set((servicios ?? []).map((s) => s.categoria))], [servicios]);
  const ofertas = useMemo(() => (servicios ?? []).filter(enOferta), [servicios]);
  // Mientras la API no marque destacados, se muestra un servicio por categoría
  const destacados = useMemo(() => {
    const marcados = (servicios ?? []).filter((s) => s.destacado);
    if (marcados.length > 0) return marcados;
    return categorias.map((c) => (servicios ?? []).find((s) => s.categoria === c)!).slice(0, 8);
  }, [servicios, categorias]);

  return (
    <>
      <Hero />

      <Seccion id="destacados" titulo="Lo que más reservan" texto="Pasa el cursor sobre una tarjeta, o tócala, para ver el precio y la duración." completa>
        {servicios === null ? (
          <div className="mx-auto flex max-w-6xl gap-4 overflow-hidden px-4 sm:px-6">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[23rem] w-[17rem] shrink-0 rounded-2xl" />)}</div>
        ) : destacados.length > 0 && <CarruselDestacados servicios={destacados} />}
      </Seccion>

      {ofertas.length > 0 && (
        <Seccion id="ofertas" titulo="Ofertas" texto="Precios rebajados por tiempo limitado.">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ofertas.map((s, i) => (
              <Reveal key={s.id} retraso={(i % 3) * 0.07} className="h-full">
                <Link
                  href={`/reservar?servicio=${encodeURIComponent(s.id)}`}
                  className="presiona group relative flex h-full flex-col overflow-hidden rounded-2xl border border-carmesi-100 bg-white p-5 shadow-tarjeta hover:border-carmesi-600/40 hover:shadow-flota"
                >
                  <span className="absolute right-0 top-0 rounded-bl-2xl bg-carmesi-600 px-3.5 py-2 text-sm font-bold text-white">−{ahorro(s)}%</span>
                  <p className="text-xs font-semibold uppercase tracking-wider text-carmesi-700">{s.categoria}</p>
                  <h3 className="mt-2 max-w-[80%] font-serif text-xl font-semibold text-marino-800">{s.nombre}</h3>
                  <p className="mt-1 flex items-center gap-1 text-sm text-suave"><Clock className="size-3.5" aria-hidden />{s.duracionMin} min</p>
                  <Precio servicio={s} className="mt-auto pt-5 text-2xl font-semibold text-carmesi-700" />
                  <p className="text-xs text-suave">Ahorras {soles(s.precio - (s.precioOferta ?? s.precio))}</p>
                </Link>
              </Reveal>
            ))}
          </div>
        </Seccion>
      )}

      <Seccion id="como-funciona" titulo="Cómo funciona">
        <ol className="grid gap-4 md:grid-cols-3">
          {PASOS.map((p, i) => (
            <li key={p.titulo}>
              <Reveal retraso={i * 0.08} className="h-full">
                <Card className="h-full p-5">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-marino-50 text-marino-700">
                      <p.icono className="size-5" aria-hidden />
                    </span>
                    <span className="font-serif text-lg font-semibold text-carmesi-700">0{i + 1}</span>
                  </div>
                  <h3 className="mt-3 font-semibold">{p.titulo}</h3>
                  <p className="mt-1 text-sm text-suave">{p.texto}</p>
                </Card>
              </Reveal>
            </li>
          ))}
        </ol>
      </Seccion>

      <Seccion id="servicios" titulo="Todos los servicios" texto="Precios en soles. La duración incluye la atención completa.">
        {errorServicios && <p role="alert" className="mb-4 rounded-lg bg-error-50 p-3 text-sm text-error-700">No se pudo cargar el catálogo: {errorServicios}</p>}
        {servicios === null ? (
          <div className="grid gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : servicios.length === 0 ? (
          !errorServicios && <Card><EmptyState icono={ScissorsLineDashed} titulo="Aún no hay servicios publicados" /></Card>
        ) : (
          <div className="space-y-10">
            {categorias.map((cat) => {
              const Icono = estiloCategoria(cat).icono;
              return (
                <Reveal key={cat}>
                  <h3 className="flex items-center gap-2.5 border-b border-borde pb-2 font-serif text-xl font-semibold text-marino-800">
                    <span className="flex size-8 items-center justify-center rounded-lg bg-carmesi-50 text-carmesi-700"><Icono className="size-4" aria-hidden /></span>
                    {cat}
                  </h3>
                  <ul className="grid gap-x-10 md:grid-cols-2">
                    {servicios.filter((s) => s.categoria === cat).map((s) => (
                      <li key={s.id} className="border-b border-borde/70">
                        <Link
                          href={`/reservar?servicio=${encodeURIComponent(s.id)}`}
                          className="presiona -mx-2 flex items-start justify-between gap-4 rounded-lg px-2 py-3.5 hover:bg-white"
                        >
                          <span className="min-w-0">
                            <span className="block font-medium">{s.nombre}</span>
                            {s.descripcion && <span className="mt-0.5 block text-sm text-suave">{s.descripcion}</span>}
                            <span className="mt-0.5 flex items-center gap-1 text-sm text-suave"><Clock className="size-3.5" aria-hidden />{s.duracionMin} min</span>
                          </span>
                          <Precio servicio={s} className={enOferta(s) ? 'font-semibold text-carmesi-700' : 'font-semibold text-marino-700'} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Reveal>
              );
            })}
          </div>
        )}
      </Seccion>

      <Seccion id="productos" titulo="Productos" texto="Cuidado capilar que usamos en el salón y puedes llevarte a casa.">
        {productos === null ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        ) : productos.length === 0 ? (
          <Card><EmptyState icono={PackageSearch} titulo="Pronto tendremos productos para ti" texto="Consulta en tu próxima visita por la disponibilidad en sede." /></Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {productos.map((p) => (
              <Card key={p.id} className="flex flex-col p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-suave">{p.categoria}</p>
                <p className="mt-1 font-semibold">{p.nombre}</p>
                {p.descripcion && <p className="mt-1 line-clamp-2 text-sm text-suave">{p.descripcion}</p>}
                <p className="mt-auto pt-3 font-semibold tabular-nums text-marino-700">{soles(p.precio)}</p>
              </Card>
            ))}
          </div>
        )}
      </Seccion>

      <Seccion id="sedes" titulo="Nuestras sedes" texto="Tres salones en Lima, a poca distancia entre sí.">
        <SeccionSedes />
      </Seccion>
    </>
  );
}
