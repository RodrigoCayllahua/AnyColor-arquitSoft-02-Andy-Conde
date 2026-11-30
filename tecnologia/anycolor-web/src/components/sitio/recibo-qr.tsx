'use client';
// Recibo del pago adelantado: código y QR (generado en el navegador) para mostrar en caja.
import { Check } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { fechaHora, fechaLarga, hora, soles } from '@/lib/api';

export interface DatosRecibo {
  codigo: string; monto: number; fecha?: string;
  servicio: string; estilista: string; sede: string; inicio: string;
}

/** El QR siempre va oscuro sobre blanco para que cualquier cámara lo lea. */
export function CodigoQR({ valor, tamano = 200 }: { valor: string; tamano?: number }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let vivo = true;
    QRCode.toDataURL(valor, { width: tamano * 2, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0a1a3a', light: '#ffffff' } })
      .then((u) => { if (vivo) setUrl(u); })
      .catch(() => { if (vivo) setUrl(''); });
    return () => { vivo = false; };
  }, [valor, tamano]);
  return (
    <div className="rounded-2xl bg-white p-3 shadow-[0_4px_24px_rgb(15_27_51/0.14)] ring-1 ring-borde" style={{ width: tamano + 24, height: tamano + 24 }}>
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt={`Código QR del pago ${valor}`} width={tamano} height={tamano} className="size-full" />
        : <Skeleton className="size-full bg-slate-200" />}
    </div>
  );
}

export function ReciboQR({ datos }: { datos: DatosRecibo }) {
  return (
    <div className="flex flex-col items-center text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-ok-50 text-ok-700"><Check className="size-5" aria-hidden /></span>
      <p className="mt-2 text-sm font-medium text-ok-700">Pago adelantado recibido</p>
      <p className="display mt-1 font-serif text-4xl tabular-nums">{soles(datos.monto)}</p>
      <div className="mt-5"><CodigoQR valor={datos.codigo} /></div>
      <p className="mt-4 text-xs uppercase tracking-[0.2em] text-suave">Código</p>
      <p className="font-mono text-xl font-semibold tracking-widest">{datos.codigo}</p>
      <p className="mt-2 max-w-xs text-xs text-suave">Muestra este código en caja el día de tu cita, o díctaselo a la cajera.</p>
      <dl className="mt-5 w-full space-y-1.5 border-t border-borde pt-4 text-left text-sm">
        <div className="flex justify-between gap-4"><dt className="text-suave">Servicio</dt><dd className="text-right font-medium">{datos.servicio}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-suave">Estilista</dt><dd className="text-right">{datos.estilista}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-suave">Sede</dt><dd className="text-right">{datos.sede}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-suave">Cita</dt><dd className="text-right first-letter:uppercase">{fechaLarga(datos.inicio)} · {hora(datos.inicio)}</dd></div>
        {datos.fecha && <div className="flex justify-between gap-4"><dt className="text-suave">Pagado</dt><dd className="text-right">{fechaHora(datos.fecha)}</dd></div>}
      </dl>
    </div>
  );
}
