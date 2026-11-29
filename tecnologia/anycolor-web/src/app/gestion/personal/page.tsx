'use client';
// Personal del salón: rol, sede y comisión de cada persona.
import { Mail, MapPin, Phone, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { NOMBRE_ROL } from '@/components/gestion/modulos';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { api, type Personal as Persona } from '@/lib/api';

export default function Personal() {
  const [personal, setPersonal] = useState<Persona[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.personal().then(setPersonal).catch((e) => { setError(e.message); setPersonal([]); });
  }, []);

  return (
    <>
      <EncabezadoPagina titulo="Personal" descripcion={personal ? `${personal.length} personas en el equipo` : undefined} />
      {error && <AvisoError texto={error} />}

      {personal === null ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : personal.length === 0 ? (
        <Card><EmptyState icono={Users} titulo="No hay personal para mostrar" /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {personal.map((p) => (
            <Card key={p.id} className="p-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-marino-50 font-semibold text-marino-700">{p.nombre.charAt(0)}</span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{p.nombre}</p>
                  <p className="text-sm text-suave">{NOMBRE_ROL[p.rol] ?? p.rol}</p>
                </div>
              </div>
              <dl className="mt-3 space-y-1.5 text-sm text-suave">
                <div className="flex items-center gap-2"><MapPin className="size-4 shrink-0" aria-hidden /><dt className="sr-only">Sede</dt><dd>{p.sede ?? 'Todas las sedes'}</dd></div>
                <div className="flex items-center gap-2"><Mail className="size-4 shrink-0" aria-hidden /><dt className="sr-only">Correo</dt><dd className="truncate">{p.email}</dd></div>
                {p.telefono && <div className="flex items-center gap-2"><Phone className="size-4 shrink-0" aria-hidden /><dt className="sr-only">Teléfono</dt><dd>{p.telefono}</dd></div>}
              </dl>
              {p.porcentajeComision > 0 && <div className="mt-3"><Badge tipo="neutro">Comisión {p.porcentajeComision}%</Badge></div>}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
