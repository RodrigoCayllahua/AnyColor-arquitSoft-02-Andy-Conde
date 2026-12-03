'use client';
// Marco del sitio público: barra, pie y WhatsApp; el ingreso se muestra a pantalla completa, sin ellos.
import { usePathname } from 'next/navigation';
import { BarraSuperior } from './barra-superior';
import { BarraInferior } from './barra-inferior';
import { Pie } from './pie';
import { ProgresoScroll } from './progreso-scroll';
import { BotonWhatsapp } from './whatsapp';

export function MarcoSitio({ children }: { children: React.ReactNode }) {
  const ruta = usePathname();
  if (ruta === '/ingresar') return <main>{children}</main>;
  // El inicio trae su propia cabecera, pie y botón de Dyro
  if (ruta === '/') return <>{children}</>;
  return (
    <>
      <ProgresoScroll />
      <BarraSuperior />
      <main>{children}</main>
      <Pie />
      <BotonWhatsapp />
      <BarraInferior />
    </>
  );
}
