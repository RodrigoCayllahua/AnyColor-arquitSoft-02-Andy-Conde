'use client';
// =============================================================
// Checkout API de Mercado Pago: la clienta paga con tarjeta AQUÍ, sin salir de la web.
// - El formulario es el "Card Payment Brick": sus campos son iframes seguros de Mercado Pago,
//   así que el número de tarjeta nunca pasa por nuestro código.
// - Mercado Pago nos entrega un token de un solo uso y nuestra API cobra con él.
// - El monto y el correo los decide la API (base de datos y sesión): la clienta no los escribe.
// =============================================================
import { Lock, Scissors } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { MarcoPago } from '@/components/pago/marco-pago';
import { estiloBoton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, soles, type DatosFormularioTarjeta, type PagoConTarjeta } from '@/lib/api';
import { obtenerSesion } from '@/lib/sesion';

const SDK = 'https://sdk.mercadopago.com/js/v2';
const CLAVE_PUBLICA = process.env.NEXT_PUBLIC_MP_PUBLIC_KEY ?? '';
const CONTENEDOR = 'formulario-tarjeta-mp';

// ---- Tipos mínimos del SDK de Mercado Pago (se carga desde su servidor, no desde npm)
interface FormularioBrick {
  token: string;
  issuer_id?: string | number;
  payment_method_id: string;
  installments: number;
  payer?: { identification?: { type: string; number: string } };
}
interface ErrorBrick { type?: 'critical' | 'non_critical'; message?: string }
interface ControladorBrick { unmount: () => void }
interface InstanciaMP {
  bricks: () => { create: (tipo: 'cardPayment', contenedor: string, opciones: unknown) => Promise<ControladorBrick> };
}
declare global {
  interface Window { MercadoPago?: new (clave: string, opciones?: { locale?: string }) => InstanciaMP }
}

/** Carga el SDK una sola vez, aunque la página se monte varias veces. */
let cargaSdk: Promise<void> | null = null;
function cargarSdk(): Promise<void> {
  if (window.MercadoPago) return Promise.resolve();
  cargaSdk ??= new Promise<void>((resolver, fallar) => {
    const script = document.createElement('script');
    script.src = SDK;
    script.async = true;
    script.onload = () => resolver();
    script.onerror = () => {
      cargaSdk = null;
      script.remove();
      fallar(new Error('No se pudo cargar el formulario de Mercado Pago. Revisa tu conexión e inténtalo de nuevo.'));
    };
    document.head.appendChild(script);
  });
  return cargaSdk;
}

/** Colores del sitio (tema claro de pago): azul marino y blanco. */
const ESTILO_BRICK = {
  theme: 'default',
  customVariables: {
    baseColor: '#1e4c9a',
    baseColorFirstVariant: '#0f1b33',
    baseColorSecondVariant: '#5b6b85',
    textPrimaryColor: '#0f1b33',
    textSecondaryColor: '#5b6b85',
    inputBackgroundColor: '#ffffff',
    formBackgroundColor: 'rgba(255, 255, 255, 0)',
    outlinePrimaryColor: '#1e4c9a',
    buttonTextColor: '#ffffff',
    borderRadiusSmall: '8px',
    borderRadiusMedium: '12px',
    borderRadiusLarge: '16px',
    formPadding: '0px',
  },
};

function FormularioTarjeta() {
  const router = useRouter();
  const params = useSearchParams();
  const pagoId = params.get('pagoId') ?? '';
  const [datos, setDatos] = useState<DatosFormularioTarjeta | null>(null);
  const [error, setError] = useState(pagoId ? '' : 'Falta el identificador del pago.');
  const [listo, setListo] = useState(false);

  // 1) Monto y correo desde la API (solo la dueña del pago los recibe)
  useEffect(() => {
    if (!pagoId) return;
    if (!obtenerSesion()) { router.push('/ingresar'); return; }
    api.datosTarjeta(pagoId).then(setDatos).catch((e: Error) => setError(e.message));
  }, [pagoId, router]);

  // 2) Se dibuja el Card Payment Brick cuando ya se conoce el monto
  useEffect(() => {
    if (!datos) return;
    if (!CLAVE_PUBLICA) {
      setError('El pago con tarjeta aún no está configurado (falta NEXT_PUBLIC_MP_PUBLIC_KEY).');
      return;
    }
    let vivo = true;
    let controlador: ControladorBrick | null = null;

    const enviar = (f: FormularioBrick) => {
      const cuerpo: PagoConTarjeta = {
        token: f.token,
        payment_method_id: f.payment_method_id,
        ...(f.issuer_id ? { issuer_id: String(f.issuer_id) } : {}),
        installments: Number(f.installments) || 1,
        ...(f.payer?.identification ? { identification: f.payer.identification } : {}),
      };
      return api.pagarConTarjeta(datos.pagoId, cuerpo)
        .then((r) => {
          // Rechazado: se queda en el formulario con el motivo para corregir y reintentar
          if (r.estado === 'rechazado') {
            throw new Error(r.motivo ?? 'Mercado Pago rechazó el pago. Revisa los datos e inténtalo de nuevo.');
          }
          router.push(`/pago/resultado?pagoId=${encodeURIComponent(datos.pagoId)}`);
        })
        .catch((e: Error) => {
          setError(e.message);
          throw e; // el Brick muestra que no se pudo procesar
        });
    };

    cargarSdk()
      .then(async () => {
        if (!vivo || !window.MercadoPago) return;
        const mp = new window.MercadoPago(CLAVE_PUBLICA, { locale: 'es-PE' });
        const c = await mp.bricks().create('cardPayment', CONTENEDOR, {
          initialization: { amount: datos.monto, payer: { email: datos.correo } },
          customization: {
            visual: { hideFormTitle: true, style: ESTILO_BRICK },
            paymentMethods: { maxInstallments: 1 },
          },
          callbacks: {
            onReady: () => { if (vivo) setListo(true); },
            onSubmit: (f: FormularioBrick) => { setError(''); return enviar(f); },
            onError: (e: ErrorBrick) => {
              // Los errores "no críticos" (campo incompleto) ya los muestra el propio formulario
              if (vivo && e?.type === 'critical') setError('El formulario de pago tuvo un problema. Recarga la página.');
            },
          },
        });
        if (vivo) controlador = c; else c.unmount();
      })
      .catch((e: Error) => { if (vivo) setError(e.message); });

    return () => {
      vivo = false;
      controlador?.unmount();
    };
  }, [datos, router]);

  return (
    <Card className="mx-auto w-full max-w-md overflow-hidden p-4 sm:p-6">
      <h1 className="font-serif text-2xl">Pagar con tarjeta</h1>
      {datos ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-borde-fuerte bg-campo px-4 py-3">
          <p className="flex min-w-0 items-center gap-2 text-sm text-texto">
            <Scissors className="size-4 shrink-0 text-marino-700" aria-hidden />
            <span className="truncate">{datos.servicio}</span>
          </p>
          <p className="shrink-0 font-semibold">{soles(datos.monto)}</p>
        </div>
      ) : !error && <Skeleton className="mt-3 h-12" />}

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-error-50 px-4 py-3 text-sm text-error-700">{error}</p>
      )}

      {datos && !listo && !error && (
        <div className="mt-4 space-y-3" aria-hidden><Skeleton className="h-11" /><Skeleton className="h-11" /><Skeleton className="h-11" /></div>
      )}
      {/* Aquí Mercado Pago dibuja sus campos seguros */}
      <div id={CONTENEDOR} className="mt-4 w-full min-w-0" />

      <p className="mt-4 flex items-start gap-2 text-xs text-suave">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Los datos de tu tarjeta van directo a Mercado Pago. AnyColor no los ve ni los guarda.
      </p>
      <Link href="/mis-citas" className={`${estiloBoton('secundario', 'md')} mt-4 w-full`}>Volver a mis citas</Link>
    </Card>
  );
}

export default function PagoTarjeta() {
  return (
    <MarcoPago>
      <Suspense fallback={<p className="text-center text-sm text-suave">Cargando…</p>}>
        <FormularioTarjeta />
      </Suspense>
    </MarcoPago>
  );
}
