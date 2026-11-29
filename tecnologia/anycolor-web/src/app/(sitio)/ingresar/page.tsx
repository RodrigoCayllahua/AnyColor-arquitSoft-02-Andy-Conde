'use client';
// Iniciar sesión o crear una cuenta de clienta.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { guardarSesion, inicioSegunRol } from '@/lib/sesion';

type Modo = 'login' | 'registro';
type Errores = Partial<Record<'nombre' | 'email' | 'clave', string>>;

function validar(modo: Modo, f: { nombre: string; email: string; clave: string }): Errores {
  const e: Errores = {};
  if (modo === 'registro' && f.nombre.trim().length < 3) e.nombre = 'Escribe tu nombre completo.';
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Escribe un correo válido, por ejemplo ana@correo.com.';
  if (!f.clave) e.clave = 'Escribe tu clave.';
  else if (modo === 'registro' && !(f.clave.length >= 8 && /[A-Za-z]/.test(f.clave) && /\d/.test(f.clave))) {
    e.clave = 'Usa al menos 8 caracteres, con letras y números.';
  }
  return e;
}

export default function Ingresar() {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>('login');
  const [form, setForm] = useState({ nombre: '', email: '', clave: '', telefono: '' });
  const [errores, setErrores] = useState<Errores>({});
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const cambiar = (campo: string) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [campo]: e.target.value });

  function elegirModo(m: Modo) {
    setModo(m);
    setErrores({});
    setError('');
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const encontrados = validar(modo, form);
    setErrores(encontrados);
    if (Object.keys(encontrados).length) return;
    setCargando(true);
    try {
      const sesion = modo === 'login'
        ? await api.login(form.email, form.clave)
        : await api.registro(form.nombre, form.email, form.clave, form.telefono);
      guardarSesion(sesion);
      router.push(inicioSegunRol(sesion.usuario.rol));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCargando(false);
    }
  }

  return (
    <section className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <h1 className="font-serif text-3xl font-semibold text-marino-800">{modo === 'login' ? 'Ingresa a tu cuenta' : 'Crea tu cuenta'}</h1>
      <p className="mt-1 text-sm text-suave">
        {modo === 'login' ? 'Reserva y revisa tus citas desde cualquier dispositivo.' : 'Te toma menos de un minuto.'}
      </p>

      <Card className="mt-6 p-5 sm:p-6">
        <div role="tablist" aria-label="Acceso" className="mb-5 grid grid-cols-2 rounded-lg bg-fondo p-1">
          {([['login', 'Ingresar'], ['registro', 'Registrarme']] as const).map(([clave, texto]) => (
            <button
              key={clave}
              role="tab"
              aria-selected={modo === clave}
              onClick={() => elegirModo(clave)}
              className={cn(
                'rounded-md py-2 text-sm font-semibold transition-colors',
                modo === clave ? 'bg-white text-marino-700 shadow-tarjeta' : 'text-suave hover:text-texto',
              )}
            >
              {texto}
            </button>
          ))}
        </div>

        <form onSubmit={enviar} noValidate className="space-y-4">
          {modo === 'registro' && (
            <>
              <Input etiqueta="Nombre completo" autoComplete="name" value={form.nombre} onChange={cambiar('nombre')} error={errores.nombre} />
              <Input etiqueta="Celular (opcional)" type="tel" autoComplete="tel" inputMode="tel" value={form.telefono} onChange={cambiar('telefono')} />
            </>
          )}
          <Input etiqueta="Correo" type="email" autoComplete="email" value={form.email} onChange={cambiar('email')} error={errores.email} />
          <Input
            etiqueta="Clave"
            type="password"
            autoComplete={modo === 'login' ? 'current-password' : 'new-password'}
            value={form.clave}
            onChange={cambiar('clave')}
            error={errores.clave}
            ayuda={modo === 'registro' ? 'Mínimo 8 caracteres, con letras y números.' : undefined}
          />
          {error && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
          <Button type="submit" variante="primario" tamano="lg" className="w-full" cargando={cargando}>
            {modo === 'login' ? 'Ingresar' : 'Crear cuenta'}
          </Button>
        </form>
      </Card>
    </section>
  );
}
