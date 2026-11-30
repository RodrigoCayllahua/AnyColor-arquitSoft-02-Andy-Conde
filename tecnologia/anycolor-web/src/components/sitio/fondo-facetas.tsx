// Fondo de facetas: polígonos oscuros en la paleta marina, como cristal tallado, con un foco de luz.
const FACETAS: { p: string; f: string }[] = [
  { p: '0,0 520,0 300,380', f: '#0b1d42' },
  { p: '520,0 1000,0 760,300 300,380', f: '#0a1936' },
  { p: '1000,0 1600,0 1250,330 760,300', f: '#112a58' },
  { p: '1600,0 1600,420 1250,330', f: '#0a1a3a' },
  { p: '0,0 300,380 0,560', f: '#08142c' },
  { p: '300,380 760,300 640,640 220,700', f: '#0e2247' },
  { p: '760,300 1250,330 1120,700 640,640', f: '#07132b' },
  { p: '1250,330 1600,420 1600,900 1120,700', f: '#0c2048' },
  { p: '0,560 300,380 220,700 0,900', f: '#0a1a3a' },
  { p: '220,700 640,640 520,900 0,900', f: '#06101f' },
  { p: '640,640 1120,700 1000,900 520,900', f: '#0d2148' },
  { p: '1120,700 1600,900 1000,900', f: '#081631' },
];

export function FondoFacetas() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden bg-[#06101f]">
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        {FACETAS.map((f, i) => (
          <polygon key={i} points={f.p} fill={f.f} stroke="#7aa7ff" strokeOpacity="0.12" strokeWidth="1.2" />
        ))}
      </svg>
      <div className="absolute inset-0" style={{ background: 'radial-gradient(55% 60% at 50% 0%, rgb(30 76 154 / 0.7), transparent 70%), radial-gradient(45% 45% at 85% 95%, rgb(91 141 239 / 0.18), transparent 70%)' }} />
    </div>
  );
}
