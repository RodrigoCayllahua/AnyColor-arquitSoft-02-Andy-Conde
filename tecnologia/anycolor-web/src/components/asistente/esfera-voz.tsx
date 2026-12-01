'use client';
// =============================================================
// Esfera de voz del asistente (estilo "Jarvis"): una nube de partículas en forma de esfera
// que se deforma como un líquido. Se mueve suave en reposo y con fuerza cuando "habla".
// Estilo: líquido neón iridiscente con el rojo como protagonista, más un velo de partículas.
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
      halo.addColorStop(0, `rgba(230, 40, 90, ${0.25 + e * 0.25})`);
      halo.addColorStop(0.5, `rgba(155, 17, 30, ${0.14 + e * 0.12})`);
      halo.addColorStop(1, 'rgba(226, 51, 74, 0)');
      if (!sinHalo) { g.fillStyle = halo; g.fillRect(0, 0, w, h); }

      // Cuerpo de líquido neón: contorno que se deforma, relleno iridiscente con el rojo como color principal
      const lados = 96;
      g.beginPath();
      for (let i = 0; i <= lados; i++) {
        const a = (i / lados) * Math.PI * 2;
        const ondula = Math.sin(a * 3 + t * 1.6) * 0.5 + Math.sin(a * 5 - t * 2.2) * 0.3 + Math.sin(a * 2 + t) * 0.2;
        const rr = radio * 0.96 * (1 + ondula * (0.015 + e * 0.045)); // casi un círculo perfecto
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
      if (typeof (g as { createConicGradient?: unknown }).createConicGradient === 'function') {
        const iris = g.createConicGradient(t * 0.5, cx, cy);
        iris.addColorStop(0, '#ff1f3d');    // rojo neón (protagonista)
        iris.addColorStop(0.18, '#ff4d6d');
        iris.addColorStop(0.3, '#c2185b');  // magenta
        iris.addColorStop(0.42, '#7b2ff7'); // violeta
        iris.addColorStop(0.5, '#ff1f3d');
        iris.addColorStop(0.64, '#ff7a3d'); // naranja
        iris.addColorStop(0.78, '#e0115f');
        iris.addColorStop(0.88, '#2ec5ff'); // destello cian pequeño
        iris.addColorStop(1, '#ff1f3d');
        g.fillStyle = iris;
      } else {
        g.fillStyle = '#e0115f';
      }
      g.globalAlpha = 0.9;
      g.fill();
      // Efecto hundido (cóncavo): sombra arriba, luz reflejada abajo, como líquido dentro de un cuenco
      const sombra = g.createLinearGradient(cx, cy - radio, cx, cy + radio);
      sombra.addColorStop(0, 'rgba(15, 0, 6, 0.7)');
      sombra.addColorStop(0.45, 'rgba(15, 0, 6, 0.15)');
      sombra.addColorStop(1, 'rgba(15, 0, 6, 0)');
      g.fillStyle = sombra;
      g.fill();
      const reflejo = g.createRadialGradient(cx + radio * 0.2, cy + radio * 0.55, 0, cx + radio * 0.2, cy + radio * 0.55, radio * 0.55);
      reflejo.addColorStop(0, 'rgba(255, 220, 230, 0.6)');
      reflejo.addColorStop(1, 'rgba(255, 220, 230, 0)');
      g.fillStyle = reflejo;
      g.fill();
      // Borde brillante del cuenco (antes de dibujar las ondas, que cambian el trazo)
      g.lineWidth = 1.2;
      g.strokeStyle = 'rgba(255, 170, 190, 0.85)';
      g.stroke();
      // Ondas líquidas dentro del cuenco
      g.save();
      g.clip();
      g.lineWidth = 1.4;
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        for (let x = -radio; x <= radio; x += 3) {
          const y = cy + radio * (k * 0.28 - 0.15) + Math.sin(x / radio * 3 + t * 2 + k) * radio * (0.06 + e * 0.08);
          if (x === -radio) g.moveTo(cx + x, y); else g.lineTo(cx + x, y);
        }
        g.strokeStyle = `rgba(255, ${140 + k * 30}, ${170 + k * 20}, ${0.35 - k * 0.08})`;
        g.stroke();
      }
      g.restore();
      g.globalAlpha = 1;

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
        const alfa = 0.06 + frente * 0.3 + borde * 0.25;
        // Aurora rubí: bandas que recorren la esfera entre rubí, magenta y rosa coral
        const banda = Math.sin(y0 * 3.2 + t * 1.3) * 0.5 + Math.sin(x0 * 2.4 - t * 0.9) * 0.5;
        const tono = 350 + banda * 22; // 328 magenta … 372(=12) coral
        const luz = 42 + frente * 30 + borde * 18;
        g.fillStyle = `hsla(${tono.toFixed(0)}, 92%, ${Math.min(luz, 92).toFixed(0)}%, ${Math.min(alfa, 1).toFixed(2)})`;
        const tam = (0.6 + frente * 0.9) * p;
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
