import { Brush, Droplets, Eye, Gem, Hand, Palette, Scissors, Sparkles, Waves, type LucideIcon } from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/cn';

interface Estilo { icono: LucideIcon; fondo: string }

const sinAcentos = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Composición de cada especialidad: ícono y degradado de la paleta del salón. */
const ESTILOS: { clave: RegExp; estilo: Estilo }[] = [
  { clave: /balayage|mecha|rubio|platin/, estilo: { icono: Sparkles, fondo: 'from-[#2d5fc4] via-[#1f4690] to-[#1c1a1e]' } },
  { clave: /color|tinte|tono/, estilo: { icono: Palette, fondo: 'from-[#3d6fd6] via-[#2a4f9e] to-[#1c1a1e]' } },
  { clave: /corte|barba|peluq/, estilo: { icono: Scissors, fondo: 'from-[#5c1424] via-[#2a1418] to-[#121114]' } },
  { clave: /una|manicur|pedicur|nail/, estilo: { icono: Hand, fondo: 'from-[#4f86e8] via-[#8e1d31] to-[#10285a]' } },
  { clave: /alis|keratin|botox|tratamiento|hidrat/, estilo: { icono: Droplets, fondo: 'from-[#2a8c9e] via-[#1f5f86] to-[#0a1f3f]' } },
  { clave: /peinad|ondas|recogido|novia/, estilo: { icono: Waves, fondo: 'from-[#5b6fd6] via-[#43509f] to-[#0e1c42]' } },
  { clave: /ceja|pestana|lash/, estilo: { icono: Eye, fondo: 'from-[#6a5fc9] via-[#4a478f] to-[#0e1c42]' } },
  { clave: /maquill/, estilo: { icono: Brush, fondo: 'from-[#5d86d8] via-[#3f5ea8] to-[#1a2a5e]' } },
];
const OTRO: Estilo = { icono: Gem, fondo: 'from-[#8e1d31] via-[#3a1219] to-[#121114]' };

export function estiloCategoria(categoria: string): Estilo {
  const texto = sinAcentos(categoria);
  return ESTILOS.find((e) => e.clave.test(texto))?.estilo ?? OTRO;
}

export const slugCategoria = (categoria: string) =>
  sinAcentos(categoria).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Categorías que ya tienen foto en public/servicios/<categoria>.jpg.
 * Al subir una imagen se agrega aquí su nombre (por ejemplo 'coloracion') y reemplaza la composición.
 */
const CON_FOTO = new Set<string>([]);

/** Fondo de una tarjeta de servicio: foto si existe y, si no, composición con degradado e ícono. */
export function VisualCategoria({ categoria }: { categoria: string }) {
  const { icono: Icono, fondo } = estiloCategoria(categoria);
  const slug = slugCategoria(categoria);
  if (CON_FOTO.has(slug)) {
    return (
      <div className="absolute inset-0">
        <Image src={`/servicios/${slug}.jpg`} alt="" fill sizes="288px" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#121114]/80 via-[#121114]/10 to-transparent" />
      </div>
    );
  }
  return (
    <div aria-hidden className={cn('grano absolute inset-0 overflow-hidden bg-gradient-to-br', fondo)}>
      <span className="absolute -right-12 -top-12 size-52 rounded-full border border-white/15" />
      <span className="absolute -right-4 -top-4 size-36 rounded-full border border-white/20" />
      <Icono className="absolute right-6 top-6 size-14 text-white/85" strokeWidth={1.25} />
      <span className="absolute -bottom-10 -left-6 font-serif text-[11rem] leading-none text-white/[0.07]">
        {categoria.charAt(0)}
      </span>
    </div>
  );
}
