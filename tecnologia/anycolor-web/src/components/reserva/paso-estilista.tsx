'use client';
// Paso 2: estilistas habilitadas para TODOS los servicios elegidos.
import { Check, MapPin, UserRoundX } from 'lucide-react';
import type { Estilista } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Paginado } from './paginado';

const inicial = (nombre: string) => nombre.trim().charAt(0).toUpperCase();
const sedeCorta = (sede: string) => sede.replace(/^AnyColor\s+/i, '');

export function Avatar({ nombre, elegido, className }: { nombre: string; elegido?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full font-serif text-lg',
        elegido ? 'bg-white text-boton' : 'bg-gradient-to-br from-[#2a5cb3] to-[#163a78] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]',
        className ?? 'size-11',
      )}
    >
      {inicial(nombre)}
    </span>
  );
}

interface Props {
  estilistas: Estilista[] | null;
  elegida: Estilista | null;
  onElegir: (e: Estilista) => void;
  onVolver: () => void;
}

export function PasoEstilista({ estilistas, elegida, onElegir, onVolver }: Props) {
  if (!estilistas) {
    return (
      <div className="grid flex-1 grid-cols-1 content-start gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
        {Array.from({ length: 3 }, (_, i) => <div key={i} className="esqueleto h-[4.5rem] rounded-2xl bg-white/70" />)}
      </div>
    );
  }
  if (!estilistas.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-marino-50 text-marino-700"><UserRoundX className="size-6" aria-hidden /></span>
        <p className="mt-3 font-semibold">Ninguna estilista hace todos esos servicios juntos</p>
        <p className="mt-1 max-w-sm text-sm text-suave">Quita alguno y resérvalo en otra cita; así encontramos quién te atienda.</p>
        <button type="button" onClick={onVolver} className="presiona mt-4 h-10 rounded-full border border-borde-fuerte bg-white/80 px-5 text-sm font-semibold hover:bg-white">Cambiar servicios</button>
      </div>
    );
  }
  return (
    <Paginado
      items={estilistas}
      clave={(e) => e.id}
      alto={72}
      anchoMin={240}
      maxColumnas={3}
      etiqueta="Estilistas"
      claveInicial={elegida?.id}
      render={(e) => {
        const activa = elegida?.id === e.id;
        return (
          <button
            type="button"
            aria-pressed={activa}
            onClick={() => onElegir(e)}
            className={cn(
              'presiona flex size-full items-center gap-3 rounded-2xl border px-3.5 text-left',
              activa
                ? 'border-boton bg-boton text-white shadow-[0_10px_24px_rgb(22_58_120/0.28)]'
                : 'border-white bg-white/75 shadow-[0_1px_2px_rgb(15_27_51/0.06)] hover:border-[#7AA7FF] hover:bg-white',
            )}
          >
            <Avatar nombre={e.nombre} elegido={activa} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{e.nombre}</span>
              <span className={cn('mt-0.5 flex items-center gap-1 text-xs', activa ? 'text-white/75' : 'text-suave')}>
                <MapPin className="size-3.5 shrink-0" aria-hidden /><span className="truncate">Sede {sedeCorta(e.sede)}</span>
              </span>
            </span>
            {activa && <Check className="size-5 shrink-0" strokeWidth={2.5} aria-hidden />}
          </button>
        );
      }}
    />
  );
}

export { sedeCorta };
