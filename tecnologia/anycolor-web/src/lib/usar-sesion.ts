'use client';
import { useEffect, useState } from 'react';
import { obtenerSesion, type Sesion } from './sesion';

/** Sesión actual del navegador. `listo` es falso hasta que se lee sessionStorage (evita parpadeos). */
export function useSesion() {
  const [estado, setEstado] = useState<{ sesion: Sesion | null; listo: boolean }>({ sesion: null, listo: false });

  useEffect(() => {
    const actualizar = () => setEstado({ sesion: obtenerSesion(), listo: true });
    actualizar();
    window.addEventListener('sesion', actualizar);
    return () => window.removeEventListener('sesion', actualizar);
  }, []);

  return estado;
}
