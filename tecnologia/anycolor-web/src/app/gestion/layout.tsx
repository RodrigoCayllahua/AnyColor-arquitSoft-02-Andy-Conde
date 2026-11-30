'use client';
// Sistema de gestión: barra lateral, encabezado y control de acceso por rol.
import { ChevronsLeft, ChevronsRight, Ellipsis, LogOut, MapPin } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { GestionContexto } from '@/components/gestion/contexto';
import { MODULOS, NOMBRE_ROL } from '@/components/gestion/modulos';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { NavVidrio, type ItemNav } from '@/components/ui/nav-vidrio';
import { api, type Sede } from '@/lib/api';
import { cn } from '@/lib/cn';
import { cerrarSesion } from '@/lib/sesion';
import { useSesion } from '@/lib/usar-sesion';

function Logo({ compacto }: { compacto?: boolean }) {
  return (
    <Link href="/gestion" className="flex items-center gap-2.5" aria-label="AnyColor, inicio de gestión">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white"><Image src="/logo-anycolor.png" alt="" width={36} height={36} className="size-7 rounded-md" /></span>
      {!compacto && <span className="font-serif text-lg text-white">AnyColor</span>}
    </Link>
  );
}

export default function GestionLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { sesion, listo } = useSesion();
  const ruta = usePathname();
  const router = useRouter();
  const [colapsada, setColapsada] = useState(true);
  const [menu, setMenu] = useState(false);
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [sedeElegida, setSedeId] = useState('');
  const [hoy, setHoy] = useState('');

  const rol = sesion?.usuario.rol;
  const modulos = useMemo(() => MODULOS.filter((m) => rol && m.roles.includes(rol)), [rol]);
  const actual = MODULOS.find((m) => (m.href === '/gestion' ? ruta === m.href : ruta.startsWith(m.href)));
  const permitido = !actual || (!!rol && actual.roles.includes(rol));

  useEffect(() => {
    if (!listo) return;
    if (!sesion || sesion.usuario.rol === 'CLIENTE') router.replace('/ingresar');
    else if (!permitido) router.replace(modulos[0]?.href ?? '/ingresar');
  }, [listo, sesion, permitido, modulos, router]);

  useEffect(() => {
    api.sedes().then(setSedes).catch(() => setSedes([]));
    setHoy(new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Lima' }));
  }, []);

  if (!listo || !sesion || sesion.usuario.rol === 'CLIENTE' || !permitido) {
    return <div className="tema-glass grid min-h-dvh place-items-center text-sm text-suave" role="status"><Skeleton className="h-10 w-40" /><span className="sr-only">Cargando…</span></div>;
  }

  const esSuper = sesion.usuario.rol === 'SUPER_ADMIN';
  const sedeId = esSuper ? sedeElegida : sesion.usuario.sedeId ?? '';
  const sedeActual = sedes.find((s) => s.id === sedeId)?.nombre ?? (esSuper ? 'Todas las sedes' : 'Mi sede');

  // En móvil caben cuatro accesos: si hay más módulos, el último abre el resto
  const visibles = modulos.length > 4 ? modulos.slice(0, 3) : modulos;
  const itemsMovil: ItemNav[] = [
    ...visibles.map((m) => ({ clave: m.href, texto: m.texto, icono: m.icono, href: m.href, activo: m === actual })),
    ...(modulos.length > 4
      ? [{ clave: 'mas', texto: 'Más', icono: Ellipsis, onClick: () => setMenu(true), activo: !!actual && !visibles.includes(actual) }]
      : []),
  ];

  const salir = () => {
    cerrarSesion();
    router.push('/ingresar');
  };

  const enlaces = (alColapsar: boolean, alNavegar?: () => void) => (
    <ul className="space-y-1">
      {modulos.map((m) => {
        const activo = m === actual;
        return (
          <li key={m.href}>
            <Link
              href={m.href}
              onClick={alNavegar}
              title={alColapsar ? m.texto : undefined}
              aria-current={activo ? 'page' : undefined}
              className={cn(
                'presiona relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium',
                activo ? 'bg-white/12 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.1)] before:absolute before:-left-3 before:top-2 before:h-6 before:w-1 before:rounded-r-full before:bg-marino-600 before:shadow-[0_0_12px_#7aa7ff]' : 'text-marino-200 hover:bg-white/10 hover:text-white',
                alColapsar && 'justify-center px-0',
              )}
            >
              <m.icono className="size-5 shrink-0" aria-hidden />
              {alColapsar ? <span className="sr-only">{m.texto}</span> : m.texto}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <GestionContexto.Provider value={{ sesion, sedes, sedeId, setSedeId, esSuper }}>
      <div className="tema-glass flex min-h-dvh">
        <aside
          className={cn(
            'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-borde bg-[#06101f]/55 p-3 backdrop-blur-xl transition-[width] duration-200 ease-[var(--ease-out)] md:flex',
            colapsada ? 'w-[4.5rem]' : 'w-60',
          )}
        >
          <div className={cn('flex h-12 items-center', colapsada ? 'justify-center' : 'px-2')}><Logo compacto={colapsada} /></div>
          <nav className="mt-4 flex-1" aria-label="Módulos">{enlaces(colapsada)}</nav>
          <button
            onClick={() => setColapsada(!colapsada)}
            className={cn('flex h-10 items-center gap-3 rounded-lg px-3 text-sm text-marino-200 hover:bg-white/10 hover:text-white', colapsada && 'justify-center px-0')}
            aria-label={colapsada ? 'Expandir menú' : 'Contraer menú'}
          >
            {colapsada ? <ChevronsRight className="size-5" aria-hidden /> : <><ChevronsLeft className="size-5" aria-hidden />Contraer</>}
          </button>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-borde bg-[#06101f]/55 px-4 backdrop-blur-xl">
            <Link href="/gestion" className="flex items-center gap-2 md:hidden" aria-label="AnyColor, inicio de gestión">
              <span className="flex size-8 items-center justify-center rounded-xl bg-white"><Image src="/logo-anycolor.png" alt="" width={32} height={32} className="size-6 rounded-md" /></span>
            </Link>
            <p className="hidden text-sm text-suave first-letter:uppercase sm:block">{hoy}</p>
            <div className="ml-auto flex items-center gap-3">
              {esSuper ? (
                <label className="flex items-center gap-1.5 text-sm">
                  <MapPin className="size-4 text-suave" aria-hidden />
                  <span className="sr-only">Sede</span>
                  <select
                    value={sedeElegida}
                    onChange={(e) => setSedeId(e.target.value)}
                    className="h-9 max-w-[10rem] rounded-lg border border-borde bg-superficie px-2 text-sm"
                  >
                    <option value="">Todas las sedes</option>
                    {sedes.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                  </select>
                </label>
              ) : (
                <span className="hidden items-center gap-1.5 text-sm text-suave sm:flex"><MapPin className="size-4" aria-hidden />{sedeActual}</span>
              )}
              <div className="hidden text-right leading-tight sm:block">
                <p className="text-sm font-medium">{sesion.usuario.nombre}</p>
                <p className="text-xs text-suave">{NOMBRE_ROL[sesion.usuario.rol]}</p>
              </div>
              <button onClick={salir} className="presiona rounded-lg p-2 text-suave hover:bg-fondo hover:text-texto" aria-label="Cerrar sesión" title="Cerrar sesión">
                <LogOut className="size-5" aria-hidden />
              </button>
            </div>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-28 sm:p-6 md:pb-6">{children}</main>
        </div>
      <NavVidrio items={itemsMovil} etiqueta="Módulos" />

      <Dialog abierto={menu} onCerrar={() => setMenu(false)} titulo="AnyColor gestión" lateral>
        <nav aria-label="Módulos" className="[&_a]:text-texto [&_a:hover]:bg-fondo [&_a:hover]:text-texto [&_a[aria-current]]:bg-marino-50 [&_a[aria-current]]:text-marino-700">
          {enlaces(false, () => setMenu(false))}
        </nav>
        <p className="mt-6 border-t border-borde pt-4 text-sm text-suave">{sesion.usuario.nombre} · {NOMBRE_ROL[sesion.usuario.rol]}</p>
        <p className="text-sm text-suave">{sedeActual}</p>
      </Dialog>
      </div>
    </GestionContexto.Provider>
  );
}
