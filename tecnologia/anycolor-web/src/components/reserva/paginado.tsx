'use client';
// Rejilla que nunca obliga a bajar con el scroll: mide el espacio libre, calcula cuántas
// tarjetas caben y reparte el resto en páginas que se pasan deslizando o con las flechas.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

interface Props<T> {
  items: T[];
  clave: (item: T) => string;
  render: (item: T) => React.ReactNode;
  /** Alto fijo de cada tarjeta y ancho mínimo de columna, en px. */
  alto: number;
  anchoMin: number;
  maxColumnas?: number;
  gap?: number;
  etiqueta: string;
  /** Al cambiar este valor se vuelve a la primera página (por ejemplo, al filtrar). */
  reinicio?: string;
  /** Página donde está este ítem (por ejemplo, el elegido) al montar. */
  claveInicial?: string;
  className?: string;
}

const usarEfectoDeDisposicion = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function Paginado<T>({ items, clave, render, alto, anchoMin, maxColumnas = 6, gap = 8, etiqueta, reinicio, claveInicial, className }: Props<T>) {
  const caja = useRef<HTMLDivElement>(null);
  const [medida, setMedida] = useState<{ cols: number; filas: number; filasLlenas: number } | null>(null);
  const [pagina, setPagina] = useState(0);
  const [dir, setDir] = useState(1);
  const quieto = useReducedMotion();

  usarEfectoDeDisposicion(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => {
      const { width, height } = el.getBoundingClientRect();
      const cols = Math.max(1, Math.min(maxColumnas, Math.floor((width + gap) / (anchoMin + gap))));
      const filas = Math.max(1, Math.floor((height - 28 + gap) / (alto + gap)));
      const filasLlenas = Math.max(1, Math.floor((height + gap) / (alto + gap)));
      setMedida((m) => (m && m.cols === cols && m.filas === filas && m.filasLlenas === filasLlenas ? m : { cols, filas, filasLlenas }));
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, [alto, anchoMin, gap, maxColumnas]);

  const porPagina = medida ? medida.cols * medida.filas : 0;
  // Si todo cabe sin la fila de puntos, se usa ese espacio también
  const caben = !!medida && items.length <= medida.cols * medida.filasLlenas;
  const tam = caben ? items.length || 1 : porPagina || 1;
  const paginas = Math.max(1, Math.ceil(items.length / tam));

  // Al filtrar se vuelve a la primera página; al montar, a la del ítem elegido
  const inicialAplicada = useRef(false);
  useEffect(() => {
    if (!medida) return;
    if (!inicialAplicada.current && claveInicial) {
      const i = items.findIndex((x) => clave(x) === claveInicial);
      if (i >= 0) setPagina(Math.floor(i / tam));
      inicialAplicada.current = true;
      return;
    }
    setPagina(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reinicio, medida?.cols, medida?.filas]);

  const actual = Math.min(pagina, paginas - 1);
  const ir = (n: number) => {
    if (n < 0 || n >= paginas) return;
    setDir(n > actual ? 1 : -1);
    setPagina(n);
  };
  const visibles = items.slice(actual * tam, actual * tam + tam);

  return (
    <div ref={caja} className={cn('relative flex min-h-0 flex-1 flex-col', className)}>
      {medida && (
        <div
          className="relative min-h-0 flex-1"
          // Con varias páginas, el deslizamiento es de la rejilla y no del paso
          onPointerDownCapture={paginas > 1 ? (e) => e.stopPropagation() : undefined}
        >
          <AnimatePresence initial={false} custom={dir} mode="popLayout">
            <motion.ul
              key={actual}
              custom={dir}
              aria-label={paginas > 1 ? `${etiqueta}, página ${actual + 1} de ${paginas}` : etiqueta}
              initial={quieto ? { opacity: 0 } : { opacity: 0, x: dir * 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={quieto ? { opacity: 0 } : { opacity: 0, x: dir * -40 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              drag={paginas > 1 ? 'x' : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              dragDirectionLock
              onDragEnd={(_, i) => {
                if (i.offset.x < -50 || i.velocity.x < -400) ir(actual + 1);
                else if (i.offset.x > 50 || i.velocity.x > 400) ir(actual - 1);
              }}
              className="grid content-start"
              style={{ gridTemplateColumns: `repeat(${medida.cols}, minmax(0, 1fr))`, gap, gridAutoRows: alto }}
            >
              {visibles.map((it) => <li key={clave(it)} className="min-w-0">{render(it)}</li>)}
            </motion.ul>
          </AnimatePresence>
        </div>
      )}
      {paginas > 1 && (
        <div className="flex h-7 shrink-0 items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => ir(actual - 1)}
            disabled={actual === 0}
            aria-label="Página anterior"
            className="presiona flex size-7 items-center justify-center rounded-full text-marino-700 hover:bg-hover disabled:opacity-30"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: paginas }, (_, n) => (
              <button
                key={n}
                type="button"
                onClick={() => ir(n)}
                aria-label={`Página ${n + 1}`}
                aria-current={n === actual ? 'true' : undefined}
                className="flex h-7 items-center px-0.5"
              >
                <span className={cn('block h-1.5 rounded-full transition-[width,background-color] duration-200', n === actual ? 'w-5 bg-marino-700' : 'w-1.5 bg-marino-200/50')} />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => ir(actual + 1)}
            disabled={actual === paginas - 1}
            aria-label="Página siguiente"
            className="presiona flex size-7 items-center justify-center rounded-full text-marino-700 hover:bg-hover disabled:opacity-30"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
