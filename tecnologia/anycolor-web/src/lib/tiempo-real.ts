'use client';
// =============================================================
// Canal de tiempo real (Server-Sent Events) de GET /tiempo-real.
// - EventSource reconecta solo ante cortes breves; si el servidor cierra del todo,
//   se vuelve a conectar con espera creciente (1 s, 2 s, 4 s... hasta 30 s).
// - Al reconectar se avisa con onReconexion para volver a pedir los datos perdidos.
// - Los filtros se aplican en el servidor para no recibir eventos de más.
// =============================================================
import { useEffect, useRef, useState } from 'react';
import { URL_API } from './api-reservas';

export type EventoTurno = {
  tipo: 'turno'; estilistaId: string; fecha: string; inicio: string; estado: 'en_proceso' | 'ocupado' | 'libre';
};
export type EventoAgenda = { tipo: 'agenda'; sedeId: string; fecha: string };
export type EventoTiempoReal = EventoTurno | EventoAgenda;

export interface FiltroTiempoReal {
  /** Eventos de turnos de una estilista. */
  estilistaId?: string;
  /** Eventos de agenda de una sede. */
  sedeId?: string;
  fecha?: string;
  /** Solo un tipo de evento: el otro se filtra en el servidor con un id que no existe. */
  solo?: EventoTiempoReal['tipo'];
}

export type EstadoConexion = 'conectando' | 'en_vivo' | 'reconectando';

// UUID v4 válido que no pertenece a nadie: el servidor descarta ese tipo de evento.
const NINGUNO = '00000000-0000-4000-8000-000000000000';

function urlDe(f: FiltroTiempoReal) {
  const p = new URLSearchParams();
  const estilistaId = f.estilistaId ?? (f.solo === 'agenda' ? NINGUNO : undefined);
  const sedeId = f.sedeId ?? (f.solo === 'turno' ? NINGUNO : undefined);
  if (estilistaId) p.set('estilistaId', estilistaId);
  if (sedeId) p.set('sedeId', sedeId);
  if (f.fecha) p.set('fecha', f.fecha);
  const q = p.toString();
  return `${URL_API}/tiempo-real${q ? `?${q}` : ''}`;
}

interface Opciones {
  onEvento: (e: EventoTiempoReal) => void;
  onReconexion?: () => void;
  onEstado?: (e: EstadoConexion) => void;
}

/** Abre el canal y devuelve la función para cerrarlo. */
export function conectarTiempoReal(filtro: FiltroTiempoReal, { onEvento, onReconexion, onEstado }: Opciones) {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return () => undefined;
  const url = urlDe(filtro);
  let fuente: EventSource | null = null;
  let espera = 1000;
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  let cerrado = false;
  let yaConecto = false;

  const abrir = () => {
    if (cerrado) return;
    onEstado?.(yaConecto ? 'reconectando' : 'conectando');
    fuente = new EventSource(url);
    fuente.onopen = () => {
      espera = 1000;
      onEstado?.('en_vivo');
      if (yaConecto) onReconexion?.();               // pudo perderse algún evento mientras no había conexión
      yaConecto = true;
    };
    fuente.onmessage = (m) => {
      try {
        onEvento(JSON.parse(m.data) as EventoTiempoReal);
      } catch {
        /* mensaje que no es JSON: se ignora */
      }
    };
    fuente.onerror = () => {
      if (cerrado) return;
      onEstado?.('reconectando');
      if (fuente?.readyState === EventSource.CLOSED) {
        fuente = null;
        const salto = espera + Math.random() * 400;
        espera = Math.min(espera * 2, 30_000);
        temporizador = setTimeout(abrir, salto);
      }
    };
  };

  // Al volver a la pestaña, si la conexión se cayó, se reabre al instante
  const alVolver = () => {
    if (document.visibilityState !== 'visible' || cerrado) return;
    if (!fuente || fuente.readyState === EventSource.CLOSED) {
      clearTimeout(temporizador);
      fuente?.close();
      espera = 1000;
      abrir();
    }
  };
  document.addEventListener('visibilitychange', alVolver);
  abrir();

  return () => {
    cerrado = true;
    clearTimeout(temporizador);
    document.removeEventListener('visibilitychange', alVolver);
    fuente?.close();
  };
}

/**
 * Hook: se suscribe mientras `activo` sea verdadero y el filtro no cambie.
 * Los manejadores se leen de una ref, así un render nuevo no reabre la conexión.
 */
export function useTiempoReal(
  filtro: FiltroTiempoReal,
  manejadores: Omit<Opciones, 'onEstado'>,
  activo = true,
) {
  const ref = useRef(manejadores);
  const [estado, setEstado] = useState<EstadoConexion>('conectando');
  useEffect(() => { ref.current = manejadores; });

  const { estilistaId, sedeId, fecha, solo } = filtro;
  useEffect(() => {
    if (!activo) return;
    return conectarTiempoReal(
      { estilistaId, sedeId, fecha, solo },
      {
        onEvento: (e) => ref.current.onEvento(e),
        onReconexion: () => ref.current.onReconexion?.(),
        onEstado: setEstado,
      },
    );
  }, [activo, estilistaId, sedeId, fecha, solo]);

  return estado;
}
