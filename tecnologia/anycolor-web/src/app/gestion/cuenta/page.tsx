'use client';
// Mi cuenta: datos de la sesión y cambio de contraseña. Es obligatoria tras ingresar con una clave temporal.
import { KeyRound, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CambiarClave } from '@/components/gestion/cambiar-clave';
import { useGestion } from '@/components/gestion/contexto';
import { EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { NOMBRE_ROL } from '@/components/gestion/modulos';
import { Card, CardHeader } from '@/components/ui/card';
import { cambioClavePendiente } from '@/lib/api-gestion';

export default function Cuenta() {
  const { sesion, sedes } = useGestion();
  const router = useRouter();
  const [obligatorio, setObligatorio] = useState(false);
  useEffect(() => setObligatorio(cambioClavePendiente()), []);

  const sede = sedes.find((s) => s.id === sesion.usuario.sedeId)?.nombre ?? (sesion.usuario.rol === 'SUPER_ADMIN' ? 'Todas las sedes' : '—');
  return (
    <>
      <EncabezadoPagina titulo="Mi cuenta" descripcion="Tus datos de acceso y tu contraseña." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader titulo="Mis datos" />
          <div className="flex items-center gap-4 p-5">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-marino-50 text-marino-700"><UserRound className="size-7" aria-hidden /></span>
            <dl className="min-w-0 space-y-1 text-sm">
              <div><dt className="sr-only">Nombre</dt><dd className="truncate text-lg font-semibold">{sesion.usuario.nombre}</dd></div>
              <div className="flex gap-2"><dt className="text-suave">Rol</dt><dd>{NOMBRE_ROL[sesion.usuario.rol]}</dd></div>
              <div className="flex gap-2"><dt className="text-suave">Sede</dt><dd>{sede}</dd></div>
            </dl>
          </div>
        </Card>
        <Card>
          <CardHeader titulo="Cambiar contraseña" accion={<KeyRound className="size-4 text-suave" aria-hidden />} />
          <div className="p-5">
            <CambiarClave obligatorio={obligatorio} onListo={() => { setObligatorio(false); if (obligatorio) router.replace('/gestion'); }} />
          </div>
        </Card>
      </div>
    </>
  );
}
