'use client';
// Ingreso sin salir de la reserva: al confirmar sin sesión se pide ingresar aquí mismo
// y la clienta vuelve al mismo punto, con su elección intacta.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { guardarSesion, type Sesion } from '@/lib/sesion';

type Modo = 'login' | 'registro';

export function IngresoRapido({ abierto, onCerrar, onIngreso }: { abierto: boolean; onCerrar: () => void; onIngreso: (s: Sesion) => void }) {
  const [modo, setModo] = useState<Modo>('login');
  const [f, setF] = useState({ nombre: '', email: '', clave: '', telefono: '' });
  const [errores, setErrores] = useState<Partial<Record<'nombre' | 'email' | 'clave', string>>>({});
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const cambiar = (campo: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [campo]: e.target.value });

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const nuevos: typeof errores = {};
    if (modo === 'registro' && f.nombre.trim().length < 3) nuevos.nombre = 'Escribe tu nombre completo.';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) nuevos.email = 'Escribe un correo válido, por ejemplo ana@correo.com.';
    if (!f.clave) nuevos.clave = 'Escribe tu clave.';
    else if (modo === 'registro' && !(f.clave.length >= 8 && /[A-Za-z]/.test(f.clave) && /\d/.test(f.clave))) {
      nuevos.clave = 'Usa al menos 8 caracteres, con letras y números.';
    }
    setErrores(nuevos);
    if (Object.keys(nuevos).length) return;
    setCargando(true);
    try {
      const s = modo === 'login' ? await api.login(f.email, f.clave) : await api.registro(f.nombre, f.email, f.clave, f.telefono);
      if (s.usuario.rol !== 'CLIENTE') {
        setError('Esta cuenta es del personal del salón. Para reservar, ingresa con una cuenta de clienta.');
        return;
      }
      guardarSesion(s);
      setF({ nombre: '', email: '', clave: '', telefono: '' });
      onIngreso(s);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCargando(false);
    }
  }

  return (
    <Dialog abierto={abierto} onCerrar={onCerrar} titulo="Ingresa para confirmar">
      <p className="-mt-1 mb-4 text-sm text-suave">Tu selección se mantiene. Después de ingresar guardamos tu horario 5 minutos para que confirmes.</p>
      <div role="tablist" aria-label="Acceso" className="mb-4 grid grid-cols-2 rounded-full bg-marino-100 p-1">
        {([['login', 'Ingresar'], ['registro', 'Crear cuenta']] as const).map(([clave, texto]) => (
          <button
            key={clave}
            type="button"
            role="tab"
            aria-selected={modo === clave}
            onClick={() => { setModo(clave); setErrores({}); setError(''); }}
            className={cn('presiona h-9 rounded-full text-sm font-semibold', modo === clave ? 'bg-white text-texto shadow-[0_2px_8px_rgb(15_27_51/0.1)]' : 'text-suave')}
          >
            {texto}
          </button>
        ))}
      </div>
      <form onSubmit={enviar} noValidate className="space-y-3">
        {modo === 'registro' && (
          <>
            <Input etiqueta="Nombre completo" autoComplete="name" value={f.nombre} onChange={cambiar('nombre')} error={errores.nombre} />
            <Input etiqueta="Celular (opcional)" type="tel" autoComplete="tel" inputMode="tel" value={f.telefono} onChange={cambiar('telefono')} />
          </>
        )}
        <Input etiqueta="Correo" type="email" autoComplete="email" value={f.email} onChange={cambiar('email')} error={errores.email} />
        <Input
          etiqueta="Clave"
          type="password"
          autoComplete={modo === 'login' ? 'current-password' : 'new-password'}
          value={f.clave}
          onChange={cambiar('clave')}
          error={errores.clave}
        />
        {error && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
        <Button type="submit" variante="primario" tamano="lg" className="w-full" cargando={cargando}>
          {modo === 'login' ? 'Ingresar y continuar' : 'Crear cuenta y continuar'}
        </Button>
      </form>
    </Dialog>
  );
}
