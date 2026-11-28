'use client';
// Pasarela de pago de prueba (sandbox): permite aprobar o rechazar un pago sin cobrar dinero real.
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { obtenerSesion } from '@/lib/sesion';

function Pasarela() {
  const router = useRouter();
  const pagoId = useSearchParams().get('pagoId');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    if (!obtenerSesion()) router.push('/ingresar');
  }, [router]);

  async function resolver(resultado: 'aprobado' | 'rechazado') {
    if (!pagoId) return;
    setError('');
    setCargando(true);
    try {
      await api.simularPago(pagoId, resultado);
      router.push(`/pago/resultado?pagoId=${encodeURIComponent(pagoId)}`);
    } catch (e) {
      setError((e as Error).message);
      setCargando(false);
    }
  }

  return (
    <section className="mx-auto max-w-md rounded-xl bg-suave p-6">
      <h1 className="text-2xl font-bold text-marca">Pasarela de pago de prueba (sandbox)</h1>
      <p className="mt-2 rounded bg-yellow-50 p-3 text-sm text-yellow-800">No se cobra dinero real.</p>
      {!pagoId && <p className="mt-3 rounded bg-red-50 p-3 text-red-700">Falta el identificador del pago.</p>}
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-red-700">{error}</p>}
      <div className="mt-4 flex gap-3">
        <button
          className="flex-1 rounded-lg bg-green-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
          disabled={!pagoId || cargando}
          onClick={() => resolver('aprobado')}
        >
          Aprobar pago
        </button>
        <button
          className="flex-1 rounded-lg bg-red-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
          disabled={!pagoId || cargando}
          onClick={() => resolver('rechazado')}
        >
          Rechazar pago
        </button>
      </div>
    </section>
  );
}

export default function PagoSimulado() {
  return (
    <Suspense fallback={<p className="text-gray-600">Cargando…</p>}>
      <Pasarela />
    </Suspense>
  );
}
