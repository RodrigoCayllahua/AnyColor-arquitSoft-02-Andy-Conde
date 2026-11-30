'use client';
import { MapPin, Phone } from 'lucide-react';
import { Marca } from './barra-superior';
import { HORARIO } from './contacto';
import { enlaceTelefono, useSedes } from './sedes';

export function Pie() {
  const sedes = useSedes();
  const principal = sedes?.find((s) => s.principal);
  return (
    <footer className="mt-10 border-t border-borde bg-white pb-24 md:pb-0">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <Marca />
          <p className="mt-3 max-w-xs text-sm text-suave">Salón de belleza en Lima. Reserva en línea y llega con tu turno asegurado.</p>
          {principal?.telefono && (
            <a href={enlaceTelefono(principal.telefono)} className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-marino-700 hover:underline">
              <Phone className="size-4" aria-hidden />{principal.telefono}
            </a>
          )}
        </div>
        <div>
          <h3 className="text-sm font-semibold">Sedes</h3>
          <ul className="mt-2 space-y-1.5 text-sm text-suave">
            {(sedes ?? []).map((s) => (
              <li key={s.id} className="flex items-start gap-1.5">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span><span className="font-medium text-texto">{s.distrito}</span> · {s.direccion}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Horario</h3>
          <dl className="mt-2 space-y-1.5 text-sm text-suave">
            {HORARIO.map((h) => (
              <div key={h.dias} className="flex justify-between gap-4 md:justify-start"><dt>{h.dias}</dt><dd className="tabular-nums text-texto">{h.horas}</dd></div>
            ))}
          </dl>
        </div>
      </div>
      <p className="border-t border-borde py-4 text-center text-xs text-suave">AnyColor Salón · Lima, Perú</p>
    </footer>
  );
}
