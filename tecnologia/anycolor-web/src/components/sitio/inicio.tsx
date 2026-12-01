'use client';
// Página de inicio orientada a la reserva (conversión):
// 1) Hero con un solo botón principal  2) Ofertas  3) Cómo reservar  4) Servicios
// 5) Resultados  6) Reseñas  7) Contacto. Lo que vende va arriba; la prueba social, después.
import { ArrowRight, CalendarCheck, Clock, ExternalLink, ShieldCheck, PackageSearch, ScissorsLineDashed, Star, UserRoundCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { estiloCategoria } from '@/components/sitio/categorias';
import { ContactoAcordeones } from '@/components/sitio/contacto-acordeones';
import { GaleriaResultados } from '@/components/sitio/galeria-resultados';
import { ahorro, enOferta, Precio } from '@/components/sitio/precio';
import { EstadoHorario } from '@/components/sitio/seccion-sedes';
import { ServiciosEstrella } from '@/components/sitio/servicios-estrella';
import { Acordeon } from '@/components/ui/acordeon';
import { FocoLuz, EsferaPuntos, AnillosLuz } from '@/components/sitio/formas';
import { HeroFigura } from '@/components/sitio/hero-figura';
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

const ETIQUETAS: Record<string, string> = {
  destacados: 'Servicios', resultados: 'Resultados', 'como-funciona': 'Cómo funciona', ofertas: 'Ofertas', resenas: 'Reseñas', contacto: 'Sedes y contacto',
};

function Seccion({ id, numero, titulo, texto, children, decorado, compacta }: {
  id: string; numero: string; titulo: string; texto?: string; children: React.ReactNode; decorado?: React.ReactNode; compacta?: boolean;
}) {
  return (
    <section id={id} className={`relative scroll-mt-20 overflow-x-clip ${compacta ? 'py-10 sm:py-16' : 'py-14 sm:py-24'}`}>
      {decorado}
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-marino-700">{numero} — {ETIQUETAS[id]}</p>
          <h2 className="display mt-3 font-serif text-4xl sm:text-6xl">{titulo}</h2>
          {texto && <p className="mt-4 max-w-xl text-base text-suave sm:text-lg">{texto}</p>}
        </Reveal>
        <div className="mt-9 sm:mt-12">{children}</div>
      </div>
    </section>
  );
}

function Hero({ titulo, subtitulo, hayModelo, hayOfertas }: { titulo: string; subtitulo: string; hayModelo: boolean; hayOfertas: boolean }) {
  return (
    <section className="relative overflow-hidden">
      <FocoLuz className="left-[30%] top-0 h-[85%] w-[80%] md:left-[40%]" />
      {/* Más bajo que antes: en celular y laptop ya se asoman las ofertas sin bajar */}
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-8 pt-8 sm:px-6 md:min-h-[min(calc(100svh-4rem),40rem)] md:grid-cols-[1.15fr_0.85fr] md:py-12">
        <div>
          <p className="vidrio inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium tracking-wide text-suave">
            <span className="size-1.5 rounded-full bg-marino-600 shadow-[0_0_10px_#7aa7ff]" aria-hidden />Surco · San Borja · Miraflores
          </p>
          <h1 className="display mt-5 font-serif text-[2.6rem] sm:text-6xl lg:text-[4.8rem]">{titulo}</h1>
          <p className="mt-5 max-w-lg text-base text-suave sm:text-lg">{subtitulo}</p>
          {/* Una sola acción principal; la secundaria es solo texto con contorno */}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/reservar" className={estiloBoton('reserva', 'lg', 'w-full px-9 text-lg sm:w-auto')}>
              <CalendarCheck className="size-5" aria-hidden />Reservar cita
            </Link>
            <Link href={hayOfertas ? '/#ofertas' : '/#destacados'} className={estiloBoton('secundario', 'lg', 'w-full px-7 sm:w-auto')}>
              {hayOfertas ? 'Ver ofertas' : 'Ver servicios'}
            </Link>
          </div>
          <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-suave">
            <li className="flex items-center gap-1.5"><Clock className="size-4" aria-hidden />Reserva en 1 minuto</li>
            <li className="flex items-center gap-1.5"><ShieldCheck className="size-4" aria-hidden />Pago seguro en línea</li>
            <li><EstadoHorario /></li>
          </ul>
        </div>
        {/* En celular se oculta la figura para que la acción y las ofertas queden arriba */}
        <div className="hidden md:block"><HeroFigura hayModelo={hayModelo} /></div>
      </div>
    </section>
  );
}

function Estrellas({ n }: { n: number }) {
  return (
    <span className="flex gap-0.5" role="img" aria-label={`${n} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`size-4 ${i <= n ? 'fill-aviso-700 text-aviso-700' : 'text-borde'}`} aria-hidden />)}
    </span>
  );
}

export function Inicio({ hayModelo }: { hayModelo: boolean }) {
  const contenido = useContenido();
  const [servicios, setServicios] = useState<Servicio[] | null>(null);
  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [errorServicios, setErrorServicios] = useState('');

  useEffect(() => {
    api.servicios().then(setServicios).catch((e) => { setErrorServicios(e.message); setServicios([]); });
    api.productos().then(setProductos).catch(() => setProductos([]));
  }, []);

  const categorias = useMemo(() => [...new Set((servicios ?? []).map((s) => s.categoria))], [servicios]);
  // Las ofertas con mayor descuento primero; se muestran hasta 6 para no alargar la página
  const ofertas = useMemo(
    () => (servicios ?? []).filter(enOferta).sort((a, b) => ahorro(b) - ahorro(a)).slice(0, 6),
    [servicios],
  );
  // Mientras la API no marque destacados, se muestra un servicio por categoría
  const destacados = useMemo(() => {
    const marcados = (servicios ?? []).filter((s) => s.destacado);
    if (marcados.length > 0) return marcados;
    return categorias.map((c) => (servicios ?? []).find((s) => s.categoria === c)!).slice(0, 8);
  }, [servicios, categorias]);

  const { textos, medios, testimonios } = contenido;

  // Números de sección según las que se muestran (si no hay ofertas, no queda un salto)
  const orden = [...(ofertas.length > 0 ? ['ofertas'] : []), 'como-funciona', 'destacados', 'resultados', 'resenas', 'contacto'];
  const num = (id: string) => String(orden.indexOf(id) + 1).padStart(2, '0');

  return (
    <>
      <Hero titulo={textos.heroTitulo} subtitulo={textos.heroSubtitulo} hayModelo={hayModelo} hayOfertas={ofertas.length > 0} />

      {ofertas.length > 0 && (
        <Seccion id="ofertas" numero={num('ofertas')} titulo="Ofertas de la semana" texto="Precios rebajados por tiempo limitado. Elige una y reserva en un minuto." compacta>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ofertas.map((s, i) => (
              <Reveal key={s.id} retraso={(i % 3) * 0.07} className="h-full">
                <Link
                  href={`/reservar?servicio=${encodeURIComponent(s.id)}`}
                  className="vidrio vidrio-hover group relative flex h-full flex-col overflow-hidden rounded-2xl p-5"
                >
                  <span className="absolute right-0 top-0 rounded-bl-2xl bg-carmesi-600 px-3.5 py-2 text-sm font-bold text-white">−{ahorro(s)}%</span>
                  <p className="text-xs font-semibold uppercase tracking-wider text-carmesi-700">{s.categoria}</p>
                  <h3 className="mt-2 max-w-[80%] font-serif text-xl">{s.nombre}</h3>
                  <p className="mt-1 flex items-center gap-1 text-sm text-suave"><Clock className="size-3.5" aria-hidden />{s.duracionMin} min</p>
                  <Precio servicio={s} className="mt-auto pt-5 text-2xl font-semibold text-carmesi-700" />
                  <p className="text-xs text-suave">Ahorras {soles(s.precio - (s.precioOferta ?? s.precio))}</p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-texto group-hover:underline">
                    Reservar con descuento<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </Link>
              </Reveal>
            ))}
          </div>
        </Seccion>
      )}

      <Seccion id="como-funciona" numero={num('como-funciona')} titulo="Reservar es simple" texto="Tres pasos y tu turno queda guardado." compacta decorado={<><AnillosLuz className="-right-32 top-4 hidden size-[26rem] md:block" /><EsferaPuntos className="absolute -right-10 top-20 hidden w-64 opacity-70 md:block" /></>}>
        <ol className="grid gap-3 md:grid-cols-3">
          {PASOS.map((p, i) => (
            <li key={p.titulo}>
              <Reveal retraso={i * 0.08} className="h-full">
                <Card className="vidrio-hover flex h-full items-center gap-4 p-5">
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
        <div className="mt-8"><Link href="/reservar" className={estiloBoton('reserva', 'lg', 'w-full px-9 sm:w-auto')}><CalendarCheck className="size-5" aria-hidden />Reservar cita</Link></div>
      </Seccion>

      <Seccion id="destacados" numero={num('destacados')} titulo="Lo que más reservan" texto={textos.mensajePresentacion}>
        {servicios === null ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />)}</div>
        ) : destacados.length > 0 && <ServiciosEstrella servicios={destacados} />}

        <div className="mt-8">
          <Acordeon titulo="Ver todos los servicios" resumen="Catálogo completo por categoría, con precios y duración" icono={ScissorsLineDashed} className="">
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

      <Seccion id="resultados" numero={num('resultados')} titulo="Resultados reales" texto="Trabajos hechos en nuestras sedes. Toca cualquiera para verla en grande.">
        <div className="vidrio rounded-[2rem] p-4 sm:p-8"><GaleriaResultados medios={medios} /></div>
      </Seccion>

      <Seccion id="resenas" numero={num('resenas')} titulo="Lo que dicen nuestras clientas">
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

      <Seccion id="contacto" numero={num('contacto')} titulo="Visítanos">
        <ContactoAcordeones />
      </Seccion>
    </>
  );
}
