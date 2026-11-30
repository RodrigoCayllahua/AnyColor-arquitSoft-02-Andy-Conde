import { Brush, Droplets, Eye, Gem, Hand, Palette, Scissors, Sparkles, Waves, type LucideIcon } from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/cn';

interface Estilo { icono: LucideIcon; fondo: string }

const sinAcentos = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Composición de cada especialidad: ícono y degradado de la paleta del salón. */
const ESTILOS: { clave: RegExp; estilo: Estilo }[] = [
  { clave: /balayage|mecha|rubio|platin/, estilo: { icono: Sparkles, fondo: 'from-[#c2415d] via-[#a3304f] to-marino-700' } },
  { clave: /color|tinte|tono/, estilo: { icono: Palette, fondo: 'from-carmesi-600 via-carmesi-700 to-marino-800' } },
  { clave: /corte|barba|peluq/, estilo: { icono: Scissors, fondo: 'from-marino-700 via-marino-800 to-marino-900' } },
  { clave: /una|manicur|pedicur|nail/, estilo: { icono: Hand, fondo: 'from-[#d94868] via-carmesi-700 to-[#8c1f3b]' } },
  { clave: /alis|keratin|botox|tratamiento|hidrat/, estilo: { icono: Droplets, fondo: 'from-marino-600 via-[#2c4a7e] to-marino-800' } },
  { clave: /peinad|ondas|recogido|novia/, estilo: { icono: Waves, fondo: 'from-[#8a3a6b] via-[#6e3163] to-marino-800' } },
  { clave: /ceja|pestana|lash/, estilo: { icono: Eye, fondo: 'from-[#5c3f8f] via-[#46357f] to-marino-800' } },
  { clave: /maquill/, estilo: { icono: Brush, fondo: 'from-[#b83a5c] via-[#8e2d55] to-[#3d2a60]' } },
];
const OTRO: Estilo = { icono: Gem, fondo: 'from-marino-600 via-marino-700 to-marino-900' };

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
        <div className="absolute inset-0 bg-gradient-to-t from-marino-900/80 via-marino-900/10 to-transparent" />
      </div>
    );
  }
  return (
    <div aria-hidden className={cn('grano absolute inset-0 overflow-hidden bg-gradient-to-br', fondo)}>
      <span className="absolute -right-12 -top-12 size-52 rounded-full border border-white/15" />
      <span className="absolute -right-4 -top-4 size-36 rounded-full border border-white/20" />
      <Icono className="absolute right-6 top-6 size-14 text-white/85" strokeWidth={1.25} />
      <span className="absolute -bottom-10 -left-6 font-serif text-[11rem] font-semibold leading-none text-white/[0.07]">
        {categoria.charAt(0)}
      </span>
    </div>
  );
}
