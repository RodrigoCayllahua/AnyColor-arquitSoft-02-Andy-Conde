'use client';
// Resultado del pago: verifica el estado con el backend al volver de la pasarela.
import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { estiloBoton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api, soles, type InfoPago } from '@/lib/api';

function Resultado() {
  const params = useSearchParams();
  const pagoId = params.get('pagoId') ?? params.get('external_reference');
  const idProveedor = params.get('payment_id');
  const [pago, setPago] = useState<InfoPago | null>(null);
  const [error, setError] = useState(pagoId ? '' : 'Falta el identificador del pago.');

  useEffect(() => {
    if (!pagoId) return;
    api.verificarPago(pagoId, idProveedor ?? undefined)
      .then(setPago)
      .catch((e) => setError(e.message));
  }, [pagoId, idProveedor]);

  const estado = pago?.estado;
  const vista = error
    ? { Icono: XCircle, color: 'bg-error-50 text-error-700', titulo: 'No pudimos verificar el pago', texto: error }
    : estado === 'aprobado'
      ? { Icono: CheckCircle2, color: 'bg-ok-50 text-ok-700', titulo: 'Pago aprobado', texto: `Recibimos ${soles(pago!.monto)}. Tu cita quedó pagada.` }
      : estado === 'rechazado'
        ? { Icono: XCircle, color: 'bg-error-50 text-error-700', titulo: 'El pago fue rechazado', texto: 'No se hizo ningún cobro. Puedes reintentar desde Mis citas.' }
        : estado === 'pendiente'
          ? { Icono: Clock, color: 'bg-aviso-50 text-aviso-700', titulo: 'Pago pendiente de confirmación', texto: 'Apenas se confirme, lo verás reflejado en Mis citas.' }
          : null;

  return (
    <Card className="mx-auto max-w-md p-8 text-center">
      {vista ? (
        <>
          <span className={`mx-auto flex size-14 items-center justify-center rounded-full ${vista.color}`}>
            <vista.Icono className="size-7" aria-hidden />
          </span>
          <h1 className="mt-4 font-serif text-2xl font-semibold text-marino-800">{vista.titulo}</h1>
          <p className="mt-2 text-sm text-suave">{vista.texto}</p>
        </>
      ) : (
        <>
          <Loader2 className="mx-auto size-8 animate-spin text-marino-700" aria-hidden />
          <p className="mt-3 text-sm text-suave" role="status">Verificando el pago…</p>
        </>
      )}
      <Link href="/mis-citas" className={estiloBoton('marino', 'md', 'mt-6')}>Ver mis citas</Link>
    </Card>
  );
}

export default function PagoResultado() {
  return (
    <section className="px-4 py-12 sm:py-20">
      <Suspense fallback={<p className="text-center text-sm text-suave">Cargando…</p>}>
        <Resultado />
      </Suspense>
    </section>
  );
}
