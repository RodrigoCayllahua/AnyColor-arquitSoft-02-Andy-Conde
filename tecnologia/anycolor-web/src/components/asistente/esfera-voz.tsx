'use client';
// =============================================================
// Esfera de voz del asistente (estilo "Jarvis"): una nube de partículas en forma de esfera
// que se deforma como un líquido. Se mueve suave en reposo y con fuerza cuando "habla".
// Colores de la marca: rojo del corazón de AnyColor, rosa y blanco brillante.
// Dibujada en <canvas> (sin librerías). Con "reducir movimiento" queda quieta.
// =============================================================
import { useEffect, useRef } from 'react';
export type EstadoOrbe = 'reposo' | 'escuchando' | 'hablando';

const PUNTOS = 900;

/** Puntos repartidos de forma pareja sobre una esfera (espiral de Fibonacci). */
function esfera(n: number) {
  const puntos: [number, number, number][] = [];
  const oro = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const t = oro * i;
    puntos.push([Math.cos(t) * r, y, Math.sin(t) * r]);
  }
  return puntos;
}

export function EsferaVoz({ estado = 'reposo', className, puntos: cantidad = PUNTOS, sinHalo = false }: {
  estado?: EstadoOrbe; className?: string; puntos?: number; sinHalo?: boolean;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const energia = useRef(0.15);
  const objetivo = estado === 'hablando' ? 1 : estado === 'escuchando' ? 0.55 : 0.15;

  useEffect(() => {
    const c = lienzo.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const puntos = esfera(cantidad);
    let cuadro = 0;
    let t = 0;

    const dibujar = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = c.clientWidth, h = c.clientHeight;
      if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);

      energia.current += (objetivo - energia.current) * 0.06; // transición suave entre estados
      const e = energia.current;
      t += quieto ? 0 : 0.012 + e * 0.03;
      const radio = Math.min(w, h) * (sinHalo ? 0.4 : 0.34);
      const cx = w / 2, cy = h / 2;

      // Resplandor de fondo
      const halo = g.createRadialGradient(cx, cy, radio * 0.2, cx, cy, radio * 1.6);
      halo.addColorStop(0, `rgba(255, 120, 140, ${0.22 + e * 0.25})`);
      halo.addColorStop(0.5, `rgba(226, 51, 74, ${0.1 + e * 0.12})`);
      halo.addColorStop(1, 'rgba(226, 51, 74, 0)');
      if (!sinHalo) { g.fillStyle = halo; g.fillRect(0, 0, w, h); }

      g.globalCompositeOperation = 'lighter';
      const giro = t * 0.6, cg = Math.cos(giro), sg = Math.sin(giro);
      for (const [x0, y0, z0] of puntos) {
        // Deformación tipo líquido: suma de ondas que cambian con el tiempo
        const onda = Math.sin(x0 * 3 + t * 2.1) * Math.cos(y0 * 4 - t * 1.7) + Math.sin(z0 * 5 + t * 2.6) * 0.6;
        const r = radio * (1 + onda * (0.04 + e * 0.12));
        // Rotación sobre el eje vertical
        const x = (x0 * cg - z0 * sg) * r, z = (x0 * sg + z0 * cg) * r, y = y0 * r;
        const p = 1 / (1 - z / (radio * 4)); // perspectiva
        const px = cx + x * p, py = cy + y * p;
        const frente = (z / radio + 1) / 2; // 0 atrás · 1 adelante
        const borde = 1 - Math.abs(z / r); // el contorno brilla más, como en el video
        const alfa = 0.12 + frente * 0.45 + borde * 0.35;
        // Del rojo de la marca (atrás) al blanco rosado (adelante)
        const rojo = 226 + frente * 29, verde = 51 + frente * 170, azul = 74 + frente * 160;
        g.fillStyle = `rgba(${rojo | 0}, ${verde | 0}, ${azul | 0}, ${Math.min(alfa, 1)})`;
        const tam = (0.7 + frente * 1.1) * p;
        g.fillRect(px - tam / 2, py - tam / 2, tam, tam);
      }
      g.globalCompositeOperation = 'source-over';
      if (!quieto) cuadro = requestAnimationFrame(dibujar);
    };
    dibujar();
    return () => cancelAnimationFrame(cuadro);
  }, [objetivo, cantidad, sinHalo]);

  return <canvas ref={lienzo} aria-hidden className={className} />;
}
