'use client';
// Diálogo de caja para atender una cita con pago adelantado: escanea el QR de la clienta o recibe el código escrito.
import { Camera, CameraOff, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { api, type AtencionPorCodigo } from '@/lib/api';

interface DetectorQR { detect: (fuente: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
type ConstructorDetector = new (opciones: { formats: string[] }) => DetectorQR;

/** Cámara trasera con lectura continua de QR; usa BarcodeDetector del navegador y, si no existe, @zxing/browser. */
export function Escaner({ alLeer }: { alLeer: (texto: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let activo = true;
    let flujo: MediaStream | null = null;
    let temporizador: ReturnType<typeof setInterval> | undefined;
    let detenerZxing: (() => void) | undefined;
    const el = video.current;

    async function iniciar() {
      if (!el) return;
      if (!navigator.mediaDevices?.getUserMedia) { setError('Este navegador no permite usar la cámara.'); return; }
      try {
        const Detector = (window as unknown as { BarcodeDetector?: ConstructorDetector }).BarcodeDetector;
        if (Detector) {
          flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
          if (!activo) { flujo.getTracks().forEach((t) => t.stop()); return; }
          el.srcObject = flujo;
          await el.play().catch(() => {});
          const detector = new Detector({ formats: ['qr_code'] });
          temporizador = setInterval(async () => {
            if (el.readyState < 2) return;
            const lecturas = await detector.detect(el).catch(() => []);
            if (lecturas[0]?.rawValue && activo) alLeer(lecturas[0].rawValue);
          }, 300);
        } else {
          const { BrowserQRCodeReader } = await import('@zxing/browser');
          const lector = new BrowserQRCodeReader();
          const control = await lector.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } }, audio: false }, el, (resultado) => {
            if (resultado && activo) alLeer(resultado.getText());
          });
          detenerZxing = () => control.stop();
          if (!activo) detenerZxing();
        }
      } catch {
        if (activo) setError('No se pudo abrir la cámara. Revisa el permiso o escribe el código.');
      }
    }
    iniciar();

    return () => {
      activo = false;
      if (temporizador) clearInterval(temporizador);
      detenerZxing?.();
      flujo?.getTracks().forEach((t) => t.stop());
      if (el) el.srcObject = null;
    };
  }, [alLeer]);

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-borde bg-[#040a18]">
      <video ref={video} muted playsInline className="size-full object-cover" />
      {error ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-5 text-center text-sm text-suave">
          <CameraOff className="size-6" aria-hidden />{error}
        </div>
      ) : (
        <span aria-hidden className="pointer-events-none absolute inset-[18%] rounded-2xl border-2 border-marino-600/80 shadow-[0_0_0_999px_rgb(4_10_24/0.45)]" />
      )}
    </div>
  );
}

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  onConfirmar: (atencion: AtencionPorCodigo) => void;
}

export function AtenderCita({ abierto, onCerrar, onConfirmar }: Props) {
  const [codigo, setCodigo] = useState('');
  const [camara, setCamara] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState('');
  const [encontrada, setEncontrada] = useState<AtencionPorCodigo | null>(null);
  const ocupado = useRef(false);

  useEffect(() => {
    if (!abierto) { setCodigo(''); setCamara(false); setError(''); setEncontrada(null); }
  }, [abierto]);

  const buscar = useCallback(async (texto: string) => {
    const limpio = texto.trim();
    if (!limpio || ocupado.current) return;
    ocupado.current = true;
    setBuscando(true);
    setError('');
    try {
      const datos = await api.atencionPorCodigo(limpio);
      setEncontrada(datos);
      setCamara(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBuscando(false);
      ocupado.current = false;
    }
  }, []);

  const alLeer = useCallback((texto: string) => { setCodigo(texto); void buscar(texto); }, [buscar]);

  const hora = encontrada && new Date(encontrada.cita.inicio).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' });

  return (
    <Dialog abierto={abierto} onCerrar={onCerrar} titulo="Atender cita con código">
      {encontrada ? (
        <div className="text-sm">
          <p className="text-xs uppercase tracking-widest text-suave">Cita encontrada</p>
          <p className="display mt-1 font-serif text-3xl">{encontrada.cita.cliente}</p>
          <dl className="mt-4 space-y-1.5">
            <div className="flex justify-between gap-4"><dt className="text-suave">Servicio</dt><dd className="text-right font-medium">{encontrada.cita.servicio}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-suave">Estilista</dt><dd className="text-right">{encontrada.cita.estilista}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-suave">Sede</dt><dd className="text-right">{encontrada.cita.sede}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-suave">Hora</dt><dd className="text-right tabular-nums">{hora}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-suave">Adelanto pagado</dt><dd className="text-right font-semibold tabular-nums text-ok-700">S/ {Number(encontrada.pago.monto).toFixed(2)}</dd></div>
          </dl>
          {encontrada.yaAtendida && <p role="alert" className="mt-4 rounded-xl bg-error-50 p-3 text-error-700">Esta cita ya fue atendida y cobrada. No se puede cobrar de nuevo.</p>}
          <div className="mt-5 flex gap-2">
            <Button variante="secundario" className="flex-1" onClick={() => { setEncontrada(null); setCodigo(''); }}>Otro código</Button>
            <Button className="flex-1" disabled={encontrada.yaAtendida} onClick={() => onConfirmar(encontrada)}>Cargar al carrito</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {camara ? <Escaner alLeer={alLeer} /> : (
            <Button variante="secundario" className="w-full" onClick={() => setCamara(true)}>
              <Camera className="size-4" aria-hidden />Escanear QR con la cámara
            </Button>
          )}
          {camara && <Button variante="fantasma" tamano="sm" className="w-full" onClick={() => setCamara(false)}>Cerrar cámara</Button>}
          <form onSubmit={(e) => { e.preventDefault(); buscar(codigo); }} className="space-y-3">
            <Input etiqueta="O escribe el código" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="off" autoCapitalize="characters" placeholder="Código del recibo" />
            {error && <p role="alert" className="rounded-xl bg-error-50 p-3 text-sm text-error-700">{error}</p>}
            <Button type="submit" className="w-full" cargando={buscando} disabled={!codigo.trim()}>
              <Search className="size-4" aria-hidden />Buscar cita
            </Button>
          </form>
        </div>
      )}
    </Dialog>
  );
}
