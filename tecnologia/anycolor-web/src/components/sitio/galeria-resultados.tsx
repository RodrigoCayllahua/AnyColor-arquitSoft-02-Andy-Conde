'use client';
/* eslint-disable @next/next/no-img-element */
// Galería de resultados reales: mosaico de fotos y reels (video vertical que solo se reproduce en pantalla).
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { urlMedio, type Medio } from '@/lib/api';
import { cn } from '@/lib/cn';
import { ETIQUETA_CATEGORIA } from '@/lib/contenido';

/** Miniatura: foto, o video que se reproduce mudo y en bucle solo mientras se ve en pantalla. */
function Miniatura({ medio, indice, alAbrir }: { medio: Medio; indice: number; alAbrir: (i: number) => void }) {
  const caja = useRef<HTMLButtonElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [reproduce, setReproduce] = useState(false);

  useEffect(() => {
    const el = caja.current;
    const v = video.current;
    if (!el || !v || medio.tipo !== 'video') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().then(() => setReproduce(true)).catch(() => {});
      else { v.pause(); setReproduce(false); }
    }, { threshold: 0.6 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [medio.tipo]);

  const vertical = medio.tipo === 'video';
  const portada = urlMedio(medio.portadaUrl || (medio.tipo === 'imagen' ? medio.url : ''));
  return (
    <button
      ref={caja}
      type="button"
      onClick={() => alAbrir(indice)}
      aria-label={`Ver a pantalla completa: ${medio.titulo || ETIQUETA_CATEGORIA[medio.categoria]}${vertical ? ' (video)' : ''}`}
      className={cn(
        'group relative mb-3 block w-full break-inside-avoid overflow-hidden rounded-2xl bg-marino-100 sm:mb-4',
        vertical ? 'aspect-[9/16]' : indice % 3 === 0 ? 'aspect-square' : 'aspect-[4/5]',
      )}
    >
      {vertical ? (
        <video
          ref={video}
          src={urlMedio(medio.url)}
          poster={portada || undefined}
          muted loop playsInline preload="none"
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <img src={portada} alt={medio.titulo || ETIQUETA_CATEGORIA[medio.categoria]} loading="lazy" decoding="async"
          className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-[var(--ease-out)] group-hover:scale-105" />
      )}
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2.5 pt-8 text-left text-xs font-medium text-white">
        {ETIQUETA_CATEGORIA[medio.categoria]}
      </span>
      {vertical && !reproduce && (
        <span className="absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md" aria-hidden>
          <Play className="size-3.5 fill-current" />
        </span>
      )}
    </button>
  );
}

/** Visor a pantalla completa con flechas y teclado. */
function Visor({ medios, indice, alCerrar, alCambiar }: { medios: Medio[]; indice: number | null; alCerrar: () => void; alCambiar: (i: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const abierto = indice !== null;
  const medio = abierto ? medios[indice] : null;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  const mover = useCallback((paso: number) => {
    if (indice === null) return;
    alCambiar((indice + paso + medios.length) % medios.length);
  }, [indice, medios.length, alCambiar]);

  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') mover(1);
      if (e.key === 'ArrowLeft') mover(-1);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [abierto, mover]);

  const boton = 'presiona absolute flex size-11 items-center justify-center rounded-full bg-white/12 backdrop-blur-md hover:bg-white/20';
  return (
    <dialog ref={ref} aria-label="Visor de resultados" className="visor" onClose={alCerrar}>
      {medio && (
        <div className="relative flex h-full w-full items-center justify-center p-3 sm:p-8">
          {medio.tipo === 'video' ? (
            <video key={medio.id} src={urlMedio(medio.url)} poster={urlMedio(medio.portadaUrl) || undefined}
              autoPlay muted loop playsInline controls className="max-h-full max-w-full rounded-xl" />
          ) : (
            <img key={medio.id} src={urlMedio(medio.url)} alt={medio.titulo || ETIQUETA_CATEGORIA[medio.categoria]} className="max-h-full max-w-full rounded-xl object-contain" />
          )}
          <button type="button" onClick={alCerrar} aria-label="Cerrar visor" className={cn(boton, 'right-3 top-3')}>
            <X className="size-5" aria-hidden />
          </button>
          {medios.length > 1 && (
            <>
              <button type="button" onClick={() => mover(-1)} aria-label="Anterior" className={cn(boton, 'left-3 top-1/2 -translate-y-1/2')}>
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <button type="button" onClick={() => mover(1)} aria-label="Siguiente" className={cn(boton, 'right-3 top-1/2 -translate-y-1/2')}>
                <ChevronRight className="size-5" aria-hidden />
              </button>
            </>
          )}
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-xs backdrop-blur-md">
            {ETIQUETA_CATEGORIA[medio.categoria]} · {(indice ?? 0) + 1} de {medios.length}
          </p>
        </div>
      )}
    </dialog>
  );
}

export function GaleriaResultados({ medios }: { medios: Medio[] }) {
  const [filtro, setFiltro] = useState<string>('todos');
  const [abierto, setAbierto] = useState<number | null>(null);

  const categorias = useMemo(() => [...new Set(medios.map((m) => m.categoria))], [medios]);
  const visibles = useMemo(() => (filtro === 'todos' ? medios : medios.filter((m) => m.categoria === filtro)), [medios, filtro]);

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filtrar resultados">
        {['todos', ...categorias].map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={filtro === c}
            onClick={() => setFiltro(c)}
            className={cn(
              'presiona h-9 rounded-full border px-4 text-sm font-medium',
              filtro === c ? 'border-tinta bg-tinta text-white' : 'border-borde bg-superficie text-suave hover:text-texto',
            )}
          >
            {c === 'todos' ? 'Todo' : ETIQUETA_CATEGORIA[c as Medio['categoria']]}
          </button>
        ))}
      </div>
      <div key={filtro} className="columns-2 gap-3 animate-[aparecer_0.3s_ease-out] sm:gap-4 md:columns-3 lg:columns-4">
        {visibles.map((m, i) => <Miniatura key={m.id} medio={m} indice={i} alAbrir={setAbierto} />)}
      </div>
      <Visor medios={visibles} indice={abierto} alCerrar={() => setAbierto(null)} alCambiar={setAbierto} />
    </div>
  );
}
