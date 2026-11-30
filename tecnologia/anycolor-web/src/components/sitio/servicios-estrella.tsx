'use client';
// Servicios estrella: tarjetas visuales con foto real cuando la categoría la tiene.
import { Clock } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import Link from 'next/link';
import type { Servicio } from '@/lib/api';
import { fotoDeCategoria } from '@/lib/contenido';
import { VisualCategoria } from './categorias';
import { ahorro, enOferta, Precio } from './precio';

function Tarjeta({ servicio }: { servicio: Servicio }) {
  const foto = fotoDeCategoria(servicio.categoria);
  return (
    <motion.li whileHover={{ y: -4 }} transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }} className="group">
      <Link
        href={`/reservar?servicio=${encodeURIComponent(servicio.id)}`}
        className="relative flex aspect-[3/4] flex-col justify-end overflow-hidden rounded-2xl bg-marino-900 text-white shadow-tarjeta transition-shadow duration-200 hover:shadow-flota"
      >
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-[var(--ease-out)] group-hover:scale-105" />
        ) : <VisualCategoria categoria={servicio.categoria} />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" aria-hidden />
        <span className="absolute left-3 top-3 rounded-full bg-black/40 px-2.5 py-1 text-xs font-medium backdrop-blur-md">{servicio.categoria}</span>
        {enOferta(servicio) && <span className="absolute right-3 top-3 rounded-full bg-carmesi-600 px-2.5 py-1 text-xs font-bold">−{ahorro(servicio)}%</span>}
        <div className="relative p-4">
          <h3 className="line-clamp-2 font-serif text-lg font-semibold leading-tight sm:text-xl">{servicio.nombre}</h3>
          <div className="mt-2 flex items-center justify-between gap-2 text-sm">
            <Precio servicio={servicio} className="font-semibold" />
            <span className="flex items-center gap-1 text-white/80"><Clock className="size-3.5" aria-hidden />{servicio.duracionMin} min</span>
          </div>
        </div>
      </Link>
    </motion.li>
  );
}

export function ServiciosEstrella({ servicios }: { servicios: Servicio[] }) {
  return (
    <MotionConfig reducedMotion="user">
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {servicios.map((s) => <Tarjeta key={s.id} servicio={s} />)}
      </ul>
    </MotionConfig>
  );
}
