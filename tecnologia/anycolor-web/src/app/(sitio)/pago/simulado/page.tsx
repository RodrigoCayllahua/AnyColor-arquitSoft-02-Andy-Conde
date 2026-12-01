'use client';
// Checkout de prueba (sandbox): simula una pasarela de pago sin cobrar dinero real.
// Los datos de la tarjeta viven solo en este formulario: no se guardan, no se envían y no se muestran en consola.
import { Banknote, CalendarDays, CreditCard, HelpCircle, MapPin, Scissors, Smartphone, User } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useId, useState } from 'react';
import { MarcoPago } from '@/components/pago/marco-pago';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, fechaLarga, hora, soles, type CitaVista } from '@/lib/api';
import { gestion, type Cobro } from '@/lib/api-gestion';
import { cn } from '@/lib/cn';
import { obtenerSesion } from '@/lib/sesion';

type Metodo = 'tarjeta' | 'yape' | 'efectivo';
type Errores = Record<string, string>;

const METODOS: { clave: Metodo; texto: string; icono: typeof CreditCard }[] = [
  { clave: 'tarjeta', texto: 'Tarjeta', icono: CreditCard },
  { clave: 'yape', texto: 'Yape', icono: Smartphone },
  { clave: 'efectivo', texto: 'Efectivo', icono: Banknote },
];

const soloDigitos = (v: string) => v.replace(/\D/g, '');

/** Marca de la tarjeta según el prefijo (solo visual). */
function marcaDe(numero: string) {
  const n = soloDigitos(numero);
  if (/^4/.test(n)) return 'Visa';
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(n)) return 'Mastercard';
  if (/^3[47]/.test(n)) return 'Amex';
  if (/^3(0[0-5]|[68])/.test(n)) return 'Diners';
  return '';
}

function formatearNumero(v: string) {
  const n = soloDigitos(v);
  if (/^3[47]/.test(n)) {
    const d = n.slice(0, 15);
    return [d.slice(0, 4), d.slice(4, 10), d.slice(10)].filter(Boolean).join(' ');
  }
  return (n.slice(0, 19).match(/.{1,4}/g) ?? []).join(' ');
}

function formatearVence(v: string) {
  const n = soloDigitos(v).slice(0, 4);
  return n.length > 2 ? `${n.slice(0, 2)}/${n.slice(2)}` : n;
}

function Campo({ etiqueta, error, ayuda, insignia, className, ...resto }: {
  etiqueta: string; error?: string; ayuda?: string; insignia?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-texto">{etiqueta}</label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={!!error}
          aria-describedby={error || ayuda ? `${id}-msg` : undefined}
          autoComplete="off"
          className={cn(
            'h-11 w-full rounded-xl border bg-campo px-3.5 text-sm text-texto placeholder:text-suave/70 transition-colors focus:border-marino-600 focus:bg-campo-foco',
            error ? 'border-error-700' : 'border-borde-fuerte', insignia && 'pr-24',
          )}
          {...resto}
        />
        {insignia && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md bg-marino-50 px-2 py-0.5 text-xs font-semibold text-marino-700">{insignia}</span>}
      </div>
      {error
        ? <p id={`${id}-msg`} role="alert" className="mt-1 text-xs font-medium text-error-700">{error}</p>
        : ayuda && <p id={`${id}-msg`} className="mt-1 text-xs text-suave">{ayuda}</p>}
    </div>
  );
}

function Resumen({ cita, cargando }: { cita: CitaVista | null; cargando: boolean }) {
  const filas = cita ? [
    { Icono: Scissors, titulo: 'Servicio', valor: cita.servicio },
    { Icono: User, titulo: 'Estilista', valor: cita.estilista },
    { Icono: CalendarDays, titulo: 'Fecha', valor: `${fechaLarga(cita.inicio)} · ${hora(cita.inicio)}` },
    { Icono: MapPin, titulo: 'Sede', valor: cita.sede },
  ] : [];
  return (
    <Card className="p-5 lg:sticky lg:top-24">
      <h2 className="text-sm font-semibold">Resumen del pedido</h2>
      {cargando ? (
        <div className="mt-4 space-y-3"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
      ) : cita ? (
        <dl className="mt-4 space-y-3.5">
          {filas.map(({ Icono, titulo, valor }) => (
            <div key={titulo} className="flex items-start gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-marino-50 text-marino-700"><Icono className="size-4" aria-hidden /></span>
              <div className="min-w-0">
                <dt className="text-xs text-suave">{titulo}</dt>
                <dd className="text-sm font-medium first-letter:uppercase">{valor}</dd>
              </div>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-3 text-sm text-suave">No encontramos el detalle de la cita, pero puedes completar el pago de prueba.</p>
      )}
      <div className="mt-5 flex items-baseline justify-between border-t border-borde pt-4">
        <span className="text-sm text-suave">Total a pagar</span>
        <span className="font-serif text-3xl tabular-nums">{cita ? soles(cita.precio) : '—'}</span>
      </div>
    </Card>
  );
}


/** Resumen de un cobro de caja (venta del salón pagada con QR). */
function ResumenCobro({ cobro, cargando, error }: { cobro: Cobro | null; cargando: boolean; error: string }) {
  return (
    <Card className="p-5 lg:sticky lg:top-24">
      <h2 className="text-sm font-semibold">Resumen del cobro</h2>
      {cargando ? <div className="mt-4 space-y-3"><Skeleton className="h-10" /></div> : error ? (
        <p role="alert" className="mt-3 text-sm text-error-700">{error}</p>
      ) : (
        <p className="mt-3 text-sm text-suave">Cobro de una venta en caja del salón.</p>
      )}
      <div className="mt-5 flex items-baseline justify-between border-t border-borde pt-4">
        <span className="text-sm text-suave">Total a pagar</span>
        <span className="font-serif text-3xl tabular-nums">{cobro ? soles(cobro.monto) : '—'}</span>
      </div>
    </Card>
  );
}

function Pasarela() {
  const router = useRouter();
  const params = useSearchParams();
  const pagoId = params.get('pagoId');
  const citaId = params.get('citaId');
  const cobroId = params.get('cobroId');
  const [cobro, setCobro] = useState<Cobro | null>(null);
  const [errorCobro, setErrorCobro] = useState('');
  const [cita, setCita] = useState<CitaVista | null>(null);
  const [cargandoCita, setCargandoCita] = useState(true);
  const [metodo, setMetodo] = useState<Metodo>('tarjeta');
  const [errores, setErrores] = useState<Errores>({});
  const [error, setError] = useState('');
  const [procesando, setProcesando] = useState(false);

  const [numero, setNumero] = useState('');
  const [titular, setTitular] = useState('');
  const [vence, setVence] = useState('');
  const [cvv, setCvv] = useState('');
  const [celular, setCelular] = useState('');
  const [codigoYape, setCodigoYape] = useState('');
  const [codigoEfectivo, setCodigoEfectivo] = useState('');

  useEffect(() => {
    if (!obtenerSesion()) { router.push('/ingresar'); return; }
    if (cobroId) {
      gestion.estadoCobro(cobroId).then(setCobro).catch((e) => setErrorCobro(e.message)).finally(() => setCargandoCita(false));
      return;
    }
    api.misCitas()
      .then((citas) => setCita(citas.find((c) => c.id === citaId || c.pagoId === pagoId) ?? null))
      .catch(() => setCita(null))
      .finally(() => setCargandoCita(false));
  }, [router, pagoId, citaId, cobroId]);

  const marca = marcaDe(numero);
  const monto = cobro ? soles(cobro.monto) : cita ? soles(cita.precio) : '';

  function validar(): Errores {
    const e: Errores = {};
    if (metodo === 'tarjeta') {
      if (soloDigitos(numero).length < 13) e.numero = 'Revisa el número: faltan dígitos.';
      if (titular.trim().length < 3) e.titular = 'Escribe el nombre del titular.';
      else if (!['APRO', 'OTHE'].includes(titular.trim().toUpperCase())) e.titular = 'En el entorno de prueba usa APRO (aprobado) u OTHE (rechazado).';
      const m = Number(vence.slice(0, 2));
      const a = 2000 + Number(vence.slice(3, 5));
      const hoy = new Date();
      if (vence.length !== 5 || m < 1 || m > 12) e.vence = 'Usa el formato MM/AA.';
      else if (a < hoy.getFullYear() || (a === hoy.getFullYear() && m < hoy.getMonth() + 1)) e.vence = 'La tarjeta está vencida.';
      if (cvv.length < 3) e.cvv = 'Son 3 o 4 dígitos.';
    }
    if (metodo === 'yape') {
      if (!/^9\d{8}$/.test(celular)) e.celular = 'Escribe un celular de 9 dígitos que empiece con 9.';
      if (codigoYape.length !== 6) e.codigoYape = 'El código de aprobación tiene 6 dígitos.';
    }
    if (metodo === 'efectivo' && !codigoEfectivo) e.efectivo = 'Genera primero tu código de pago.';
    return e;
  }

  async function pagar(ev: React.FormEvent) {
    ev.preventDefault();
    if ((!pagoId && !cobroId) || procesando) return;
    setError('');
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length) return;
    const resultado = metodo === 'tarjeta' && titular.trim().toUpperCase() === 'OTHE' ? 'rechazado' : 'aprobado';
    setProcesando(true);
    try {
      await new Promise((r) => setTimeout(r, 900));
      if (cobroId) {
        await gestion.simularCobro(cobroId, resultado);
        router.push(`/pago/resultado?cobroId=${encodeURIComponent(cobroId)}`);
      } else {
        await api.simularPago(pagoId!, resultado);
        router.push(`/pago/resultado?pagoId=${encodeURIComponent(pagoId!)}`);
      }
    } catch (err) {
      setError((err as Error).message);
      setProcesando(false);
    }
  }

  function usarDatosDePrueba() {
    setNumero('4009 1753 3280 6176'); setTitular('APRO'); setVence('11/30'); setCvv('123'); setErrores({});
  }

  function generarCodigo() {
    setCodigoEfectivo(`PE-${Math.floor(10_000_000 + Math.random() * 90_000_000)}`);
    setErrores({});
  }

  const cambiar = (m: Metodo) => { setMetodo(m); setErrores({}); setError(''); };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
      <Card className="p-5 sm:p-6">
        <h1 className="font-serif text-2xl">Elige cómo pagar</h1>
        <div role="tablist" aria-label="Método de pago" className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-fondo p-1">
          {METODOS.map(({ clave, texto, icono: Icono }) => (
            <button
              key={clave}
              type="button"
              role="tab"
              id={`metodo-${clave}`}
              aria-selected={metodo === clave}
              aria-controls="panel-metodo"
              onClick={() => cambiar(clave)}
              className={cn(
                'presiona flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold',
                metodo === clave ? 'bg-marino-600 text-white shadow-tarjeta' : 'text-suave hover:text-texto',
              )}
            >
              <Icono className="size-4" aria-hidden />{texto}
            </button>
          ))}
        </div>

        <form onSubmit={pagar} noValidate id="panel-metodo" role="tabpanel" aria-labelledby={`metodo-${metodo}`} className="mt-5">
          {metodo === 'tarjeta' && (
            <div className="space-y-4">
              <Campo
                etiqueta="Número de tarjeta" inputMode="numeric" placeholder="0000 0000 0000 0000" value={numero}
                insignia={marca} error={errores.numero}
                onChange={(e) => setNumero(formatearNumero(e.target.value))}
              />
              <Campo etiqueta="Nombre del titular" placeholder="APRO" value={titular} error={errores.titular}
                onChange={(e) => setTitular(e.target.value.toUpperCase().slice(0, 40))} />
              <div className="grid grid-cols-2 gap-4">
                <Campo etiqueta="Vencimiento" inputMode="numeric" placeholder="MM/AA" value={vence} error={errores.vence}
                  onChange={(e) => setVence(formatearVence(e.target.value))} />
                <Campo etiqueta="CVV" inputMode="numeric" placeholder="123" type="password" value={cvv} error={errores.cvv}
                  onChange={(e) => setCvv(soloDigitos(e.target.value).slice(0, marca === 'Amex' ? 4 : 3))} />
              </div>
              <div className="rounded-xl bg-aviso-50 p-3.5 text-sm text-aviso-700">
                <p className="flex items-center gap-1.5 font-semibold"><HelpCircle className="size-4" aria-hidden />Tarjetas de prueba</p>
                <ul className="mt-1.5 space-y-0.5 text-[0.8125rem] leading-relaxed">
                  <li>Titular <b>APRO</b>: pago aprobado. Titular <b>OTHE</b>: pago rechazado.</li>
                  <li>Número 4009 1753 3280 6176 · vence 11/30 · CVV 123</li>
                </ul>
                <button type="button" onClick={usarDatosDePrueba} className="presiona mt-2 rounded-lg bg-white/70 px-3 py-1.5 text-xs font-semibold text-texto hover:bg-white">
                  Rellenar con la tarjeta de prueba
                </button>
              </div>
            </div>
          )}

          {metodo === 'yape' && (
            <div className="space-y-4">
              <Campo etiqueta="Celular afiliado a Yape" inputMode="numeric" placeholder="987654321" value={celular} error={errores.celular}
                onChange={(e) => setCelular(soloDigitos(e.target.value).slice(0, 9))} />
              <Campo etiqueta="Código de aprobación" inputMode="numeric" placeholder="123456" value={codigoYape} error={errores.codigoYape}
                ayuda="En el sandbox sirve cualquier código de 6 dígitos, por ejemplo 123456."
                onChange={(e) => setCodigoYape(soloDigitos(e.target.value).slice(0, 6))} />
            </div>
          )}

          {metodo === 'efectivo' && (
            <div className="space-y-4">
              <p className="text-sm text-suave">Genera un código de pago de prueba. En un entorno real lo llevarías a un agente o banco; aquí se confirma al instante.</p>
              {codigoEfectivo ? (
                <div className="rounded-xl border border-borde-fuerte bg-campo p-4 text-center">
                  <p className="text-xs uppercase tracking-[0.2em] text-suave">Código de pago</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tracking-widest">{codigoEfectivo}</p>
                </div>
              ) : (
                <Button variante="marino" onClick={generarCodigo}><Banknote className="size-4" aria-hidden />Generar código de pago</Button>
              )}
              {errores.efectivo && <p role="alert" className="text-xs font-medium text-error-700">{errores.efectivo}</p>}
            </div>
          )}

          {!pagoId && !cobroId && <p role="alert" className="mt-4 rounded-lg bg-error-50 p-3 text-sm text-error-700">Falta el identificador del pago.</p>}
          {error && <p role="alert" className="mt-4 rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}

          <Button type="submit" variante="primario" tamano="lg" className="mt-6 w-full" cargando={procesando} disabled={!pagoId && !cobroId}>
            {procesando ? 'Procesando…' : monto ? `Pagar ${monto}` : 'Pagar'}
          </Button>
          <p className="mt-3 text-center text-xs text-suave">Entorno de prueba: tus datos no se guardan ni se envían a ningún lado.</p>
        </form>
      </Card>

      {cobroId ? <ResumenCobro cobro={cobro} cargando={cargandoCita} error={errorCobro} /> : <Resumen cita={cita} cargando={cargandoCita} />}
    </div>
  );
}

export default function PagoSimulado() {
  return (
    <MarcoPago>
      <Suspense fallback={<p className="text-center text-sm text-suave">Cargando…</p>}>
        <Pasarela />
      </Suspense>
    </MarcoPago>
  );
}
