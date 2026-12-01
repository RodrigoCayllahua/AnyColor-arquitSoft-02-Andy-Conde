'use client';
// Resultado del pago: verifica el estado con el backend al volver de la pasarela.
import { CheckCircle2, Clock, Loader2, QrCode, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { MarcoPago } from '@/components/pago/marco-pago';
import { ReciboQR, type DatosRecibo } from '@/components/sitio/recibo-qr';
import { Button, estiloBoton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { api, soles, type InfoPago } from '@/lib/api';
import { gestion } from '@/lib/api-gestion';

function Resultado() {
  const params = useSearchParams();
  const pagoId = params.get('pagoId') ?? params.get('external_reference');
  const idProveedor = params.get('payment_id');
  const cobroId = params.get('cobroId');
  const [pago, setPago] = useState<InfoPago | null>(null);
  const [error, setError] = useState(pagoId || cobroId ? '' : 'Falta el identificador del pago.');
  const [recibo, setRecibo] = useState<DatosRecibo | null>(null);
  const [verRecibo, setVerRecibo] = useState(false);
  const [reintentando, setReintentando] = useState(false);

  async function reintentar() {
    if (!pagoId) return;
    // Sin la cita (respuesta incompleta) se vuelve al checkout simulado, como antes
    if (!pago?.citaId) {
      window.location.href = `/pago/simulado?pagoId=${encodeURIComponent(pagoId)}`;
      return;
    }
    setReintentando(true);
    try {
      const { urlPago } = await api.pagar(pago.citaId);
      window.location.href = `${urlPago}${urlPago.includes('?') ? '&' : '?'}citaId=${encodeURIComponent(pago.citaId)}`;
    } catch (e) {
      setError((e as Error).message);
      setReintentando(false);
    }
  }

  // Cobro de caja: se consulta hasta que deje de estar pendiente
  useEffect(() => {
    if (!cobroId) return;
    let vivo = true;
    const consultar = () => gestion.estadoCobro(cobroId)
      .then((c) => { if (vivo) setPago({ pagoId: cobroId, citaId: '', monto: c.monto, estado: c.estado }); return c.estado; })
      .catch((e) => { if (vivo) setError(e.message); return 'error'; });
    void consultar();
    const t = setInterval(async () => { if ((await consultar()) !== 'pendiente') clearInterval(t); }, 3000);
    return () => { vivo = false; clearInterval(t); };
  }, [cobroId]);

  useEffect(() => {
    if (!pagoId) return;
    api.verificarPago(pagoId, idProveedor ?? undefined)
      .then(setPago)
      .catch((e) => setError(e.message));
  }, [pagoId, idProveedor]);

  // El recibo solo existe cuando el pago fue aprobado
  useEffect(() => {
    if (!pagoId || pago?.estado !== 'aprobado') return;
    api.recibo(pagoId)
      .then((r) => setRecibo({ codigo: r.codigo, monto: r.monto, fecha: r.fecha, servicio: r.cita.servicio, estilista: r.cita.estilista, sede: r.cita.sede, inicio: r.cita.inicio }))
      .catch(() => setRecibo(null));
  }, [pagoId, pago?.estado]);

  const estado = pago?.estado;
  const vista = error
    ? { Icono: XCircle, color: 'bg-error-50 text-error-700', titulo: 'No pudimos verificar el pago', texto: error }
    : estado === 'aprobado'
      ? { Icono: CheckCircle2, color: 'bg-ok-50 text-ok-700', titulo: 'Pago aprobado', texto: cobroId ? `Recibimos ${soles(pago!.monto)}. La venta quedó pagada en caja.` : `Recibimos ${soles(pago!.monto)}. Tu cita quedó pagada.` }
      : estado === 'rechazado'
        ? { Icono: XCircle, color: 'bg-error-50 text-error-700', titulo: 'El pago fue rechazado', texto: 'No se hizo ningún cobro. Puedes intentarlo de nuevo con otra tarjeta o método.' }
        : estado === 'pendiente'
          ? { Icono: Clock, color: 'bg-aviso-50 text-aviso-700', titulo: 'Pago pendiente de confirmación', texto: 'Apenas se confirme, lo verás reflejado en Mis citas.' }
          : null;

  return (
    <Card className="mx-auto max-w-md p-6 text-center sm:p-8">
      {vista ? (
        <>
          <span className={`mx-auto flex size-14 items-center justify-center rounded-full ${vista.color}`}>
            <vista.Icono className="size-7" aria-hidden />
          </span>
          <h1 className="mt-4 font-serif text-2xl">{vista.titulo}</h1>
          <p className="mt-2 text-sm text-suave">{vista.texto}</p>
          {estado === 'aprobado' && recibo && (
            <div className="mt-5 rounded-xl border border-borde-fuerte bg-campo p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-suave">Código de pago</p>
              <p className="mt-1 font-mono text-2xl font-semibold tracking-widest">{recibo.codigo}</p>
              <p className="mt-1 text-xs text-suave">Muéstralo en caja el día de tu cita.</p>
            </div>
          )}
        </>
      ) : (
        <>
          <Loader2 className="mx-auto size-8 animate-spin text-marino-700" aria-hidden />
          <p className="mt-3 text-sm text-suave" role="status">Verificando el pago…</p>
        </>
      )}
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        {estado === 'aprobado' && recibo && (
          <Button variante="primario" onClick={() => setVerRecibo(true)}><QrCode className="size-4" aria-hidden />Ver recibo</Button>
        )}
        {estado === 'rechazado' && cobroId && (
          <Link href={`/pago/simulado?cobroId=${encodeURIComponent(cobroId)}`} className={estiloBoton('primario', 'md')}>Reintentar pago</Link>
        )}
        {estado === 'rechazado' && pagoId && (
          // Se pide un pago nuevo a la API: lleva a la pasarela activa (simulada, Checkout Pro o tarjeta)
          <Button variante="primario" disabled={reintentando} onClick={reintentar}>
            {reintentando && <Loader2 className="size-4 animate-spin" aria-hidden />}Reintentar pago
          </Button>
        )}
        {cobroId
          ? <Link href="/gestion/historial" className={estiloBoton('marino', 'md')}>Volver a caja</Link>
          : <Link href="/mis-citas" className={estiloBoton(estado === 'aprobado' && recibo ? 'secundario' : 'marino', 'md')}>Ver mis citas</Link>}
      </div>
      <Dialog abierto={verRecibo} onCerrar={() => setVerRecibo(false)} titulo="Recibo de pago">
        {recibo && <ReciboQR datos={recibo} />}
      </Dialog>
    </Card>
  );
}

export default function PagoResultado() {
  return (
    <MarcoPago>
      <Suspense fallback={<p className="text-center text-sm text-suave">Cargando…</p>}>
        <Resultado />
      </Suspense>
    </MarcoPago>
  );
}
