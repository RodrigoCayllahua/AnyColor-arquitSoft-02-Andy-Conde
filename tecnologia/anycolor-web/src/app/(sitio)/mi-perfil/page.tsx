'use client';
// Perfil de la clienta: su QR para identificarse en caja, sus puntos y el cambio de clave.
import { Coins, KeyRound, QrCode } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CambiarClave } from '@/components/gestion/cambiar-clave';
import { CodigoQR } from '@/components/sitio/recibo-qr';
import { Card, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { soles } from '@/lib/api';
import { cambioClavePendiente, gestion } from '@/lib/api-gestion';
import { useSesion } from '@/lib/usar-sesion';

type MiQr = Awaited<ReturnType<typeof gestion.miQr>>;

export default function MiPerfil() {
  const { sesion, listo } = useSesion();
  const router = useRouter();
  const [datos, setDatos] = useState<MiQr | null>(null);
  const [error, setError] = useState('');
  const [obligatorio, setObligatorio] = useState(false);

  useEffect(() => setObligatorio(cambioClavePendiente()), []);
  useEffect(() => {
    if (!listo) return;
    if (!sesion || sesion.usuario.rol !== 'CLIENTE') { router.replace('/ingresar'); return; }
    gestion.miQr().then(setDatos).catch((e) => setError(e.message));
  }, [listo, sesion, router]);

  return (
    <div className="tema-claro fondo-claro min-h-dvh pb-24 md:pb-0">
      <section className="mx-auto max-w-4xl px-4 py-8 sm:py-14">
        <h1 className="display font-serif text-4xl sm:text-6xl">Mi perfil</h1>
        {sesion && <p className="mt-2 text-suave">{sesion.usuario.nombre}</p>}
        {error && <p role="alert" className="mt-4 rounded-xl bg-error-50 p-3 text-sm text-error-700">{error}</p>}

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader titulo="Mi código QR" accion={<QrCode className="size-4 text-suave" aria-hidden />} />
            <div className="flex flex-col items-center p-6 text-center">
              {datos ? <CodigoQR valor={datos.qrToken} tamano={200} /> : <Skeleton className="size-[224px]" />}
              <p className="mt-4 max-w-xs text-sm text-suave">Muéstralo en caja para que te identifiquemos y se sumen tus puntos.</p>
            </div>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader titulo="Mis puntos" accion={<Coins className="size-4 text-suave" aria-hidden />} />
              <div className="p-5">
                {datos ? (
                  <>
                    <p className="font-serif text-5xl tabular-nums">{datos.puntos.toLocaleString('es-PE')}</p>
                    <p className="mt-1 text-sm text-suave">Equivalen a <b className="text-texto">{soles(datos.puntosEnSoles)}</b> de descuento en tu próxima visita.</p>
                  </>
                ) : <Skeleton className="h-16" />}
                <ul className="mt-4 space-y-1 text-xs text-suave">
                  <li>100 puntos equivalen a S/ 1.</li>
                  <li>Ganas 10 puntos por cada S/ 1 en servicios y 5 en productos.</li>
                  <li>Lo que pagas con tarjeta rinde al 95 %.</li>
                </ul>
              </div>
            </Card>
            <Card>
              <CardHeader titulo="Cambiar contraseña" accion={<KeyRound className="size-4 text-suave" aria-hidden />} />
              <div className="p-5"><CambiarClave obligatorio={obligatorio} onListo={() => { if (obligatorio) { setObligatorio(false); router.replace('/reservar'); } }} /></div>
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
