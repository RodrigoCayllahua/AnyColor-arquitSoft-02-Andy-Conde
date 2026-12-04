'use client';
// Paso 4: tarjeta de resumen antes de confirmar, y la pantalla de éxito con la opción de pagar el adelanto.
import { CalendarCheck2, CalendarDays, Clock, CreditCard, LogIn, MapPin } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { fechaDeDia, precioFinal, soles, type Estilista, type Servicio } from '@/lib/api';
import { diaDeLima, duracionTexto, horaCorta } from '@/lib/api-reservas';
import { Avatar, sedeCorta } from './paso-estilista';

interface Props {
  elegidos: Servicio[];
  estilista: Estilista;
  turno: string;
  turnoFin: string;
  duracion: number;
  total: number;
  conSesion: boolean;
  guardado: boolean;
}

export function PasoConfirmar({ elegidos, estilista, turno, turnoFin, duracion, total, conSesion, guardado }: Props) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="vidrio mx-auto flex w-full max-w-xl min-h-0 flex-col rounded-3xl p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <Avatar nombre={estilista.nombre} />
          <div className="min-w-0">
            <p className="truncate font-semibold">{estilista.nombre}</p>
            <p className="flex items-center gap-1 text-xs text-suave"><MapPin className="size-3.5" aria-hidden />Sede {sedeCorta(estilista.sede)}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <p className="flex items-center gap-2 rounded-xl bg-white/70 px-3 py-2.5">
            <CalendarDays className="size-4 shrink-0 text-marino-700" aria-hidden />
            <span className="first-letter:uppercase">{fechaDeDia(diaDeLima(turno), { weekday: 'long', day: 'numeric', month: 'short' })}</span>
          </p>
          <p className="flex items-center gap-2 rounded-xl bg-white/70 px-3 py-2.5">
            <Clock className="size-4 shrink-0 text-marino-700" aria-hidden />
            <span className="tabular-nums">{horaCorta(turno)} – {horaCorta(turnoFin)}</span>
          </p>
        </div>
        <ul className="mt-3 min-h-0 divide-y divide-borde overflow-hidden border-y border-borde text-sm">
          {elegidos.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate">{s.nombre} <span className="text-xs text-suave">· {duracionTexto(s.duracionMin)}</span></span>
              <span className="shrink-0 tabular-nums">{soles(precioFinal(s))}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-end justify-between">
          <p className="text-xs text-suave">{duracionTexto(duracion)} en total</p>
          <p className="font-serif text-2xl tabular-nums">{soles(total)}</p>
        </div>
      </div>
      <p className="mx-auto mt-3 flex max-w-xl items-center gap-2 px-1 text-center text-xs text-suave">
        {conSesion
          ? guardado
            ? 'Puedes pagar el adelanto en línea después de confirmar, o pagar todo en el salón.'
            : 'Estamos guardando tu horario…'
          : <><LogIn className="size-3.5 shrink-0" aria-hidden />Para confirmar te pediremos ingresar; tu elección se mantiene.</>}
      </p>
    </div>
  );
}

export interface CitaConfirmada {
  id: string; inicio: string; fin: string; total: number;
  servicios: { nombre: string; precio: number }[];
  estilista: Estilista;
}

export function ExitoReserva({ cita, pagando, onPagar, onOtra }: { cita: CitaConfirmada; pagando: boolean; onPagar: () => void; onOtra: () => void }) {
  const quieto = useReducedMotion();
  const trazo = quieto ? { initial: false as const } : { initial: { pathLength: 0 }, animate: { pathLength: 1 } };
  return (
    <motion.div
      initial={quieto ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
      className="vidrio mx-auto flex w-full max-w-md flex-col items-center rounded-3xl p-6 text-center sm:p-8"
    >
      <svg viewBox="0 0 56 56" className="size-16" aria-hidden>
        <circle cx="28" cy="28" r="25" fill="none" stroke="#c41834" strokeOpacity="0.15" strokeWidth="3" />
        <g transform="rotate(-90 28 28)">
          <motion.circle
            cx="28" cy="28" r="25" fill="none" stroke="#c41834" strokeWidth="3" strokeLinecap="round"
            {...trazo}
            transition={{ duration: 0.6, ease: [0.65, 0, 0.35, 1] }}
          />
        </g>
        <motion.path
          d="M18 29 l7 7 l13 -15" fill="none" stroke="#c41834" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"
          {...trazo}
          transition={{ duration: 0.35, delay: 0.45, ease: [0.23, 1, 0.32, 1] }}
        />
      </svg>
      <h2 className="display mt-4 font-serif text-3xl">Tu cita quedó confirmada</h2>
      <p className="mt-2 text-sm text-suave">
        {cita.servicios.map((s) => s.nombre).join(' + ')} con {cita.estilista.nombre}
      </p>
      <p className="mt-1 text-sm font-medium first-letter:uppercase">
        {fechaDeDia(diaDeLima(cita.inicio), { weekday: 'long', day: 'numeric', month: 'long' })}, {horaCorta(cita.inicio)}
      </p>
      <div className="mt-6 flex w-full flex-col gap-2">
        <button
          type="button"
          onClick={onPagar}
          disabled={pagando}
          className="presiona boton-brillo flex h-12 items-center justify-center gap-2 rounded-full bg-boton px-6 text-sm font-semibold text-sobre-boton hover:bg-boton-hover disabled:opacity-60"
        >
          <CreditCard className="size-4" aria-hidden />{pagando ? 'Abriendo el pago…' : `Pagar adelanto ${soles(cita.total)}`}
        </button>
        <Link href="/mis-citas" className="presiona flex h-11 items-center justify-center gap-2 rounded-full border border-borde-fuerte bg-white/70 text-sm font-semibold hover:bg-white">
          <CalendarCheck2 className="size-4" aria-hidden />Ver mis citas
        </Link>
        <button type="button" onClick={onOtra} className="presiona h-10 rounded-full text-sm font-medium text-suave hover:text-texto">Reservar otra cita</button>
      </div>
    </motion.div>
  );
}
