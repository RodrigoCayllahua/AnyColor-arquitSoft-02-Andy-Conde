'use client';
// Citas de la clienta: ver estado, pagar y cancelar las que aún no se atienden.
import { CalendarX2, CreditCard, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, estiloBoton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { api, fechaLarga, hora, soles, type CitaVista } from '@/lib/api';
import { obtenerSesion } from '@/lib/sesion';

export default function MisCitas() {
  const router = useRouter();
  const avisar = useToast();
  const [citas, setCitas] = useState<CitaVista[] | null>(null);
  const [error, setError] = useState('');
  const [pagando, setPagando] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState<string | null>(null);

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
      window.location.href = urlPago;
    } catch (e) {
      setError((e as Error).message);
      setPagando(null);
    }
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <div className="flex items-end justify-between gap-3">
        <h1 className="font-serif text-3xl font-semibold text-marino-800">Mis citas</h1>
        <Link href="/reservar" className={estiloBoton('primario', 'sm')}>Nueva reserva</Link>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}

      <div className="mt-6 space-y-3">
        {citas === null && [0, 1].map((i) => <Skeleton key={i} className="h-28" />)}
        {citas?.length === 0 && (
          <Card>
            <EmptyState
              icono={CalendarX2}
              titulo="Aún no tienes citas"
              texto="Reserva tu primera cita en un minuto."
              accion={<Link href="/reservar" className={estiloBoton('primario', 'md')}>Reservar cita</Link>}
            />
          </Card>
        )}
        {citas?.map((c) => {
          const activa = ['pendiente', 'confirmada'].includes(c.estado);
          return (
            <Card key={c.id} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{c.servicio}</p>
                  <p className="text-sm text-suave">con {c.estilista}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tipo={c.estado} />
                  {c.pago === 'aprobado' && <Badge tipo="pagado">Pagado</Badge>}
                  {c.pago === 'rechazado' && <Badge tipo="rechazado" />}
                </div>
              </div>
              <p className="mt-2 text-sm first-letter:uppercase">{fechaLarga(c.inicio)} · {hora(c.inicio)}</p>
              <p className="mt-0.5 flex items-center gap-1 text-sm text-suave"><MapPin className="size-3.5" aria-hidden />{c.sede}</p>
              {activa && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-borde pt-3">
                  {c.pago !== 'aprobado' && (
                    <Button variante="primario" tamano="sm" cargando={pagando === c.id} onClick={() => pagar(c.id)}>
                      <CreditCard className="size-4" aria-hidden />
                      {c.pago === 'rechazado' ? `Reintentar pago ${soles(c.precio)}` : `Pagar ${soles(c.precio)}`}
                    </Button>
                  )}
                  <Button variante="peligro" tamano="sm" cargando={cancelando === c.id} onClick={() => cancelar(c.id)}>Cancelar cita</Button>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}
