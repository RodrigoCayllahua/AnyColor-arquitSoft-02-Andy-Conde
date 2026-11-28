'use client';
// Resultado del pago: verifica el estado con el backend al volver de la pasarela.
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api, type EstadoPago } from '@/lib/api';

function Resultado() {
  const params = useSearchParams();
  const pagoId = params.get('pagoId') ?? params.get('external_reference');
  const idProveedor = params.get('payment_id');
  const [estado, setEstado] = useState<EstadoPago | null>(null);
  const [error, setError] = useState(pagoId ? '' : 'Falta el identificador del pago.');

  useEffect(() => {
    if (!pagoId) return;
    api.verificarPago(pagoId, idProveedor ?? undefined)
      .then((r) => setEstado(r.estado))
      .catch((e) => setError(e.message));
  }, [pagoId, idProveedor]);

  return (
    <section className="mx-auto max-w-md rounded-xl bg-suave p-6 text-center">
      <h1 className="text-2xl font-bold text-marca">Resultado del pago</h1>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-red-700">{error}</p>}
      {!error && !estado && <p className="mt-3 text-gray-600">Verificando el pago…</p>}
      {estado === 'aprobado' && (
        <p className="mt-3 rounded bg-green-50 p-3 font-semibold text-green-700">¡Pago aprobado! Tu cita está pagada.</p>
      )}
      {estado === 'rechazado' && (
        <p className="mt-3 rounded bg-red-50 p-3 font-semibold text-red-700">El pago fue rechazado</p>
      )}
      {estado === 'pendiente' && (
        <p className="mt-3 rounded bg-yellow-50 p-3 font-semibold text-yellow-800">Pago pendiente de confirmación</p>
      )}
      <Link href="/mis-citas" className="mt-4 inline-block rounded-lg bg-marca px-4 py-2 font-semibold text-white">
        Ver mis citas
      </Link>
    </section>
  );
}

export default function PagoResultado() {
  return (
    <Suspense fallback={<p className="text-gray-600">Cargando…</p>}>
      <Resultado />
    </Suspense>
  );
}
