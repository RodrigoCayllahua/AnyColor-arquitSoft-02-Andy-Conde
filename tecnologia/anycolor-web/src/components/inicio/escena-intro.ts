// =============================================================
// Intro cinematográfica del inicio: red neuronal roja con pulsos de luz, hebras de seda
// y escenas que cambian con el scroll (logo → "Una década creando color" → 10 años).
// Devuelve una función para limpiar todo al salir de la página.
// =============================================================
type Nodo = { x: number; y: number; vx: number; vy: number; r: number; c: string; f: number };
type Pulso = { a: Nodo; b: Nodo; s: number; v: number };

const COL = ['255,77,103', '255,110,130', '220,50,74', '255,150,165', '235,60,90'];
const ss = (a: number, b: number, x: number) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

export function iniciarIntro(raiz: HTMLElement, cabecera: HTMLElement | null): () => void {
  const q = <T extends HTMLElement>(s: string) => raiz.querySelector(s) as T;
  const intro = q<HTMLElement>('.intro'), cv = q<HTMLCanvasElement>('canvas.seda');
  const s1 = q<HTMLElement>('.s1'), s2 = q<HTMLElement>('.s2'), baja = q<HTMLElement>('.baja');
  const ani = q<HTMLElement>('.aniv'), diez = q<HTMLElement>('.neon-diez'), arco = q<HTMLElement>('.arco'), tx = q<HTMLElement>('.aniv-tx');
  const lns = [...raiz.querySelectorAll<HTMLElement>('.s2 .ln>span')];
  const g = cv.getContext('2d')!;
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let p = 0, ps = 0, vis = true, mx = 0, my = 0, smx = 0, smy = 0, t = 0, cuadroId = 0;
  let nodos: Nodo[] = [], pulsos: Pulso[] = [], W = 0, H = 0, dpr = 1;

  const mover = (e: PointerEvent) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; };
  const leer = () => {
    const r = intro.getBoundingClientRect();
    const total = intro.offsetHeight - innerHeight;
    p = Math.min(Math.max(-r.top / total, 0), 1);
    vis = r.bottom > 0;
    cabecera?.classList.toggle('sobre', r.bottom > 80);
  };
  const medir = () => {
    dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
    const n = Math.round(Math.min(110, (W * H) / 14000));
    nodos = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
      r: 1 + Math.random() * 2.2, c: COL[(Math.random() * COL.length) | 0], f: Math.random() * 6.28,
    }));
  };

  const pintar = () => {
    const k = ss(0, 0.26, ps);
    s1.style.opacity = String(1 - k);
    s1.style.transform = `translate3d(${smx * -14}px,${smy * -10}px,0) scale(${1 + k * 0.9})`;
    s1.style.filter = `blur(${k * 14}px)`;
    baja.style.opacity = String(1 - ss(0, 0.08, ps));
    const e = ss(0.22, 0.36, ps), f = ss(0.5, 0.6, ps);
    lns.forEach((l, i) => { const ei = ss(0.22 + i * 0.05, 0.38 + i * 0.05, ps); l.style.transform = `translateY(${(1 - ei) * 110 + f * -40}%)`; });
    s2.style.opacity = String(e * (1 - f));
    s2.style.filter = `blur(${f * 10}px)`;
    const v = ss(0.58, 0.72, ps);
    ani.style.opacity = String(v);
    ani.classList.toggle('activa', v > 0.5);
    arco.style.setProperty('--v', String(v));
    arco.style.transform = `translate3d(${(1 - v) * -60 + smx * -10}px,${smy * -8}px,0)`;
    tx.style.transform = `translate3d(${(1 - v) * 60}px,0,0)`;
    intro.style.setProperty('--fin', String(ss(0.82, 1, ps)));
    const d = ss(0.66, 0.8, ps);
    diez.style.opacity = String(d < 1 ? d * (0.6 + 0.4 * Math.random()) : 1);
    diez.classList.toggle('neon-on', d >= 1);
  };

  const dibujar = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const cam = 1 + ps * 0.35;
    g.save(); g.translate(W / 2 + smx * 30, H / 2 + smy * 20); g.scale(cam, cam); g.translate(-W / 2, -H / 2);
    g.globalCompositeOperation = 'lighter';
    // Hebras de seda
    for (let i = 0; i < 38; i++) {
      const k = i / 38; g.beginPath();
      for (let x = -40; x <= W + 40; x += 16) {
        const y = H * (0.62 + 0.2 * Math.sin(k * 2.2 + 0.6)) + Math.sin(x * 0.0035 + t * 0.5 + k * 5) * H * 0.12 * (1 + k) + Math.sin(x * 0.009 - t * 0.8 + k * 9) * 22;
        if (x === -40) g.moveTo(x, y); else g.lineTo(x, y);
      }
      const gr = g.createLinearGradient(0, 0, W, 0);
      gr.addColorStop(0, 'rgba(255,77,103,0)');
      gr.addColorStop(0.3 + 0.25 * Math.sin(t * 0.3 + k), `rgba(255,${(70 + 90 * k) | 0},${(95 + 50 * k) | 0},${0.05 + 0.07 * (1 - k)})`);
      gr.addColorStop(0.75, `rgba(220,50,74,${0.02 + 0.03 * k})`);
      gr.addColorStop(1, 'rgba(255,77,103,0)');
      g.strokeStyle = gr; g.lineWidth = 0.6 + 1.2 * (1 - k); g.stroke();
    }
    // Red neuronal con pulsos de luz que viajan por las conexiones
    const D = Math.min(170, W * 0.16);
    for (const a of nodos) { a.x += a.vx; a.y += a.vy; if (a.x < -20) a.x = W + 20; if (a.x > W + 20) a.x = -20; if (a.y < -20) a.y = H + 20; if (a.y > H + 20) a.y = -20; }
    for (let i = 0; i < nodos.length; i++) {
      const a = nodos[i];
      for (let j = i + 1; j < nodos.length; j++) {
        const b = nodos[j], dx = a.x - b.x, dy = a.y - b.y, d = dx * dx + dy * dy;
        if (d < D * D) {
          g.strokeStyle = `rgba(${a.c},${(1 - Math.sqrt(d) / D) * 0.3})`; g.lineWidth = 0.7;
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
          if (Math.random() < 0.0009 && pulsos.length < 26) pulsos.push({ a, b, s: 0, v: 0.006 + Math.random() * 0.01 });
        }
      }
    }
    pulsos = pulsos.filter((u) => u.s <= 1);
    for (const u of pulsos) {
      u.s += u.v;
      const x = u.a.x + (u.b.x - u.a.x) * u.s, y = u.a.y + (u.b.y - u.a.y) * u.s, f = Math.sin(u.s * Math.PI);
      const rg = g.createRadialGradient(x, y, 0, x, y, 6);
      rg.addColorStop(0, `rgba(255,210,218,${0.8 * f})`); rg.addColorStop(0.35, `rgba(255,60,90,${0.5 * f})`); rg.addColorStop(1, 'rgba(255,40,70,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, 6, 0, 6.283); g.fill();
    }
    for (const a of nodos) {
      const pul = 0.6 + 0.4 * Math.sin(t * 2 + a.f);
      const rg = g.createRadialGradient(a.x, a.y, 0, a.x, a.y, a.r * 2.6);
      rg.addColorStop(0, `rgba(${a.c},${0.35 * pul})`); rg.addColorStop(1, `rgba(${a.c},0)`);
      g.fillStyle = rg; g.beginPath(); g.arc(a.x, a.y, a.r * 2.6, 0, 6.283); g.fill();
      g.fillStyle = `rgba(255,225,232,${0.55 * pul})`; g.beginPath(); g.arc(a.x, a.y, Math.max(0.6, a.r * 0.45), 0, 6.283); g.fill();
    }
    g.restore(); g.globalCompositeOperation = 'source-over';
  };

  const cuadro = () => {
    ps += (p - ps) * 0.09; smx += (mx - smx) * 0.05; smy += (my - smy) * 0.05;
    pintar();
    if (vis) { if (!quieto) t += 0.012; dibujar(); }
    cuadroId = requestAnimationFrame(cuadro);
  };

  addEventListener('pointermove', mover, { passive: true });
  addEventListener('scroll', leer, { passive: true });
  addEventListener('resize', leer);
  addEventListener('resize', medir);
  medir(); leer(); ps = p; cuadro();
  return () => {
    cancelAnimationFrame(cuadroId);
    removeEventListener('pointermove', mover); removeEventListener('scroll', leer);
    removeEventListener('resize', leer); removeEventListener('resize', medir);
  };
}
