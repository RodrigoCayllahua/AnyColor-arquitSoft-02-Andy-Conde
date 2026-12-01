'use client';
// Cobro con pasarela: crea el cobro, muestra enlace y QR para pagar desde el celular y espera la aprobación.
import { CheckCircle2, Copy, ExternalLink, Loader2, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CodigoQR } from '@/components/sitio/recibo-qr';
import { Button, estiloBoton } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { soles } from '@/lib/api';
import { gestion, type Cobro, type VentaDetalle } from '@/lib/api-gestion';

const absoluta = (url: string) => { try { return new URL(url, window.location.origin).href; } catch { return url; } };

export function CobroQr({ ventaId, onCerrar, onPagado }: { ventaId: string | null; onCerrar: () => void; onPagado: (v: VentaDetalle) => void }) {
  const toast = useToast();
  const [cobro, setCobro] = useState<Cobro | null>(null);
  const [error, setError] = useState('');
  const [intento, setIntento] = useState(0);
  const avisado = useRef(false);

  // Crea el cobro al abrir
  useEffect(() => {
    if (!ventaId) { setCobro(null); setError(''); avisado.current = false; return; }
    let vivo = true;
    setCobro(null); setError(''); avisado.current = false;
    gestion.cobroPasarela(ventaId).then((c) => { if (vivo) setCobro(c); }).catch((e) => { if (vivo) setError((e as Error).message); });
    return () => { vivo = false; };
  }, [ventaId, intento]);

  // Sondeo cada 3 segundos hasta que se apruebe o rechace
  useEffect(() => {
    if (!cobro || cobro.estado !== 'pendiente') return;
    const t = setInterval(async () => {
      try {
        const c = await gestion.estadoCobro(cobro.cobroId);
        if (c.estado === 'pendiente') return;
        setCobro(c);
        if (c.estado === 'aprobado' && !avisado.current) {
          avisado.current = true;
          onPagado(await gestion.venta(c.ventaId));
        }
      } catch { /* se reintenta en el siguiente ciclo */ }
    }, 3000);
    return () => clearInterval(t);
  }, [cobro, onPagado]);

  const enlace = cobro ? absoluta(cobro.urlPago) : '';
  const copiar = async () => {
    try { await navigator.clipboard.writeText(enlace); toast('Enlace copiado'); } catch { toast('No se pudo copiar el enlace', 'error'); }
  };

  return (
    <Dialog abierto={!!ventaId} onCerrar={onCerrar} titulo="Cobro con pasarela">
      {error ? (
        <div className="space-y-4 text-center">
          <XCircle className="mx-auto size-10 text-error-700" aria-hidden />
          <p role="alert" className="text-sm text-error-700">{error}</p>
          <Button className="w-full" variante="secundario" onClick={() => setIntento((n) => n + 1)}>Reintentar</Button>
        </div>
      ) : !cobro ? (
        <div className="flex flex-col items-center gap-3 py-8 text-sm text-suave" role="status"><Loader2 className="size-8 animate-spin text-marino-700" aria-hidden />Creando el cobro…</div>
      ) : cobro.estado === 'aprobado' ? (
        <div className="space-y-2 py-4 text-center"><CheckCircle2 className="mx-auto size-12 text-ok-700" aria-hidden /><p className="font-semibold">Pago aprobado</p><p className="text-sm text-suave">{soles(cobro.monto)} recibidos.</p></div>
      ) : cobro.estado === 'rechazado' ? (
        <div className="space-y-4 text-center">
          <XCircle className="mx-auto size-12 text-error-700" aria-hidden />
          <p className="font-semibold">El pago fue rechazado</p>
          <p className="text-sm text-suave">No se cobró nada. La venta sigue pendiente: puedes generar otro cobro.</p>
          <Button className="w-full" onClick={() => setIntento((n) => n + 1)}>Generar nuevo cobro</Button>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center">
          <p className="text-xs uppercase tracking-[0.18em] text-suave">Total a cobrar</p>
          <p className="font-serif text-4xl tabular-nums">{soles(cobro.monto)}</p>
          <div className="mt-4"><CodigoQR valor={enlace} tamano={190} /></div>
          <p className="mt-3 max-w-xs text-sm text-suave">La clienta escanea el código con su celular y paga. Esta pantalla se actualiza sola.</p>
          <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-aviso-50 px-3 py-1 text-xs font-semibold text-aviso-700" role="status"><Loader2 className="size-3.5 animate-spin" aria-hidden />Esperando el pago…</p>
          <p className="mt-3 w-full truncate rounded-lg bg-fondo px-3 py-2 text-xs text-suave" title={enlace}>{enlace}</p>
          <div className="mt-3 flex w-full gap-2">
            <Button variante="secundario" className="flex-1" onClick={copiar}><Copy className="size-4" aria-hidden />Copiar enlace</Button>
            <a href={enlace} target="_blank" rel="noreferrer" className={estiloBoton('secundario', 'md', 'flex-1')}><ExternalLink className="size-4" aria-hidden />Abrir</a>
          </div>
        </div>
      )}
    </Dialog>
  );
}
