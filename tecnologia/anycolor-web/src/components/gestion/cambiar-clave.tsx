'use client';
// Formulario para cambiar la contraseña (Mi cuenta del personal y Mi perfil de la clienta).
import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { exigirCambioClave, gestion } from '@/lib/api-gestion';

type Errores = Partial<Record<'actual' | 'nueva' | 'repetir', string>>;

export function CambiarClave({ obligatorio, onListo }: { obligatorio?: boolean; onListo?: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ actual: '', nueva: '', repetir: '' });
  const [errores, setErrores] = useState<Errores>({});
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    const e: Errores = {};
    if (!f.actual) e.actual = 'Escribe tu clave actual.';
    if (!(f.nueva.length >= 8 && f.nueva.length <= 72 && /[A-Za-z]/.test(f.nueva) && /\d/.test(f.nueva))) e.nueva = 'De 8 a 72 caracteres, con letras y números.';
    else if (f.nueva === f.actual) e.nueva = 'La nueva clave debe ser distinta a la actual.';
    if (f.repetir !== f.nueva) e.repetir = 'Las claves no coinciden.';
    setErrores(e); setError('');
    if (Object.keys(e).length) return;
    setGuardando(true);
    try {
      await gestion.cambiarClave(f.actual, f.nueva);
      exigirCambioClave(false);
      toast('Clave actualizada');
      setF({ actual: '', nueva: '', repetir: '' });
      onListo?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-3.5">
      {obligatorio && (
        <p role="status" className="flex items-start gap-2 rounded-lg bg-aviso-50 p-3 text-sm text-aviso-700">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />Ingresaste con una clave temporal. Cámbiala ahora para continuar.
        </p>
      )}
      <Input etiqueta="Clave actual" type="password" autoComplete="current-password" value={f.actual} onChange={(e) => setF({ ...f, actual: e.target.value })} error={errores.actual} />
      <Input etiqueta="Clave nueva" type="password" autoComplete="new-password" value={f.nueva} onChange={(e) => setF({ ...f, nueva: e.target.value })} error={errores.nueva} ayuda="Mínimo 8 caracteres, con letras y números." />
      <Input etiqueta="Repite la clave nueva" type="password" autoComplete="new-password" value={f.repetir} onChange={(e) => setF({ ...f, repetir: e.target.value })} error={errores.repetir} />
      {error && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
      <Button type="submit" className="w-full" cargando={guardando}>Cambiar clave</Button>
    </form>
  );
}
