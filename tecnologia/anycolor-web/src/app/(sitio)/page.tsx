import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Inicio } from '@/components/sitio/inicio';

// Si existe public/hero/modelo.png, el hero la usa como figura central
export default function Pagina() {
  const hayModelo = existsSync(join(process.cwd(), 'public', 'hero', 'modelo.png'));
  return <Inicio hayModelo={hayModelo} />;
}
