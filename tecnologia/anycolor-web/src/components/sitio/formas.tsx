// Formas decorativas ligeras (SVG/CSS): esfera de puntos, anillos de luz y foco. Sin librerías 3D.
import { cn } from '@/lib/cn';

const PUNTOS = (() => {
  const n = 340;
  const salida: { x: number; y: number; r: number; o: number }[] = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const radio = Math.sqrt(1 - y * y);
    const ang = i * 2.399963;
    const z = Math.cos(ang) * radio;
    if (z < -0.15) continue;
    salida.push({
      x: Number((120 + Math.sin(ang) * radio * 100).toFixed(1)),
      y: Number((120 + y * 100).toFixed(1)),
      r: Number((0.6 + (z + 0.15) * 1.25).toFixed(2)),
      o: Number((0.25 + (z + 0.15) * 0.75).toFixed(2)),
    });
  }
  return salida;
})();

/** Esfera de puntos con órbitas, a la manera de un globo de datos. */
export function EsferaPuntos({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 240" aria-hidden className={cn('pointer-events-none select-none', className)}>
      <defs>
        <radialGradient id="esfera-halo" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#5b8def" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#5b8def" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="120" cy="120" r="118" fill="url(#esfera-halo)" />
      <g fill="#bcd2ff">
        {PUNTOS.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} opacity={p.o} />)}
      </g>
      <g fill="none" stroke="#ff6f86" strokeOpacity="0.4" strokeWidth="0.5">
        <ellipse cx="120" cy="120" rx="118" ry="34" transform="rotate(-18 120 120)" />
        <ellipse cx="120" cy="120" rx="112" ry="22" transform="rotate(24 120 120)" strokeOpacity="0.25" />
      </g>
      <circle cx="218" cy="82" r="3" fill="#eaf0fa" />
    </svg>
  );
}

/** Anillos concéntricos de luz que giran muy despacio. */
export function AnillosLuz({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('pointer-events-none absolute rounded-full', className)}>
      <span className="absolute inset-0 rounded-full border border-white/10" />
      <span className="absolute inset-[12%] rounded-full border border-white/10" />
      <span className="anillo-giro absolute inset-[24%] rounded-full border border-dashed border-marino-600/30" />
      <span className="absolute left-1/2 top-0 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-marino-600 shadow-[0_0_14px_#ff6f86]" />
    </div>
  );
}

/** Foco de luz azul que cae desde arriba, como en un estudio. */
export function FocoLuz({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('pointer-events-none absolute', className)}>
      <div
        className="absolute inset-0 blur-2xl"
        style={{ background: 'radial-gradient(50% 80% at 50% 0%, rgb(255 111 134 / 0.5), transparent 75%)', clipPath: 'polygon(35% 0, 65% 0, 100% 100%, 0 100%)' }}
      />
    </div>
  );
}
