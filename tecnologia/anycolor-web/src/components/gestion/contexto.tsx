'use client';
import { createContext, useContext } from 'react';
import type { Sede } from '@/lib/api';
import type { Sesion } from '@/lib/sesion';

interface Valor {
  sesion: Sesion;
  sedes: Sede[];
  /** Sede para filtrar: la del usuario, o la que elija el superadministrador ('' = todas). */
  sedeId: string;
  setSedeId: (id: string) => void;
  esSuper: boolean;
}

export const GestionContexto = createContext<Valor | null>(null);

export function useGestion() {
  const valor = useContext(GestionContexto);
  if (!valor) throw new Error('useGestion debe usarse dentro del sistema de gestión');
  return valor;
}
