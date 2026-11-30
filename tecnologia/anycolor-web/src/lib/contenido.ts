'use client';
// Contenido público del sitio: viene de la API y, si aún no lo tiene, se usan los archivos de public/resultados.
import { useEffect, useState } from 'react';
import { api, type CategoriaMedio, type ContenidoPublico, type Medio, type TextosSitio } from './api';

export const TEXTOS_BASE: TextosSitio = {
  heroTitulo: 'Color, corte y uñas, con tu turno asegurado.',
  heroSubtitulo: 'Elige el servicio, la estilista y un horario libre. Mientras confirmas, nadie más puede tomar tu turno.',
  mensajePresentacion: 'Tres sedes en Lima, un mismo estándar: llega con tu turno asegurado y sal con el resultado que imaginaste.',
};

export const ETIQUETA_CATEGORIA: Record<CategoriaMedio, string> = {
  unas: 'Uñas', mechas: 'Mechas', peinados: 'Peinados', color: 'Color', otros: 'Otros',
};

const foto = (id: string, categoria: CategoriaMedio, titulo: string, archivo: string): Medio =>
  ({ id, tipo: 'imagen', categoria, titulo, url: `/resultados/${archivo}`, portadaUrl: `/resultados/${archivo}` });
const video = (id: string, categoria: CategoriaMedio, titulo: string, archivo: string, portada: string): Medio =>
  ({ id, tipo: 'video', categoria, titulo, url: `/resultados/${archivo}`, portadaUrl: `/resultados/${portada}` });

export const MEDIOS_BASE: Medio[] = [
  video('b-mechas-2', 'mechas', 'Mechas', 'mechas-2.mp4', 'mechas-2-portada.jpg'),
  foto('b-unas-1', 'unas', 'Uñas', 'unas-1.jpg'),
  video('b-peinados-1', 'peinados', 'Peinado', 'peinados-1.mp4', 'peinados-1-portada.jpg'),
  foto('b-mechas-1', 'mechas', 'Mechas', 'mechas-1.jpg'),
  video('b-mechas-3', 'mechas', 'Mechas', 'mechas-3.mp4', 'mechas-3-portada.jpg'),
  foto('b-unas-2', 'unas', 'Uñas', 'unas-2.jpg'),
  video('b-mechas-4', 'mechas', 'Mechas', 'mechas-4.mp4', 'mechas-4-portada.jpg'),
  foto('b-unas-3', 'unas', 'Uñas', 'unas-3.jpg'),
  foto('b-unas-4', 'unas', 'Uñas', 'unas-4.jpg'),
  foto('b-unas-5', 'unas', 'Uñas', 'unas-5.jpg'),
];

/** Foto de fondo para una tarjeta de servicio según su categoría. */
export function fotoDeCategoria(categoria: string): string | null {
  const t = categoria.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/una|manicur|pedicur|nail/.test(t)) return '/resultados/unas-2.jpg';
  if (/mecha|balayage|color|tinte|rubio|platin/.test(t)) return '/resultados/mechas-1.jpg';
  if (/peinad|ondas|recogido|novia|corte/.test(t)) return '/resultados/peinados-1-portada.jpg';
  return null;
}

export interface EstadoContenido { textos: TextosSitio; medios: Medio[]; testimonios: ContenidoPublico['testimonios']; cargando: boolean }

/** Contenido con respaldo: ante 404 o error de red se muestran los textos y archivos locales. */
export function useContenido(): EstadoContenido {
  const [estado, setEstado] = useState<EstadoContenido>({ textos: TEXTOS_BASE, medios: MEDIOS_BASE, testimonios: [], cargando: true });
  useEffect(() => {
    let vivo = true;
    api.contenido()
      .then((c) => {
        if (!vivo) return;
        setEstado({
          textos: { ...TEXTOS_BASE, ...Object.fromEntries(Object.entries(c.textos ?? {}).filter(([, v]) => !!v)) },
          medios: c.medios?.length ? c.medios : MEDIOS_BASE,
          testimonios: c.testimonios ?? [],
          cargando: false,
        });
      })
      .catch(() => { if (vivo) setEstado((e) => ({ ...e, cargando: false })); });
    return () => { vivo = false; };
  }, []);
  return estado;
}
