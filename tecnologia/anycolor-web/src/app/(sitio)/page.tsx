import { InicioAniversario } from '@/components/inicio/inicio-aniversario';
import type { Servicio } from '@/lib/api';

// La página se arma en el servidor de Vercel y se guarda en su CDN; el catálogo se refresca
// cada 5 minutos. Así el inicio abre al instante con ofertas y servicios aunque la API
// en Render esté "dormida" (su plan gratis la apaga tras 15 minutos sin uso).
export const revalidate = 300;

async function catalogoInicial(): Promise<Servicio[] | null> {
  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';
  try {
    const r = await fetch(`${api}/catalogo/servicios`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(8000) });
    return r.ok ? ((await r.json()) as Servicio[]) : null;
  } catch {
    return null;
  }
}

// Inicio AnyColor 10 años: tiene su propia cabecera y pie (ver MarcoSitio)
export default async function Pagina() {
  return <InicioAniversario serviciosIniciales={await catalogoInicial()} />;
}
