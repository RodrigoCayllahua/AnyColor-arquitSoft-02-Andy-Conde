'use client';
/* eslint-disable @next/next/no-img-element */
// Resultados reales: una categoría a la vez en un carrusel infinito que avanza solo, se arrastra y abre a pantalla completa.
import { animate, motion, MotionConfig, useMotionValue, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { urlMedio, type CategoriaMedio, type Medio } from '@/lib/api';
import { cn } from '@/lib/cn';
import { ETIQUETA_CATEGORIA } from '@/lib/contenido';

const PASO_MS = 2500;
const DURACION = 0.7;
const ORDEN: CategoriaMedio[] = ['unas', 'peinados', 'mechas', 'color', 'otros'];

/** Tarjeta del carrusel: foto, o video que se reproduce mudo y en bucle solo mientras se ve en pantalla. */
const Tarjeta = memo(function Tarjeta({ medio, alAbrir }: { medio: Medio; alAbrir: (id: string) => void }) {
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

  const esVideo = medio.tipo === 'video';
  const portada = urlMedio(medio.portadaUrl || (medio.tipo === 'imagen' ? medio.url : ''));
  return (
    <button
      ref={caja}
      type="button"
      onClick={() => alAbrir(medio.id)}
      draggable={false}
      aria-label={`Ver a pantalla completa: ${medio.titulo || ETIQUETA_CATEGORIA[medio.categoria]}${esVideo ? ' (video)' : ''}`}
      className="vidrio group relative block aspect-[3/4] w-full overflow-hidden rounded-3xl p-1.5"
    >
      <span className="absolute inset-1.5 overflow-hidden rounded-[1.25rem]">
        {esVideo ? (
          <video
            ref={video}
            src={urlMedio(medio.url)}
            poster={portada || undefined}
            muted loop playsInline preload="none"
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <img src={portada} alt={medio.titulo || ETIQUETA_CATEGORIA[medio.categoria]} loading="lazy" decoding="async" draggable={false}
            className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-[var(--ease-out)] group-hover:scale-105" />
        )}
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#040a18]/80 to-transparent px-3.5 pb-3 pt-10 text-left text-xs font-medium text-white">
          {medio.titulo || ETIQUETA_CATEGORIA[medio.categoria]}
        </span>
        {esVideo && !reproduce && (
          <span className="absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-full bg-[#040a18]/55 text-white backdrop-blur-md" aria-hidden>
            <Play className="size-3.5 fill-current" />
          </span>
        )}
      </span>
    </button>
  );
});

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
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-[#040a18]/60 px-3 py-1 text-xs backdrop-blur-md">
            {ETIQUETA_CATEGORIA[medio.categoria]} · {(indice ?? 0) + 1} de {medios.length}
          </p>
        </div>
      )}
    </dialog>
  );
}


/** Carrusel infinito: la lista se triplica y, al llegar a un extremo, vuelve en silencio a la copia central. */
function Carrusel({ medios, alAbrir, pausado }: { medios: Medio[]; alAbrir: (i: number) => void; pausado: boolean }) {
  const quieto = useReducedMotion();
  const n = medios.length;
  const base = useMemo(() => Array.from({ length: Math.max(1, Math.ceil(6 / n)) }, () => medios).flat(), [medios, n]);
  const largo = base.length;
  const lista = useMemo(() => [...base, ...base, ...base], [base]);

  const marco = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const [indice, setIndice] = useState(largo);
  const indiceRef = useRef(largo);
  const medida = useRef({ centro: 0, paso: 1 });
  const interaccion = useRef(false);
  const movido = useRef(false);
  const visible = useRef(true);
  // Callback estable: así las tarjetas memorizadas no se vuelven a pintar en cada paso del carrusel
  const abrir = useCallback((id: string) => { if (!movido.current) alAbrir(medios.findIndex((o) => o.id === id)); }, [alAbrir, medios]);

  const posicion = useCallback((i: number) => medida.current.centro - i * medida.current.paso, []);

  // Mide el ancho disponible y recoloca el carrusel cuando cambia el tamaño
  useEffect(() => {
    const el = marco.current;
    if (!el) return;
    const medir = () => {
      const tarjeta = el.querySelector<HTMLElement>('[data-tarjeta]');
      if (!tarjeta) return;
      medida.current = { paso: tarjeta.offsetWidth + 16, centro: (el.clientWidth - tarjeta.offsetWidth) / 2 };
      x.set(posicion(indiceRef.current));
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, [posicion, x]);

  const ir = useCallback((destino: number) => {
    indiceRef.current = destino;
    setIndice(destino);
    animate(x, posicion(destino), {
      duration: quieto ? 0 : DURACION,
      ease: [0.65, 0, 0.35, 1],
      onComplete: () => {
        const central = (((destino % largo) + largo) % largo) + largo;
        if (central !== destino) { indiceRef.current = central; setIndice(central); x.set(posicion(central)); }
      },
    });
  }, [largo, posicion, quieto, x]);

  const avanzar = useCallback((paso: number) => ir(indice + paso), [ir, indice]);

  // Avance automático cada ~2,5 s, salvo con pausa, sin movimiento permitido o fuera de pantalla
  useEffect(() => {
    if (quieto || pausado) return;
    const t = setInterval(() => {
      if (!interaccion.current && visible.current && !document.hidden) avanzar(1);
    }, PASO_MS);
    return () => clearInterval(t);
  }, [avanzar, pausado, quieto]);

  useEffect(() => {
    const el = marco.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const activo = indice % n;
  return (
    <div>
      <div
        ref={marco}
        className="relative overflow-hidden py-3 [mask-image:linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)]"
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') interaccion.current = true; }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') interaccion.current = false; }}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') avanzar(1); if (e.key === 'ArrowLeft') avanzar(-1); }}
        role="group"
        aria-roledescription="carrusel"
        aria-label="Resultados"
      >
        <motion.ul
          style={{ x }}
          drag="x"
          dragMomentum={false}
          dragElastic={0.08}
          onPointerDown={() => { movido.current = false; interaccion.current = true; }}
          onDragStart={() => { movido.current = true; x.stop(); }}
          onDragEnd={(_, info) => {
            const pasos = Math.round(-(info.offset.x + info.velocity.x * 0.2) / medida.current.paso);
            ir(indice + (pasos === 0 && Math.abs(info.offset.x) > 40 ? Math.sign(-info.offset.x) : pasos));
          }}
          onPointerUp={(e) => { if (e.pointerType !== 'mouse') setTimeout(() => { interaccion.current = false; }, 1500); }}
          className="pista-resultados flex gap-4"
        >
          {lista.map((m, i) => (
            <li key={`${i}-${m.id}`} data-tarjeta className="w-[62vw] max-w-[17rem] shrink-0 sm:w-[15rem] lg:w-[17rem]">
              <Tarjeta medio={m} alAbrir={abrir} />
            </li>
          ))}
        </motion.ul>
      </div>

      <div className="mt-4 flex items-center justify-center gap-4">
        <button type="button" onClick={() => avanzar(-1)} aria-label="Anterior" className="presiona vidrio flex size-10 items-center justify-center rounded-full">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <div className="flex gap-1.5" aria-hidden>
          {medios.map((m, i) => (
            <span key={m.id} className={cn('h-1.5 rounded-full transition-all duration-300', i === activo ? 'w-6 bg-marino-600' : 'w-1.5 bg-white/25')} />
          ))}
        </div>
        <button type="button" onClick={() => avanzar(1)} aria-label="Siguiente" className="presiona vidrio flex size-10 items-center justify-center rounded-full">
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

export function GaleriaResultados({ medios }: { medios: Medio[] }) {
  const categorias = useMemo(() => {
    const presentes = new Set(medios.map((m) => m.categoria));
    return ORDEN.filter((c) => presentes.has(c));
  }, [medios]);
  const [elegida, setElegida] = useState<CategoriaMedio | null>(null);
  const [abierto, setAbierto] = useState<number | null>(null);

  const categoria = elegida && categorias.includes(elegida) ? elegida : categorias[0];
  const visibles = useMemo(() => medios.filter((m) => m.categoria === categoria), [medios, categoria]);

  if (!categoria) return null;
  return (
    <MotionConfig reducedMotion="user">
      <div role="tablist" aria-label="Categoría de resultados" className="mb-6 flex flex-wrap gap-2">
        {categorias.map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            id={`tab-${c}`}
            aria-selected={categoria === c}
            aria-controls="panel-resultados"
            onClick={() => setElegida(c)}
            className={cn(
              'presiona relative h-10 rounded-full px-5 text-sm font-medium',
              categoria === c ? 'text-sobre-boton' : 'vidrio text-suave hover:text-texto',
            )}
          >
            {categoria === c && <motion.span layoutId="pestana-resultados" transition={{ type: 'spring', stiffness: 420, damping: 34 }} className="boton-brillo absolute inset-0 rounded-full bg-boton" />}
            <span className="relative">{ETIQUETA_CATEGORIA[c]}</span>
          </button>
        ))}
      </div>
      <div id="panel-resultados" role="tabpanel" aria-labelledby={`tab-${categoria}`} key={categoria} className="animate-[aparecer_0.4s_ease-out]">
        {visibles.length === 1 ? (
          <div className="mx-auto w-[62vw] max-w-[17rem]">
            <Tarjeta medio={visibles[0]} alAbrir={() => setAbierto(0)} />
          </div>
        ) : (
          <Carrusel medios={visibles} alAbrir={setAbierto} pausado={abierto !== null} />
        )}
      </div>
      <Visor medios={visibles} indice={abierto} alCerrar={() => setAbierto(null)} alCambiar={setAbierto} />
    </MotionConfig>
  );
}
