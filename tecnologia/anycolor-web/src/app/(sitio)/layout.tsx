import { BarraSuperior } from '@/components/sitio/barra-superior';
import { Pie } from '@/components/sitio/pie';

export default function SitioLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BarraSuperior />
      <main>{children}</main>
      <Pie />
    </>
  );
}
