'use client';
// Barra superior del sitio de clientas: vidrio fino sobre el fondo marino.
import { CalendarDays, LogOut, Menu, UserRound } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { estiloBoton } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/cn';
import { cerrarSesion } from '@/lib/sesion';
import { useSesion } from '@/lib/usar-sesion';

/** El logo es carmesí: va sobre una placa blanca redondeada para que se lea en el fondo marino. */
export function Marca({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn('flex items-center gap-2.5', className)}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white shadow-[0_0_20px_rgb(122_167_255/0.3)]">
        <Image src="/logo-anycolor.png" alt="" width={36} height={36} priority className="size-7 rounded-md" />
      </span>
      <span className="font-serif text-lg tracking-tight text-texto">AnyColor Salón</span>
    </Link>
  );
}

export function BarraSuperior() {
  const { sesion } = useSesion();
  const ruta = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);

  const personal = !!sesion && sesion.usuario.rol !== 'CLIENTE';
  const enlaces = [
    { href: '/#destacados', texto: 'Servicios' },
    { href: '/#resultados', texto: 'Resultados' },
    { href: '/#contacto', texto: 'Sedes y contacto' },
    ...(sesion?.usuario.rol === 'CLIENTE' ? [{ href: '/mis-citas', texto: 'Mis citas' }, { href: '/mi-perfil', texto: 'Mi perfil' }] : []),
    ...(personal ? [{ href: '/gestion', texto: 'Gestión' }] : []),
  ];

  const salir = () => {
    cerrarSesion();
    setMenu(false);
    router.push('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-borde bg-[#06101f]/90">
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6" aria-label="Principal">
        <Marca />
        <ul className="ml-4 hidden items-center gap-1 md:flex">
          {enlaces.map((e) => (
            <li key={e.href}>
              <Link
                href={e.href}
                className={cn(
                  'presiona rounded-full px-3.5 py-2 text-sm font-medium text-suave hover:bg-white/8 hover:text-texto',
                  ruta === e.href && 'text-marino-700',
                )}
              >
                {e.texto}
              </Link>
            </li>
          ))}
        </ul>
        <div className="ml-auto hidden items-center gap-3 md:flex">
          {sesion ? (
            <>
              <span className="flex items-center gap-1.5 text-sm text-suave">
                <UserRound className="size-4" aria-hidden />{sesion.usuario.nombre}
              </span>
              <button onClick={salir} className={estiloBoton('fantasma', 'sm')}>Salir</button>
            </>
          ) : (
            <Link href="/ingresar" className={estiloBoton('secundario', 'md')}>Ingresar</Link>
          )}
          <Link href="/reservar" className={estiloBoton('primario', 'md')}>Reservar</Link>
        </div>
        <Link href="/reservar" className={estiloBoton('primario', 'sm', 'ml-auto md:hidden')}>Reservar</Link>
        <button
          className="-ml-3 rounded-full p-2 text-texto hover:bg-white/8 md:hidden"
          aria-label="Abrir menú"
          onClick={() => setMenu(true)}
        >
          <Menu className="size-6" aria-hidden />
        </button>
      </nav>

      <Dialog abierto={menu} onCerrar={() => setMenu(false)} titulo="Menú" lateral>
        <ul className="space-y-1">
          {enlaces.map((e) => (
            <li key={e.href}>
              <Link href={e.href} onClick={() => setMenu(false)} className="block rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-white/8">
                {e.texto}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-6 border-t border-borde pt-4">
          {sesion ? (
            <>
              <p className="mb-3 flex items-center gap-1.5 text-sm text-suave"><CalendarDays className="size-4" aria-hidden />{sesion.usuario.nombre}</p>
              <button onClick={salir} className={estiloBoton('secundario', 'md', 'w-full')}><LogOut className="size-4" aria-hidden />Salir</button>
            </>
          ) : (
            <Link href="/ingresar" onClick={() => setMenu(false)} className={estiloBoton('primario', 'md', 'w-full')}>Ingresar</Link>
          )}
        </div>
      </Dialog>
    </header>
  );
}
