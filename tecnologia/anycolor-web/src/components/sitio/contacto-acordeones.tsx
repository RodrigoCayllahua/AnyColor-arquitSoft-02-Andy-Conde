'use client';
// Sedes, horarios y contacto en acordeones accesibles.
import { Clock, MapPin, MessageCircle, Navigation, Phone } from 'lucide-react';
import { Acordeon } from '@/components/ui/acordeon';
import { estiloBoton } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { HORARIO, WHATSAPP } from './contacto';
import { EstadoHorario } from './seccion-sedes';
import { enlaceTelefono, useSedes } from './sedes';

export function ContactoAcordeones() {
  const sedes = useSedes();
  const principal = sedes?.find((s) => s.principal && s.telefono);
  const wa = `https://wa.me/${WHATSAPP.numero}?text=${encodeURIComponent(WHATSAPP.mensaje)}`;
  return (
    <div className="space-y-3">
      <Acordeon titulo="Nuestras sedes" resumen="Surco · San Borja · Miraflores" icono={MapPin} abierto>
        {sedes === null ? <Skeleton className="h-24" /> : (
          <ul className="divide-y divide-borde">
            {sedes.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="font-medium">{s.nombre}{s.principal && <span className="ml-2 rounded-full bg-carmesi-50 px-2 py-0.5 text-xs font-semibold text-carmesi-700">Principal</span>}</p>
                  <p className="text-sm text-suave">{s.direccion}</p>
                </div>
                <div className="flex gap-2">
                  <a href={s.mapsUrl} target="_blank" rel="noopener noreferrer" className={estiloBoton('marino', 'sm')}>
                    <Navigation className="size-4" aria-hidden />Cómo llegar<span className="sr-only"> a {s.nombre} (se abre en otra pestaña)</span>
                  </a>
                  {s.telefono && (
                    <a href={enlaceTelefono(s.telefono)} className={estiloBoton('secundario', 'sm')} aria-label={`Llamar a ${s.nombre}: ${s.telefono}`}>
                      <Phone className="size-4" aria-hidden />Llamar
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Acordeon>

      <Acordeon titulo="Horario de atención" resumen="Las tres sedes atienden igual" icono={Clock}>
        <dl className="grid gap-4 sm:grid-cols-2">
          {HORARIO.map((h) => (
            <div key={h.dias}>
              <dt className="text-sm text-suave">{h.dias}</dt>
              <dd className="font-serif text-2xl font-semibold tabular-nums">{h.horas}</dd>
            </div>
          ))}
        </dl>
        <EstadoHorario className="mt-3" />
      </Acordeon>

      <Acordeon titulo="Escríbenos" resumen="Resolvemos tus dudas antes de reservar" icono={MessageCircle}>
        <div className="flex flex-wrap gap-3">
          <a href={wa} target="_blank" rel="noopener noreferrer" className={estiloBoton('primario', 'md', 'bg-whatsapp hover:bg-whatsapp hover:brightness-110')}>
            <MessageCircle className="size-4" aria-hidden />WhatsApp<span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
          {principal?.telefono && (
            <a href={enlaceTelefono(principal.telefono)} className={estiloBoton('secundario', 'md')}>
              <Phone className="size-4" aria-hidden />{principal.telefono}
            </a>
          )}
        </div>
      </Acordeon>
    </div>
  );
}
