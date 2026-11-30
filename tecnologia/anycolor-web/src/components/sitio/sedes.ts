'use client';
import { useEffect, useState } from 'react';
import { api, type Sede } from '@/lib/api';

export interface SedeVista {
  id: string;
  nombre: string;
  direccion: string;
  distrito: string;
  mapsUrl: string;
  telefono: string | null;
  principal: boolean;
}

/** Datos de respaldo para mostrar las sedes si la API aún no responde. */
const RESPALDO: Sede[] = [
  { id: 'surco', nombre: 'AnyColor Surco', direccion: 'Av. Primavera 1771', distrito: 'Santiago de Surco', telefono: '991 441 340', mapsUrl: null },
  { id: 'san-borja', nombre: 'AnyColor San Borja', direccion: 'San Borja, Lima', distrito: 'San Borja', telefono: null, mapsUrl: null },
  { id: 'miraflores', nombre: 'AnyColor Miraflores', direccion: 'Miraflores, Lima', distrito: 'Miraflores', telefono: null, mapsUrl: null },
];

function normalizar(s: Sede): SedeVista {
  const distrito = s.distrito || s.nombre.replace(/^AnyColor\s+/i, '');
  const consulta = encodeURIComponent(`AnyColor Salón ${s.direccion}, ${distrito}, Lima`);
  return {
    id: s.id,
    nombre: s.nombre,
    direccion: s.direccion,
    distrito,
    mapsUrl: s.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${consulta}`,
    telefono: s.telefono || null,
    principal: /surco/i.test(distrito),
  };
}

/** Sedes desde la API; mientras llegan devuelve null y, si falla, usa los datos de respaldo. */
export function useSedes() {
  const [sedes, setSedes] = useState<SedeVista[] | null>(null);
  useEffect(() => {
    api.sedes()
      .then((lista) => setSedes((lista.length ? lista : RESPALDO).map(normalizar)))
      .catch(() => setSedes(RESPALDO.map(normalizar)));
  }, []);
  return sedes;
}

/** Número para el enlace tel: (agrega el código de Perú a los celulares de 9 dígitos). */
export const enlaceTelefono = (tel: string) => {
  const digitos = tel.replace(/\D/g, '');
  return `tel:${digitos.length === 9 ? '+51' : '+'}${digitos}`;
};

/** ¿Está abierto ahora mismo en Lima? */
export function abiertoAhora(ahora = new Date()) {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  }).formatToParts(ahora);
  const dato = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  const minutos = Number(dato('hour')) * 60 + Number(dato('minute'));
  const cierre = dato('weekday') === 'Sun' ? 17 * 60 : 20 * 60;
  return minutos >= 10 * 60 && minutos < cierre;
}
