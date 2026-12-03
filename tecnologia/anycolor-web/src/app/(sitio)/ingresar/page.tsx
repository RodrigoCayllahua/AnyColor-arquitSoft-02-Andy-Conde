'use client';
// Iniciar sesión o crear una cuenta de clienta: panel de vidrio dividido con un panel de bienvenida que se desliza.
import { ArrowLeft } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FondoFacetas } from '@/components/sitio/fondo-facetas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { api, pedir, type Usuario } from '@/lib/api';
import { exigirCambioClave } from '@/lib/api-gestion';
import { cn } from '@/lib/cn';
import { guardarSesion, inicioSegunRol } from '@/lib/sesion';

type Modo = 'login' | 'registro';
type Campos = { nombre: string; email: string; clave: string; telefono: string };
type Errores = Partial<Record<'nombre' | 'email' | 'clave', string>>;

function validar(modo: Modo, f: Campos): Errores {
  const e: Errores = {};
  if (modo === 'registro' && f.nombre.trim().length < 3) e.nombre = 'Escribe tu nombre completo.';
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Escribe un correo válido, por ejemplo ana@correo.com.';
  if (!f.clave) e.clave = 'Escribe tu clave.';
  else if (modo === 'registro' && !(f.clave.length >= 8 && /[A-Za-z]/.test(f.clave) && /\d/.test(f.clave))) {
    e.clave = 'Usa al menos 8 caracteres, con letras y números.';
  }
  return e;
}

interface PropsForm {
  modo: Modo; form: Campos; errores: Errores; error: string; cargando: boolean;
  cambiar: (campo: string) => (e: React.ChangeEvent<HTMLInputElement>) => void;
  enviar: (e: React.FormEvent) => void;
}

function Formulario({ modo, form, errores, error, cargando, cambiar, enviar }: PropsForm) {
  return (
    <form onSubmit={enviar} noValidate className="space-y-3.5">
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
  );
}

const TITULOS: Record<Modo, { h: string; p: string }> = {
  login: { h: 'Ingresa a tu cuenta', p: 'Reserva y revisa tus citas desde cualquier dispositivo.' },
  registro: { h: 'Crea tu cuenta', p: 'Te toma menos de un minuto.' },
};

export default function Ingresar() {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>('login');
  const [form, setForm] = useState<Campos>({ nombre: '', email: '', clave: '', telefono: '' });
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
        ? await pedir<{ token: string; usuario: Usuario; debeCambiarClave?: boolean }>('POST', '/auth/login', { email: form.email, clave: form.clave })
        : await api.registro(form.nombre, form.email, form.clave, form.telefono);
      const debeCambiar = modo === 'login' && 'debeCambiarClave' in sesion && !!sesion.debeCambiarClave;
      guardarSesion({ token: sesion.token, usuario: sesion.usuario });
      exigirCambioClave(debeCambiar);
      router.push(debeCambiar ? (sesion.usuario.rol === 'CLIENTE' ? '/mi-perfil' : '/gestion/cuenta') : inicioSegunRol(sesion.usuario.rol));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCargando(false);
    }
  }

  const comun = { form, cargando, cambiar, enviar };
  const entrada = { duration: 0.5, ease: [0.77, 0, 0.175, 1] as [number, number, number, number] };

  return (
    <MotionConfig reducedMotion="user">
      <div className="tema-glass relative flex min-h-dvh flex-col items-center justify-center px-4 py-8">
        <FondoFacetas />
        <Link href="/" className="presiona absolute left-4 top-4 z-10 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-suave hover:text-texto">
          <ArrowLeft className="size-4" aria-hidden />Volver al sitio
        </Link>

        {/* Escritorio: dos formularios y un panel de bienvenida que se desliza entre ellos */}
        <div className="vidrio relative hidden h-[34rem] w-full max-w-4xl overflow-hidden rounded-[2rem] md:block">
          <div className={cn('absolute inset-y-0 left-0 flex w-1/2 flex-col justify-center px-10 transition-opacity duration-300', modo === 'login' ? 'opacity-100' : 'pointer-events-none opacity-0')} inert={modo !== 'login'}>
            <h1 className="display font-serif text-4xl">{TITULOS.login.h}</h1>
            <p className="mb-6 mt-1 text-sm text-suave">{TITULOS.login.p}</p>
            <Formulario modo="login" errores={modo === 'login' ? errores : {}} error={modo === 'login' ? error : ''} {...comun} />
          </div>
          <div className={cn('absolute inset-y-0 right-0 flex w-1/2 flex-col justify-center px-10 transition-opacity duration-300', modo === 'registro' ? 'opacity-100' : 'pointer-events-none opacity-0')} inert={modo !== 'registro'}>
            <h2 className="display font-serif text-4xl">{TITULOS.registro.h}</h2>
            <p className="mb-5 mt-1 text-sm text-suave">{TITULOS.registro.p}</p>
            <Formulario modo="registro" errores={modo === 'registro' ? errores : {}} error={modo === 'registro' ? error : ''} {...comun} />
          </div>

          <motion.div
            animate={{ x: modo === 'login' ? '100%' : '0%' }}
            transition={entrada}
            className="absolute inset-y-0 left-0 z-10 w-1/2 overflow-hidden border-x border-white/10 bg-[#0e2247]/70 text-texto shadow-[0_0_60px_rgb(2_8_23/0.6)] backdrop-blur-2xl"
          >
            <svg aria-hidden viewBox="0 0 400 560" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full opacity-60"><polygon points="0,0 260,0 120,220" fill="#ff6f86" fillOpacity="0.07" /><polygon points="400,120 400,560 150,560" fill="#ff6f86" fillOpacity="0.06" /><polygon points="0,560 0,300 190,560" fill="#fff" fillOpacity="0.04" /></svg>
            <div className="relative flex h-full flex-col items-center justify-center px-10 text-center">
              <span className="flex size-16 items-center justify-center rounded-2xl bg-white shadow-[0_0_30px_rgb(122_167_255/0.4)]"><Image src="/logo-anycolor.png" alt="" width={72} height={72} className="size-12 rounded-lg" /></span>
              <h2 className="display mt-5 font-serif text-4xl">{modo === 'login' ? '¿Primera vez aquí?' : '¿Ya tienes cuenta?'}</h2>
              <p className="mt-3 max-w-xs text-sm text-suave">
                {modo === 'login' ? 'Crea tu cuenta y reserva tu turno en menos de un minuto.' : 'Ingresa para ver tus citas y reservar de nuevo.'}
              </p>
              <button
                type="button"
                onClick={() => elegirModo(modo === 'login' ? 'registro' : 'login')}
                className="presiona mt-7 h-11 rounded-full border border-white/30 bg-white/5 px-7 text-sm font-semibold hover:bg-white hover:text-sobre-boton"
              >
                {modo === 'login' ? 'Crear cuenta' : 'Ingresar'}
              </button>
            </div>
          </motion.div>
        </div>

        {/* Móvil: pestañas con transición */}
        <div className="vidrio relative z-10 w-full max-w-md rounded-3xl p-5 md:hidden">
          <div role="tablist" aria-label="Acceso" className="relative mb-5 grid grid-cols-2 rounded-full bg-black/30 p-1">
            {([['login', 'Ingresar'], ['registro', 'Crear cuenta']] as const).map(([clave, texto]) => (
              <button
                key={clave}
                role="tab"
                aria-selected={modo === clave}
                onClick={() => elegirModo(clave)}
                className={cn('relative z-10 rounded-full py-2.5 text-sm font-semibold transition-colors', modo === clave ? 'text-sobre-boton' : 'text-suave')}
              >
                {modo === clave && <motion.span layoutId="pestana-acceso" transition={{ type: 'spring', stiffness: 420, damping: 34 }} className="boton-brillo absolute inset-0 -z-10 rounded-full bg-boton" />}
                {texto}
              </button>
            ))}
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={modo}
              initial={{ opacity: 0, x: modo === 'login' ? -16 : 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: modo === 'login' ? 16 : -16 }}
              transition={{ duration: 0.2 }}
            >
              <h1 className="display font-serif text-3xl">{TITULOS[modo].h}</h1>
              <p className="mb-5 mt-1 text-sm text-suave">{TITULOS[modo].p}</p>
              <Formulario modo={modo} errores={errores} error={error} {...comun} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}
