'use client';
// Contenido del sitio público (solo superadministrador): textos, reels y fotos, testimonios.
import { useState } from 'react';
import { EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { EditorMedios, EditorTestimonios, EditorTextos } from '@/components/gestion/editores-contenido';
import { cn } from '@/lib/cn';

const PESTANAS = [
  { clave: 'medios', texto: 'Reels y fotos' },
  { clave: 'textos', texto: 'Textos del inicio' },
  { clave: 'testimonios', texto: 'Testimonios' },
] as const;

export default function Contenido() {
  const [pestana, setPestana] = useState<(typeof PESTANAS)[number]['clave']>('medios');
  return (
    <>
      <EncabezadoPagina titulo="Contenido del sitio" descripcion="Lo que ven las clientas en la página principal." />
      <div role="tablist" aria-label="Secciones de contenido" className="mb-5 flex gap-1 overflow-x-auto rounded-full border border-borde bg-superficie p-1 sin-barra sm:inline-flex">
        {PESTANAS.map((p) => (
          <button
            key={p.clave}
            role="tab"
            aria-selected={pestana === p.clave}
            onClick={() => setPestana(p.clave)}
            className={cn('presiona h-9 shrink-0 rounded-full px-4 text-sm font-medium', pestana === p.clave ? 'bg-carmesi-600 text-white' : 'text-suave hover:text-texto')}
          >
            {p.texto}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {pestana === 'medios' && <EditorMedios />}
        {pestana === 'textos' && <EditorTextos />}
        {pestana === 'testimonios' && <EditorTestimonios />}
      </div>
    </>
  );
}
