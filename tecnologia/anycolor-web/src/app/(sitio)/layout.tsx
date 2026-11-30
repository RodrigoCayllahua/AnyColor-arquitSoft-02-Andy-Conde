import { MarcoSitio } from '@/components/sitio/marco-sitio';

export default function SitioLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <MarcoSitio>{children}</MarcoSitio>;
}
