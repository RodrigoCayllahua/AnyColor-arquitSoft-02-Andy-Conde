// Estado de los turnos fuera de React: cada píldora se suscribe solo a su turno,
// así un evento en vivo vuelve a pintar únicamente el turno que cambió.
import { useSyncExternalStore } from 'react';
import type { Turno } from '@/lib/api';

export type EstadoTurno = Turno['estado'];
export interface CambioTurno { inicio: string; antes: EstadoTurno | undefined; despues: EstadoTurno }

const HORA_MS = 3_600_000;
// Si dos fuentes no coinciden, gana el estado más restrictivo
const PESO: Record<EstadoTurno, number> = { libre: 0, en_proceso: 1, ocupado: 2, pasado: 3 };

export class AlmacenTurnos {
  private estados = new Map<string, EstadoTurno>();
  private fines = new Map<string, string>();
  private visibles: string[] = [];
  private oyentesTurno = new Map<string, Set<() => void>>();
  private oyentesLista = new Set<() => void>();
  private cargado = false;

  /** Reemplaza todos los turnos (día nuevo) o los compara con los actuales (recarga en vivo). */
  cargar(turnos: Turno[]): CambioTurno[] {
    const cambios: CambioTurno[] = [];
    const nuevos = new Set(turnos.map((t) => t.inicio));
    for (const inicio of [...this.estados.keys()]) {
      if (!nuevos.has(inicio)) { this.estados.delete(inicio); this.fines.delete(inicio); this.avisarTurno(inicio); }
    }
    for (const t of turnos) {
      const antes = this.estados.get(t.inicio);
      this.fines.set(t.inicio, t.fin);
      if (antes !== t.estado) {
        this.estados.set(t.inicio, t.estado);
        if (antes !== undefined) cambios.push({ inicio: t.inicio, antes, despues: t.estado });
        this.avisarTurno(t.inicio);
      }
    }
    const eraCargado = this.cargado;
    this.cargado = true;
    this.recalcularLista(turnos.map((t) => t.inicio), !eraCargado);
    return cambios;
  }

  /** Vacía el almacén mientras llega el día nuevo. */
  vaciar() {
    const previos = [...this.estados.keys()];
    this.estados.clear();
    this.fines.clear();
    this.cargado = false;
    previos.forEach((i) => this.avisarTurno(i));
    this.recalcularLista([], true);
  }

  /**
   * Aplica un evento de un turno en punto al instante (antes de recargar):
   * todo turno cuyo rango toca esa hora queda al menos "en proceso" u "ocupado".
   * La liberación se confirma con la recarga, porque un turno largo puede seguir tomado por otra hora.
   */
  aplicarEvento(inicioEvento: string, estado: 'en_proceso' | 'ocupado' | 'libre', duracionMin: number): CambioTurno[] {
    const cambios: CambioTurno[] = [];
    const ini = Date.parse(inicioEvento);
    const finEvento = ini + HORA_MS;
    for (const [inicio, actual] of this.estados) {
      if (actual === 'pasado') continue;
      const a = Date.parse(inicio);
      const b = Date.parse(this.fines.get(inicio) ?? inicio);
      if (!(a < finEvento && ini < b)) continue;
      let nuevo: EstadoTurno = actual;
      if (estado === 'libre') {
        if (duracionMin <= 60 && inicio === new Date(ini).toISOString()) nuevo = 'libre';
      } else if (PESO[estado] > PESO[actual]) nuevo = estado;
      if (nuevo !== actual) {
        this.estados.set(inicio, nuevo);
        cambios.push({ inicio, antes: actual, despues: nuevo });
        this.avisarTurno(inicio);
      }
    }
    return cambios;
  }

  estado = (inicio: string) => this.estados.get(inicio);
  fin = (inicio: string) => this.fines.get(inicio) ?? inicio;
  lista = () => this.visibles;
  listo = () => this.cargado;
  hayLibres = () => [...this.estados.values()].some((e) => e === 'libre');

  suscribirTurno(inicio: string, fn: () => void) {
    let s = this.oyentesTurno.get(inicio);
    if (!s) this.oyentesTurno.set(inicio, (s = new Set()));
    s.add(fn);
    return () => { s.delete(fn); };
  }
  suscribirLista = (fn: () => void) => {
    this.oyentesLista.add(fn);
    return () => { this.oyentesLista.delete(fn); };
  };

  private avisarTurno(inicio: string) {
    this.oyentesTurno.get(inicio)?.forEach((f) => f());
  }

  private recalcularLista(orden: string[], forzar: boolean) {
    const visibles = orden.filter((i) => this.estados.get(i) !== 'pasado');
    const igual = visibles.length === this.visibles.length && visibles.every((v, i) => v === this.visibles[i]);
    if (!igual || forzar) {
      this.visibles = visibles;
      this.oyentesLista.forEach((f) => f());
    }
  }
}

export function useEstadoTurno(almacen: AlmacenTurnos, inicio: string) {
  return useSyncExternalStore(
    (fn) => almacen.suscribirTurno(inicio, fn),
    () => almacen.estado(inicio),
    () => undefined,
  );
}

export function useListaTurnos(almacen: AlmacenTurnos) {
  const lista = useSyncExternalStore(almacen.suscribirLista, almacen.lista, almacen.lista);
  const listo = useSyncExternalStore(almacen.suscribirLista, almacen.listo, () => false);
  return { lista, listo };
}
