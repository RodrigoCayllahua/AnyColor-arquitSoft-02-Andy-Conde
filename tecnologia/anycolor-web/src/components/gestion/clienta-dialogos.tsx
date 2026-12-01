'use client';
// Diálogos de clienta: crear o editar y leer su QR con la cámara. Los usan Ventas y Clientas.
import { Copy, KeyRound } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Escaner } from '@/components/gestion/atender-cita';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { gestion, type ClientaLista, type FichaClienta } from '@/lib/api-gestion';

/** Muestra la clave temporal una sola vez, con botón para copiarla. */
export function ClaveTemporal({ clave, nombre }: { clave: string; nombre: string }) {
  const toast = useToast();
  const copiar = async () => {
    try { await navigator.clipboard.writeText(clave); toast('Clave copiada'); } catch { toast('No se pudo copiar; anótala', 'error'); }
  };
  return (
    <div className="rounded-xl border border-borde-fuerte bg-campo p-4 text-center">
      <p className="flex items-center justify-center gap-1.5 text-xs uppercase tracking-[0.18em] text-suave"><KeyRound className="size-3.5" aria-hidden />Clave temporal de {nombre}</p>
      <p className="mt-1 select-all font-mono text-2xl font-semibold tracking-widest">{clave}</p>
      <p className="mt-1 text-xs text-suave">Se muestra solo esta vez. Deberá cambiarla al ingresar.</p>
      <Button variante="secundario" tamano="sm" className="mt-3" onClick={copiar}><Copy className="size-4" aria-hidden />Copiar</Button>
    </div>
  );
}

type Errores = Partial<Record<'nombre' | 'email' | 'dni' | 'telefono', string>>;

export function DialogoClienta({ abierto, onCerrar, inicial, onGuardada }: {
  abierto: boolean; onCerrar: () => void; inicial?: ClientaLista | null; onGuardada: (c: ClientaLista) => void;
}) {
  const toast = useToast();
  const [f, setF] = useState({ nombre: '', email: '', dni: '', telefono: '' });
  const [errores, setErrores] = useState<Errores>({});
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [creada, setCreada] = useState<{ nombre: string; clave: string } | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setF({ nombre: inicial?.nombre ?? '', email: inicial?.email ?? '', dni: inicial?.dni ?? '', telefono: inicial?.telefono ?? '' });
    setErrores({}); setError(''); setCreada(null);
  }, [abierto, inicial]);

  function validar() {
    const e: Errores = {};
    if (f.nombre.trim().length < 3) e.nombre = 'Escribe el nombre completo.';
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Escribe un correo válido.';
    if (f.dni && !/^\d{8}$/.test(f.dni)) e.dni = 'El DNI tiene 8 dígitos.';
    if (f.telefono && !/^\d{9}$/.test(f.telefono.replace(/\s/g, ''))) e.telefono = 'El celular tiene 9 dígitos.';
    setErrores(e);
    return Object.keys(e).length === 0;
  }

  async function guardar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validar()) return;
    setGuardando(true); setError('');
    const datos = { nombre: f.nombre.trim(), email: f.email.trim().toLowerCase(), dni: f.dni || undefined, telefono: f.telefono.replace(/\s/g, '') || undefined };
    try {
      if (inicial) {
        const c = await gestion.editarClienta(inicial.id, datos);
        toast('Clienta actualizada');
        onGuardada({ ...inicial, ...c });
        onCerrar();
      } else {
        const c = await gestion.crearClienta(datos);
        onGuardada(c);
        if (c.claveTemporal) setCreada({ nombre: c.nombre, clave: c.claveTemporal });
        else onCerrar();
        toast('Clienta creada con 200 puntos de bienvenida');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  const campo = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog abierto={abierto} onCerrar={onCerrar} titulo={creada ? 'Clienta creada' : inicial ? 'Editar clienta' : 'Nueva clienta'}>
      {creada ? (
        <div className="space-y-4">
          <ClaveTemporal clave={creada.clave} nombre={creada.nombre} />
          <Button className="w-full" onClick={onCerrar}>Listo</Button>
        </div>
      ) : (
        <form onSubmit={guardar} noValidate className="space-y-3.5">
          <Input etiqueta="Nombre completo" value={f.nombre} onChange={campo('nombre')} error={errores.nombre} autoComplete="off" />
          <Input etiqueta="Correo" type="email" value={f.email} onChange={campo('email')} error={errores.email} autoComplete="off" />
          <div className="grid grid-cols-2 gap-3">
            <Input etiqueta="DNI (opcional)" inputMode="numeric" maxLength={8} value={f.dni} onChange={(e) => setF({ ...f, dni: e.target.value.replace(/\D/g, '') })} error={errores.dni} />
            <Input etiqueta="Celular (opcional)" inputMode="tel" maxLength={11} value={f.telefono} onChange={campo('telefono')} error={errores.telefono} />
          </div>
          {!inicial && <p className="text-xs text-suave">Se genera una clave temporal que la clienta cambia al ingresar.</p>}
          {error && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
          <Button type="submit" className="w-full" cargando={guardando}>{inicial ? 'Guardar cambios' : 'Crear clienta'}</Button>
        </form>
      )}
    </Dialog>
  );
}

/** Abre la cámara, lee el QR de la clienta y devuelve su ficha. */
export function DialogoQrClienta({ abierto, onCerrar, onFicha }: { abierto: boolean; onCerrar: () => void; onFicha: (f: FichaClienta) => void }) {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [buscando, setBuscando] = useState(false);
  const ocupado = useRef(false);
  const salida = useRef({ onFicha, onCerrar });
  useEffect(() => { salida.current = { onFicha, onCerrar }; });

  useEffect(() => { if (!abierto) { setToken(''); setError(''); } }, [abierto]);

  const buscar = useCallback(async (texto: string) => {
    const limpio = texto.trim();
    if (!limpio || ocupado.current) return;
    ocupado.current = true; setBuscando(true); setError('');
    try {
      const ficha = await gestion.fichaPorQr(limpio);
      salida.current.onFicha(ficha);
      salida.current.onCerrar();
    } catch (e) {
      setError((e as Error).message);
      setTimeout(() => { ocupado.current = false; }, 1500);
      setBuscando(false);
      return;
    }
    ocupado.current = false; setBuscando(false);
  }, []);
  const alLeer = useCallback((t: string) => { setToken(t); void buscar(t); }, [buscar]);

  return (
    <Dialog abierto={abierto} onCerrar={onCerrar} titulo="Escanear QR de la clienta">
      <div className="space-y-4">
        {abierto && <Escaner alLeer={alLeer} />}
        <form onSubmit={(e) => { e.preventDefault(); void buscar(token); }} className="space-y-3">
          <Input etiqueta="O pega el código del QR" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
          {error && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
          <Button type="submit" className="w-full" cargando={buscando} disabled={!token.trim()}>Buscar clienta</Button>
        </form>
      </div>
    </Dialog>
  );
}
