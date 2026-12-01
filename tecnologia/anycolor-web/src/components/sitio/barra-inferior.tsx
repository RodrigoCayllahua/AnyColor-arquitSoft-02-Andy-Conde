'use client';
// Barra inferior en móvil: navegación de vidrio para quien ya ingresó y botón "Reservar" para visitantes.
import { CalendarCheck, CalendarDays, Home, LayoutDashboard, LogOut, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { NavVidrio, type ItemNav } from '@/components/ui/nav-vidrio';
import { cerrarSesion } from '@/lib/sesion';
import { useSesion } from '@/lib/usar-sesion';

export function BarraInferior() {
  const { sesion, listo } = useSesion();
  const ruta = usePathname();
  const router = useRouter();
  if (!listo) return null;

  const salir = () => { cerrarSesion(); router.push('/'); };

  if (!sesion) {
    if (ruta === '/reservar') return null;
    return (
      <div className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex items-center gap-2 rounded-full border border-white/12 bg-[#081530]/70 p-1.5 shadow-[0_12px_40px_rgb(0_0_0/0.45)] backdrop-blur-xl md:hidden">
        <Link href="/ingresar" className="presiona flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-texto">
          <UserRound className="size-4" aria-hidden />Ingresar
        </Link>
        <Link href="/reservar" className="presiona flex h-11 flex-1 items-center justify-center gap-2 rounded-full boton-brillo bg-boton text-sm font-semibold text-sobre-boton">
          <CalendarCheck className="size-4" aria-hidden />Reservar cita
        </Link>
      </div>
    );
  }

  const items: ItemNav[] = sesion.usuario.rol === 'CLIENTE'
    ? [
      { clave: 'inicio', texto: 'Inicio', icono: Home, href: '/', activo: ruta === '/' },
      { clave: 'reservar', texto: 'Reservar', icono: CalendarCheck, href: '/reservar', activo: ruta === '/reservar' },
      { clave: 'citas', texto: 'Mis citas', icono: CalendarDays, href: '/mis-citas', activo: ruta === '/mis-citas' },
      { clave: 'perfil', texto: 'Perfil', icono: UserRound, href: '/mi-perfil', activo: ruta === '/mi-perfil' },
      { clave: 'salir', texto: 'Salir', icono: LogOut, onClick: salir },
    ]
    : [
      { clave: 'inicio', texto: 'Inicio', icono: Home, href: '/', activo: ruta === '/' },
      { clave: 'gestion', texto: 'Gestión', icono: LayoutDashboard, href: '/gestion' },
      { clave: 'salir', texto: 'Salir', icono: LogOut, onClick: salir },
    ];
  return <NavVidrio items={items} etiqueta="Navegación móvil" />;
}
