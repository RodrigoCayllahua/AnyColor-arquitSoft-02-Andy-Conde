import { MapPin } from 'lucide-react';
import { SEDES } from './sedes';
import { Marca } from './barra-superior';

export function Pie() {
  return (
    <footer className="mt-16 border-t border-borde bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-3">
        <div>
          <Marca />
          <p className="mt-3 max-w-xs text-sm text-suave">Salón de belleza en Ayacucho. Reserva en línea, sin esperar respuesta por WhatsApp.</p>
        </div>
        {SEDES.map((s) => (
          <div key={s.nombre}>
            <h3 className="text-sm font-semibold">{s.nombre}</h3>
            <p className="mt-2 flex items-start gap-1.5 text-sm text-suave">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />{s.direccion}
            </p>
          </div>
        ))}
      </div>
      <p className="border-t border-borde py-4 text-center text-xs text-suave">AnyColor Salón · Ayacucho, Perú</p>
    </footer>
  );
}
