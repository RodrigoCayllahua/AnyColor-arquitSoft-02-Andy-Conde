'use client';
// Figura central del hero: la modelo (public/hero/modelo.png) o, mientras no exista, fotos reales en marcos de vidrio.
import Image from 'next/image';
import { motion, MotionConfig } from 'motion/react';
import { AnillosLuz, EsferaPuntos } from './formas';

const entrada = { duration: 0.9, ease: [0.23, 1, 0.32, 1] as [number, number, number, number] };

function Marco({ src, className, retraso = 0 }: { src: string; className: string; retraso?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...entrada, delay: retraso }}
      className={`vidrio absolute overflow-hidden p-1.5 ${className}`}
    >
      <Image src={src} alt="" fill sizes="(max-width: 768px) 60vw, 28vw" className="rounded-[inherit] object-cover p-1.5" priority />
    </motion.div>
  );
}

export function HeroFigura({ hayModelo }: { hayModelo: boolean }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className={hayModelo ? "relative mx-auto aspect-[2/3] w-full max-w-sm md:max-w-none" : "relative mx-auto aspect-[4/5] w-full max-w-md md:max-w-none"} aria-hidden>
        <AnillosLuz className="-inset-[6%]" />
        <EsferaPuntos className="absolute -bottom-[6%] -left-[10%] w-[55%] opacity-90" />

        {hayModelo ? (
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={entrada} className="absolute inset-0">
            <Image
              src="/hero/modelo.png"
              alt=""
              fill
              priority
              sizes="(max-width: 768px) 80vw, 40vw"
              className="object-cover object-top [mask-image:linear-gradient(to_bottom,transparent,#000_14%,#000_65%,transparent),linear-gradient(to_right,transparent,#000_22%,#000_78%,transparent)] [mask-composite:intersect] [-webkit-mask-composite:source-in]"
            />
          </motion.div>
        ) : (
          <div className="flota absolute inset-0">
            <Marco src="/resultados/mechas-2-portada.jpg" className="inset-x-[16%] top-0 bottom-[8%] rounded-t-[999px] rounded-b-[2rem]" />
            <Marco src="/resultados/unas-1.jpg" className="-left-[2%] top-[14%] aspect-square w-[34%] rounded-3xl" retraso={0.15} />
            <Marco src="/resultados/peinados-1-portada.jpg" className="-right-[2%] bottom-[18%] aspect-[4/5] w-[36%] rounded-3xl" retraso={0.3} />
          </div>
        )}

        <p className="vidrio absolute -right-1 top-[6%] rounded-full px-3.5 py-1.5 text-xs font-medium text-texto sm:-right-4">3 sedes en Lima</p>
      </div>
    </MotionConfig>
  );
}
