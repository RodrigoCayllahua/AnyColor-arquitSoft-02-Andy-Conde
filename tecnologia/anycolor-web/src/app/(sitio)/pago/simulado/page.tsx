'use client';
// Pasarela de pago de prueba (sandbox): permite aprobar o rechazar un pago sin cobrar dinero real.
import { FlaskConical } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { obtenerSesion } from '@/lib/sesion';

function Pasarela() {
  const router = useRouter();
  const pagoId = useSearchParams().get('pagoId');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState<'aprobado' | 'rechazado' | null>(null);

  useEffect(() => {
    if (!obtenerSesion()) router.push('/ingresar');
  }, [router]);

  async function resolver(resultado: 'aprobado' | 'rechazado') {
    if (!pagoId) return;
    setError('');
    setCargando(resultado);
    try {
      await api.simularPago(pagoId, resultado);
      router.push(`/pago/resultado?pagoId=${encodeURIComponent(pagoId)}`);
    } catch (e) {
      setError((e as Error).message);
      setCargando(null);
    }
  }

  return (
    <Card className="mx-auto max-w-md p-6">
      <span className="flex size-11 items-center justify-center rounded-lg bg-aviso-50 text-aviso-700">
        <FlaskConical className="size-5" aria-hidden />
      </span>
      <h1 className="mt-3 font-serif text-2xl font-semibold text-marino-800">Pasarela de prueba</h1>
      <p className="mt-1 text-sm text-suave">Es un entorno de pruebas (sandbox): no se cobra dinero real. Elige el resultado que quieres simular.</p>
      {!pagoId && <p role="alert" className="mt-4 rounded-lg bg-error-50 p-3 text-sm text-error-700">Falta el identificador del pago.</p>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button variante="marino" cargando={cargando === 'aprobado'} disabled={!pagoId || !!cargando} onClick={() => resolver('aprobado')}>
          Aprobar pago
        </Button>
        <Button variante="secundario" cargando={cargando === 'rechazado'} disabled={!pagoId || !!cargando} onClick={() => resolver('rechazado')}>
          Rechazar pago
        </Button>
      </div>
    </Card>
  );
}

export default function PagoSimulado() {
  return (
    <section className="px-4 py-12 sm:py-20">
      <Suspense fallback={<p className="text-center text-sm text-suave">Cargando…</p>}>
        <Pasarela />
      </Suspense>
    </section>
  );
}
