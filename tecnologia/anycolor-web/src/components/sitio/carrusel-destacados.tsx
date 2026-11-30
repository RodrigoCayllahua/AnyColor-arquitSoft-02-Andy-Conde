'use client';
// Carrusel de servicios destacados: se desliza con el dedo, arrastrando, con flechas o con el teclado.
import { ChevronLeft, ChevronRight, Clock, Plus } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { estiloBoton } from '@/components/ui/button';
import { type Servicio } from '@/lib/api';
import { cn } from '@/lib/cn';
import { VisualCategoria } from './categorias';
import { ahorro, enOferta, Precio } from './precio';

function Tarjeta({ servicio }: { servicio: Servicio }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <article
      data-abierta={abierta}
      onMouseLeave={() => setAbierta(false)}
      className="group relative h-[23rem] w-[17rem] shrink-0 snap-start overflow-hidden rounded-2xl text-white shadow-tarjeta sm:w-[18.5rem]"
    >
      <VisualCategoria categoria={servicio.categoria} />

      {/* Toda la tarjeta es un botón: en pantallas táctiles abre y cierra el detalle */}
      <button
        type="button"
        aria-expanded={abierta}
        aria-label={`${servicio.nombre}, ${servicio.categoria}. Ver precio y duración`}
        onClick={() => setAbierta((v) => !v)}
        className="absolute inset-0 z-10 cursor-pointer rounded-2xl"
      />

      <p className="pointer-events-none absolute left-5 top-5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide backdrop-blur-sm">
        {servicio.categoria}
      </p>
      {enOferta(servicio) && (
        <p className="pointer-events-none absolute right-5 top-24 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-carmesi-700">
          −{ahorro(servicio)}%
        </p>
      )}

      <div className="pointer-events-none absolute inset-x-5 bottom-5 transition-transform duration-200 ease-[var(--ease-out)] group-hover:-translate-y-[4.75rem] group-focus-within:-translate-y-[4.75rem] group-data-[abierta=true]:-translate-y-[4.75rem]">
        <h3 className="line-clamp-3 font-serif text-2xl font-semibold leading-tight">{servicio.nombre}</h3>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-white/85 transition-opacity duration-150 group-hover:opacity-0 group-focus-within:opacity-0 group-data-[abierta=true]:opacity-0">
          <Plus className="size-4" aria-hidden />Precio y duración
        </p>
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex translate-y-2 items-center justify-between gap-3 rounded-xl bg-white p-3 text-texto opacity-0 shadow-flota transition-[opacity,transform] duration-200 ease-[var(--ease-out)] group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100 group-data-[abierta=true]:pointer-events-auto group-data-[abierta=true]:translate-y-0 group-data-[abierta=true]:opacity-100">
        <div className="min-w-0">
          <Precio servicio={servicio} className="block text-lg font-semibold text-marino-800" />
          <p className="flex items-center gap-1 text-xs text-suave"><Clock className="size-3.5" aria-hidden />{servicio.duracionMin} min</p>
        </div>
        <Link href={`/reservar?servicio=${encodeURIComponent(servicio.id)}`} className={estiloBoton('primario', 'md', 'shrink-0')}>
          Reservar
        </Link>
      </div>
    </article>
  );
}

export function CarruselDestacados({ servicios }: { servicios: Servicio[] }) {
  const lista = useRef<HTMLDivElement>(null);
  const arrastre = useRef({ activo: false, inicioX: 0, inicioScroll: 0, movio: false });
  const [limites, setLimites] = useState({ inicio: true, fin: false });

  const medir = useCallback(() => {
    const el = lista.current;
    if (!el) return;
    setLimites({ inicio: el.scrollLeft < 8, fin: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  }, []);

  useEffect(() => {
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [medir, servicios]);

  const mover = (sentido: 1 | -1) => {
    const el = lista.current;
    if (!el) return;
    const paso = (el.firstElementChild?.getBoundingClientRect().width ?? 280) + 16;
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: sentido * paso, behavior: reducido ? 'auto' : 'smooth' });
  };

  const alTeclear = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); mover(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); mover(-1); }
  };

  // Arrastre con el mouse; en pantallas táctiles el navegador ya desliza solo
  const alPresionar = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    arrastre.current = { activo: true, inicioX: e.clientX, inicioScroll: e.currentTarget.scrollLeft, movio: false };
  };
  const alMover = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = arrastre.current;
    if (!a.activo) return;
    const dx = e.clientX - a.inicioX;
    if (!a.movio && Math.abs(dx) > 5) {
      a.movio = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.style.scrollSnapType = 'none';
      e.currentTarget.style.cursor = 'grabbing';
    }
    if (a.movio) e.currentTarget.scrollLeft = a.inicioScroll - dx;
  };
  const alSoltar = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = arrastre.current;
    if (!a.activo) return;
    a.activo = false;
    const el = e.currentTarget;
    el.style.scrollSnapType = '';
    el.style.cursor = '';
    if (a.movio) {
      // Asienta la lista en la tarjeta más cercana
      const tarjetas = [...el.children] as HTMLElement[];
      const cerca = tarjetas.reduce((m, t) => (Math.abs(t.offsetLeft - el.scrollLeft) < Math.abs(m.offsetLeft - el.scrollLeft) ? t : m), tarjetas[0]);
      el.scrollTo({ left: cerca.offsetLeft - parseFloat(getComputedStyle(el).paddingLeft), behavior: 'smooth' });
    }
  };

  return (
    <div>
      <div className="mb-4 flex justify-end gap-2 px-4 sm:px-6">
        {([['Anterior', ChevronLeft, -1, limites.inicio], ['Siguiente', ChevronRight, 1, limites.fin]] as const).map(([texto, Icono, sentido, tope]) => (
          <button
            key={texto}
            type="button"
            aria-label={`Servicios ${texto === 'Anterior' ? 'anteriores' : 'siguientes'}`}
            disabled={tope}
            onClick={() => mover(sentido)}
            className="presiona flex size-10 items-center justify-center rounded-full border border-borde bg-white text-marino-700 hover:bg-marino-50 disabled:cursor-default disabled:opacity-35 disabled:hover:bg-white disabled:active:scale-100"
          >
            <Icono className="size-5" aria-hidden />
          </button>
        ))}
      </div>
      <div
        ref={lista}
        role="region"
        aria-roledescription="carrusel"
        aria-label="Servicios destacados"
        tabIndex={0}
        onScroll={medir}
        onKeyDown={alTeclear}
        onPointerDown={alPresionar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onClickCapture={(e) => {
          if (arrastre.current.movio) { e.preventDefault(); e.stopPropagation(); arrastre.current.movio = false; }
        }}
        className={cn(
          'sin-barra flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-4',
          'px-4 sm:px-6 scroll-px-4 sm:scroll-px-6 xl:px-[max(1.5rem,calc((100vw-72rem)/2+1.5rem))] xl:scroll-px-[max(1.5rem,calc((100vw-72rem)/2+1.5rem))]',
          'rounded-2xl focus-visible:outline-offset-[-2px]',
        )}
      >
        {servicios.map((s) => <Tarjeta key={s.id} servicio={s} />)}
      </div>
    </div>
  );
}
