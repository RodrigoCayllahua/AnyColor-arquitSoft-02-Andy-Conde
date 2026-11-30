'use client';
// Página de inicio: propuesta de valor, servicios estrella, prueba social y contacto, en ese orden.
import { CalendarCheck, Clock, ExternalLink, PackageSearch, ScissorsLineDashed, Star, UserRoundCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { estiloCategoria } from '@/components/sitio/categorias';
import { ContactoAcordeones } from '@/components/sitio/contacto-acordeones';
import { GaleriaResultados } from '@/components/sitio/galeria-resultados';
import { ahorro, enOferta, Precio } from '@/components/sitio/precio';
import { EstadoHorario } from '@/components/sitio/seccion-sedes';
import { ServiciosEstrella } from '@/components/sitio/servicios-estrella';
import { Acordeon } from '@/components/ui/acordeon';
import { estiloBoton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Reveal } from '@/components/ui/reveal';
import { Skeleton } from '@/components/ui/skeleton';
import { api, soles, type Producto, type Servicio } from '@/lib/api';
import { useContenido } from '@/lib/contenido';

const RESENAS_GOOGLE = 'https://maps.app.goo.gl/MjjH5wgse7KtDUEg7';

const PASOS = [
  { icono: ScissorsLineDashed, titulo: 'Elige el servicio', texto: 'Con precio y duración a la vista.' },
  { icono: UserRoundCheck, titulo: 'Escoge estilista y horario', texto: 'Solo turnos libres de verdad.' },
  { icono: CalendarCheck, titulo: 'Confirma y paga', texto: 'Guardamos tu turno 5 minutos.' },
];

function Seccion({ id, titulo, texto, children, oscura }: {
  id: string; titulo: string; texto?: string; children: React.ReactNode; oscura?: boolean;
}) {
  return (
    <section id={id} className={`scroll-mt-20 py-14 sm:py-20 ${oscura ? 'tema-glass fondo-glass' : ''}`}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal>
          <h2 className="font-serif text-3xl font-semibold tracking-tight sm:text-5xl">{titulo}</h2>
          {texto && <p className={`mt-3 max-w-xl text-base text-suave`}>{texto}</p>}
        </Reveal>
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

function Hero({ titulo, subtitulo }: { titulo: string; subtitulo: string }) {
  return (
    <section className="relative overflow-hidden border-b border-borde bg-white">
      <div aria-hidden className="absolute -right-24 -top-24 size-[28rem] rounded-full bg-carmesi-600/10 blur-3xl" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-10 sm:px-6 md:grid-cols-[1.15fr_1fr] md:pb-24 md:pt-20">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-borde px-3 py-1 text-xs font-semibold tracking-wide text-suave">
            <span className="size-1.5 rounded-full bg-carmesi-600" aria-hidden />Surco · San Borja · Miraflores
          </p>
          <h1 className="mt-5 font-serif text-[2.6rem] font-semibold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">{titulo}</h1>
          <p className="mt-5 max-w-lg text-lg text-suave">{subtitulo}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/reservar" className={estiloBoton('primario', 'lg', 'shadow-[0_10px_30px_rgb(220_50_74/0.35)]')}>Reservar cita</Link>
            <Link href="/#resultados" className={estiloBoton('secundario', 'lg')}>Ver resultados</Link>
          </div>
          <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-suave">
            <span>Lun a sáb 10:00 – 20:00 · Dom 10:00 – 17:00</span>
            <EstadoHorario />
          </p>
        </div>

        <div className="relative mx-auto grid w-full max-w-sm grid-cols-5 grid-rows-6 gap-3 md:max-w-none" aria-hidden>
          {/* eslint-disable @next/next/no-img-element */}
          <img src="/resultados/mechas-2-portada.jpg" alt="" className="col-span-3 row-span-6 aspect-[3/5] size-full rounded-t-[999px] rounded-b-3xl object-cover shadow-flota" />
          <img src="/resultados/unas-1.jpg" alt="" className="col-span-2 row-span-3 size-full rounded-3xl object-cover shadow-flota" />
          <img src="/resultados/peinados-1-portada.jpg" alt="" className="col-span-2 row-span-3 size-full rounded-3xl object-cover shadow-flota" />
          <p className="absolute -left-2 bottom-8 rounded-full border border-white/20 bg-black/70 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md sm:-left-6">3 sedes en Lima</p>
        </div>
      </div>
    </section>
  );
}

function Estrellas({ n }: { n: number }) {
  return (
    <span className="flex gap-0.5" role="img" aria-label={`${n} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`size-4 ${i <= n ? 'fill-carmesi-600 text-carmesi-600' : 'text-borde'}`} aria-hidden />)}
    </span>
  );
}

export default function Inicio() {
  const contenido = useContenido();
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

  const { textos, medios, testimonios } = contenido;

  return (
    <>
      <Hero titulo={textos.heroTitulo} subtitulo={textos.heroSubtitulo} />

      <Seccion id="destacados" titulo="Lo que más reservan" texto={textos.mensajePresentacion}>
        {servicios === null ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />)}</div>
        ) : destacados.length > 0 && <ServiciosEstrella servicios={destacados} />}

        <div className="mt-8">
          <Acordeon titulo="Ver todos los servicios" resumen="Catálogo completo por categoría, con precios y duración" icono={ScissorsLineDashed} className="bg-superficie">
            <div id="servicios" className="scroll-mt-24 space-y-3">
              {errorServicios && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">No se pudo cargar el catálogo: {errorServicios}</p>}
              {servicios === null ? <Skeleton className="h-16" /> : servicios.length === 0 ? (
                !errorServicios && <EmptyState icono={ScissorsLineDashed} titulo="Aún no hay servicios publicados" />
              ) : categorias.map((cat) => {
                const Icono = estiloCategoria(cat).icono;
                return (
                  <Acordeon key={cat} titulo={cat} icono={Icono} resumen={`${servicios.filter((s) => s.categoria === cat).length} servicios`}>
                    <ul className="grid gap-x-10 md:grid-cols-2">
                      {servicios.filter((s) => s.categoria === cat).map((s) => (
                        <li key={s.id} className="border-b border-borde/70">
                          <Link href={`/reservar?servicio=${encodeURIComponent(s.id)}`} className="presiona -mx-2 flex items-start justify-between gap-4 rounded-lg px-2 py-3 hover:bg-fondo">
                            <span className="min-w-0">
                              <span className="block font-medium">{s.nombre}</span>
                              {s.descripcion && <span className="mt-0.5 block text-sm text-suave">{s.descripcion}</span>}
                              <span className="mt-0.5 flex items-center gap-1 text-sm text-suave"><Clock className="size-3.5" aria-hidden />{s.duracionMin} min</span>
                            </span>
                            <Precio servicio={s} className={enOferta(s) ? 'font-semibold text-carmesi-700' : 'font-semibold'} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </Acordeon>
                );
              })}
              {productos && productos.length > 0 && (
                <Acordeon titulo="Productos" icono={PackageSearch} resumen="Cuidado capilar que usamos en el salón">
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {productos.map((p) => (
                      <li key={p.id} className="flex items-start justify-between gap-3 border-b border-borde/70 pb-3">
                        <span className="min-w-0"><span className="block font-medium">{p.nombre}</span><span className="text-xs uppercase tracking-wider text-suave">{p.categoria}</span></span>
                        <span className="font-semibold tabular-nums">{soles(p.precio)}</span>
                      </li>
                    ))}
                  </ul>
                </Acordeon>
              )}
            </div>
          </Acordeon>
        </div>
      </Seccion>

      <Seccion id="resultados" titulo="Resultados reales" texto="Trabajos hechos en nuestras sedes. Toca cualquiera para verla en grande." oscura>
        <GaleriaResultados medios={medios} />
      </Seccion>

      <Seccion id="como-funciona" titulo="Reservar es simple">
        <ol className="grid gap-3 md:grid-cols-3">
          {PASOS.map((p, i) => (
            <li key={p.titulo}>
              <Reveal retraso={i * 0.08} className="h-full">
                <Card className="flex h-full items-center gap-4 p-4">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-carmesi-50 text-carmesi-700"><p.icono className="size-5" aria-hidden /></span>
                  <div>
                    <h3 className="font-semibold"><span className="mr-1.5 font-serif text-carmesi-700">0{i + 1}</span>{p.titulo}</h3>
                    <p className="text-sm text-suave">{p.texto}</p>
                  </div>
                </Card>
              </Reveal>
            </li>
          ))}
        </ol>
        <div className="mt-6"><Link href="/reservar" className={estiloBoton('primario', 'lg')}>Reservar cita</Link></div>
      </Seccion>

      {ofertas.length > 0 && (
        <Seccion id="ofertas" titulo="Ofertas" texto="Precios rebajados por tiempo limitado.">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ofertas.map((s, i) => (
              <Reveal key={s.id} retraso={(i % 3) * 0.07} className="h-full">
                <Link
                  href={`/reservar?servicio=${encodeURIComponent(s.id)}`}
                  className="presiona group relative flex h-full flex-col overflow-hidden rounded-2xl border border-carmesi-100 bg-superficie p-5 shadow-tarjeta hover:border-carmesi-600/40 hover:shadow-flota"
                >
                  <span className="absolute right-0 top-0 rounded-bl-2xl bg-carmesi-600 px-3.5 py-2 text-sm font-bold text-white">−{ahorro(s)}%</span>
                  <p className="text-xs font-semibold uppercase tracking-wider text-carmesi-700">{s.categoria}</p>
                  <h3 className="mt-2 max-w-[80%] font-serif text-xl font-semibold">{s.nombre}</h3>
                  <p className="mt-1 flex items-center gap-1 text-sm text-suave"><Clock className="size-3.5" aria-hidden />{s.duracionMin} min</p>
                  <Precio servicio={s} className="mt-auto pt-5 text-2xl font-semibold text-carmesi-700" />
                  <p className="text-xs text-suave">Ahorras {soles(s.precio - (s.precioOferta ?? s.precio))}</p>
                </Link>
              </Reveal>
            ))}
          </div>
        </Seccion>
      )}

      <Seccion id="resenas" titulo="Lo que dicen nuestras clientas">
        {testimonios.length > 0 ? (
          <>
            <ul className="grid gap-4 md:grid-cols-3">
              {testimonios.map((t) => (
                <li key={t.id}>
                  <Card className="flex h-full flex-col p-5">
                    <Estrellas n={t.estrellas} />
                    <blockquote className="mt-3 flex-1 text-sm leading-relaxed">“{t.texto}”</blockquote>
                    <p className="mt-4 text-sm font-semibold">{t.nombre}</p>
                    <p className="text-xs text-suave">{t.servicio}</p>
                  </Card>
                </li>
              ))}
            </ul>
            <a href={RESENAS_GOOGLE} target="_blank" rel="noopener noreferrer" className={estiloBoton('secundario', 'md', 'mt-5')}>
              Más reseñas en Google<ExternalLink className="size-4" aria-hidden /><span className="sr-only"> (se abre en otra pestaña)</span>
            </a>
          </>
        ) : (
          <Card className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-md text-suave">Mira lo que opinan quienes ya se atendieron con nosotras.</p>
            <a href={RESENAS_GOOGLE} target="_blank" rel="noopener noreferrer" className={estiloBoton('marino', 'md')}>
              Ver reseñas en Google<ExternalLink className="size-4" aria-hidden /><span className="sr-only"> (se abre en otra pestaña)</span>
            </a>
          </Card>
        )}
      </Seccion>

      <Seccion id="contacto" titulo="Visítanos">
        <ContactoAcordeones />
      </Seccion>
    </>
  );
}
