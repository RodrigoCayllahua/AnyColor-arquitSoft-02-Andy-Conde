'use client';
// Citas de la clienta: ver estado, pagar, ver el recibo con QR, cancelar y revisar lo que se le atendió.
import { CalendarX2, CreditCard, History, MapPin, QrCode } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ReciboQR, type DatosRecibo } from '@/components/sitio/recibo-qr';
import { Badge } from '@/components/ui/badge';
import { Button, estiloBoton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { api, fechaHora, fechaLarga, hora, soles, type CitaVista } from '@/lib/api';
import { obtenerSesion } from '@/lib/sesion';

export default function MisCitas() {
  const router = useRouter();
  const avisar = useToast();
  const [citas, setCitas] = useState<CitaVista[] | null>(null);
  const [error, setError] = useState('');
  const [pagando, setPagando] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [abriendo, setAbriendo] = useState<string | null>(null);
  const [recibo, setRecibo] = useState<DatosRecibo | null>(null);

  const cargar = () => api.misCitas().then(setCitas).catch((e) => { setError(e.message); setCitas([]); });

  useEffect(() => {
    if (obtenerSesion()?.usuario.rol !== 'CLIENTE') router.push('/ingresar');
    else cargar();
  }, [router]);

  async function cancelar(id: string) {
    setCancelando(id);
    try {
      await api.cambiarEstado(id, 'cancelar');
      avisar('Cita cancelada');
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCancelando(null);
    }
  }

  async function pagar(id: string) {
    setError('');
    setPagando(id);
    try {
      const { urlPago } = await api.pagar(id);
      // Se agrega la cita para que el checkout muestre el resumen antes de que exista el recibo
      window.location.href = `${urlPago}${urlPago.includes('?') ? '&' : '?'}citaId=${encodeURIComponent(id)}`;
    } catch (e) {
      setError((e as Error).message);
      setPagando(null);
    }
  }

  /** Pide el recibo a la API; si no responde, arma uno con los datos de la cita cuando ya trae el código. */
  async function verRecibo(c: CitaVista) {
    setAbriendo(c.id);
    setError('');
    try {
      if (!c.pagoId) throw new Error('sin pago');
      const r = await api.recibo(c.pagoId);
      setRecibo({ codigo: r.codigo, monto: r.monto, fecha: r.fecha, servicio: r.cita.servicio, estilista: r.cita.estilista, sede: r.cita.sede, inicio: r.cita.inicio });
    } catch {
      if (c.pagoCodigo) setRecibo({ codigo: c.pagoCodigo, monto: c.precio, servicio: c.servicio, estilista: c.estilista, sede: c.sede, inicio: c.inicio });
      else setError('No se pudo cargar el recibo. Intenta de nuevo en un momento.');
    } finally {
      setAbriendo(null);
    }
  }

  const historial = (citas ?? []).filter((c) => c.atencion);
  const proximas = (citas ?? []).filter((c) => !c.atencion);

  return (
    <div className="tema-claro fondo-claro min-h-dvh pb-24 md:pb-0">
    <section className="mx-auto max-w-3xl px-4 py-8 sm:py-14">
      <div className="flex items-end justify-between gap-3">
        <h1 className="display font-serif text-4xl sm:text-6xl">Mis citas</h1>
        <Link href="/reservar" className={estiloBoton('primario', 'sm')}>Nueva reserva</Link>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl bg-error-50 p-3 text-sm text-error-700">{error}</p>}

      <div className="mt-8 space-y-3">
        {citas === null && [0, 1].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        {citas !== null && proximas.length === 0 && (
          <Card>
            <EmptyState
              icono={CalendarX2}
              titulo="Aún no tienes citas"
              texto="Reserva tu primera cita en un minuto."
              accion={<Link href="/reservar" className={estiloBoton('primario', 'md')}>Reservar cita</Link>}
            />
          </Card>
        )}
        {proximas.map((c) => {
          const activa = ['pendiente', 'confirmada'].includes(c.estado);
          const pagada = c.pago === 'aprobado';
          return (
            <Card key={c.id} className="vidrio-hover p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{c.servicio}</p>
                  <p className="text-sm text-suave">con {c.estilista}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tipo={c.estado} />
                  {pagada && <Badge tipo="pagado">Pagado</Badge>}
                  {c.pago === 'rechazado' && <Badge tipo="rechazado" />}
                </div>
              </div>
              <p className="mt-2 text-sm first-letter:uppercase">{fechaLarga(c.inicio)} · {hora(c.inicio)}</p>
              <p className="mt-0.5 flex items-center gap-1 text-sm text-suave"><MapPin className="size-3.5" aria-hidden />{c.sede}</p>
              {(activa || (pagada && c.estado !== 'cancelada')) && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-borde pt-3">
                  {pagada && (
                    <Button variante="secundario" tamano="sm" cargando={abriendo === c.id} onClick={() => verRecibo(c)}>
                      <QrCode className="size-4" aria-hidden />Ver recibo
                    </Button>
                  )}
                  {activa && !pagada && (
                    <Button variante="primario" tamano="sm" cargando={pagando === c.id} onClick={() => pagar(c.id)}>
                      <CreditCard className="size-4" aria-hidden />
                      {c.pago === 'rechazado' ? `Reintentar pago ${soles(c.precio)}` : `Pagar ${soles(c.precio)}`}
                    </Button>
                  )}
                  {activa && <Button variante="peligro" tamano="sm" cargando={cancelando === c.id} onClick={() => cancelar(c.id)}>Cancelar cita</Button>}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {historial.length > 0 && (
        <div className="mt-14">
          <h2 className="display flex items-center gap-2.5 font-serif text-3xl sm:text-4xl"><History className="size-6 text-marino-700" aria-hidden />Historial</h2>
          <p className="mt-2 text-sm text-suave">Lo que te atendimos y cómo se cobró.</p>
          <ul className="mt-6 space-y-3">
            {historial.map((c) => c.atencion && (
              <li key={c.id}>
                <Card className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{c.servicio}</p>
                      <p className="text-sm text-suave">con {c.estilista} · {c.sede}</p>
                    </div>
                    <Badge tipo="finalizada" />
                  </div>
                  <p className="mt-1 text-xs text-suave">{fechaHora(c.atencion.fecha)} · pagó con {c.atencion.metodoPago}</p>
                  <ul className="mt-3 divide-y divide-borde border-y border-borde text-sm">
                    {c.atencion.items.map((i, n) => (
                      <li key={n} className="flex justify-between gap-3 py-2"><span>{i.cantidad} × {i.descripcion}</span><span className="tabular-nums">{soles(i.subtotal)}</span></li>
                    ))}
                  </ul>
                  <dl className="mt-3 space-y-1 text-sm">
                    <div className="flex justify-between"><dt className="text-suave">Total</dt><dd className="font-semibold tabular-nums">{soles(c.atencion.total)}</dd></div>
                    <div className="flex justify-between"><dt className="text-suave">Adelanto pagado en línea</dt><dd className="tabular-nums text-ok-700">− {soles(c.atencion.adelanto)}</dd></div>
                    <div className="flex justify-between"><dt className="text-suave">Saldo cobrado en caja</dt><dd className="tabular-nums">{soles(c.atencion.saldo)}</dd></div>
                  </dl>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Dialog abierto={!!recibo} onCerrar={() => setRecibo(null)} titulo="Recibo de pago">
        {recibo && <ReciboQR datos={recibo} />}
      </Dialog>
    </section>
    </div>
  );
}
