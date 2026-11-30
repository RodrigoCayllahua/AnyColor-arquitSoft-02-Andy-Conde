'use client';
// Sedes y horario: tres tarjetas con dirección, cómo llegar y llamada directa.
import { Navigation, Phone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { estiloBoton } from '@/components/ui/button';
import { Reveal } from '@/components/ui/reveal';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { HORARIO } from './contacto';
import { abiertoAhora, enlaceTelefono, useSedes } from './sedes';

/** Las tres sedes forman un triángulo en Lima; el dibujo lo sugiere sin pretender ser un mapa. */
function Triangulo() {
  return (
    <svg viewBox="0 0 120 96" aria-hidden className="h-20 w-28 text-white">
      <path d="M60 14 L14 78 L104 70 Z" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 4" opacity="0.5" />
      <circle cx="60" cy="14" r="5" className="fill-[#ff8a9b]" />
      <circle cx="14" cy="78" r="5" fill="currentColor" />
      <circle cx="104" cy="70" r="5" fill="currentColor" />
    </svg>
  );
}

export function EstadoHorario({ className }: { className?: string }) {
  const [abierto, setAbierto] = useState<boolean | null>(null);
  useEffect(() => {
    setAbierto(abiertoAhora());
    const t = setInterval(() => setAbierto(abiertoAhora()), 60_000);
    return () => clearInterval(t);
  }, []);
  if (abierto === null) return null;
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', abierto ? 'text-ok-700' : 'text-suave', className)}>
      <span className={cn('size-2 rounded-full', abierto ? 'bg-ok-700' : 'bg-suave/60')} aria-hidden />
      {abierto ? 'Abierto ahora' : 'Cerrado por ahora'}
    </span>
  );
}

export function SeccionSedes() {
  const sedes = useSedes();
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        {sedes === null
          ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-60" />)
          : sedes.map((s, i) => (
            <Reveal key={s.id} retraso={i * 0.07} className="h-full">
              <article className="flex h-full flex-col rounded-2xl border border-borde bg-white p-5 shadow-tarjeta">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-carmesi-700">{s.distrito}</p>
                  {s.principal && <span className="rounded-full bg-carmesi-50 px-2.5 py-0.5 text-xs font-semibold text-carmesi-700">Sede principal</span>}
                </div>
                <h3 className="mt-2 font-serif text-xl font-semibold text-marino-800">{s.nombre}</h3>
                <p className="mt-1 text-sm text-suave">{s.direccion}</p>
                <p className="mt-3 text-sm text-suave">Lun a sáb 10:00 – 20:00<br />Dom 10:00 – 17:00</p>
                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  <a href={s.mapsUrl} target="_blank" rel="noopener noreferrer" className={estiloBoton('marino', 'md')}>
                    <Navigation className="size-4" aria-hidden />Cómo llegar<span className="sr-only"> a {s.nombre} (se abre en otra pestaña)</span>
                  </a>
                  {s.telefono && (
                    <a href={enlaceTelefono(s.telefono)} className={estiloBoton('secundario', 'md')} aria-label={`Llamar a ${s.nombre}: ${s.telefono}`}>
                      <Phone className="size-4" aria-hidden />Llamar
                    </a>
                  )}
                </div>
              </article>
            </Reveal>
          ))}
      </div>

      <section aria-labelledby="horario" className="grid items-center gap-5 rounded-2xl bg-marino-800 p-6 text-white sm:grid-cols-[auto_1fr_auto]">
        <Triangulo />
        <div>
          <h3 id="horario" className="font-serif text-xl font-semibold">Horario de atención</h3>
          <p className="mt-1 text-sm text-marino-200">Las tres sedes atienden igual.</p>
          <EstadoHorario className="mt-3 !text-white [&>span:first-child]:!bg-emerald-300" />
        </div>
        <dl className="grid grid-cols-2 gap-6 text-sm sm:text-right">
          {HORARIO.map((h) => (
            <div key={h.dias}>
              <dt className="text-marino-200">{h.dias}</dt>
              <dd className="text-lg font-semibold tabular-nums">{h.horas}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
