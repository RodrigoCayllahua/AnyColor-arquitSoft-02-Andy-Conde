import { cn } from '@/lib/cn';

export interface Columna<T> {
  clave: string;
  titulo: string;
  render: (fila: T) => React.ReactNode;
  alinear?: 'der';
  /** En móvil la columna es el título de la tarjeta, sin etiqueta. */
  principal?: boolean;
}

interface Props<T> {
  columnas: Columna<T>[];
  filas: T[];
  clave: (fila: T) => string;
}

/** Tabla en escritorio; en pantallas pequeñas cada fila pasa a ser una tarjeta. */
export function DataTable<T>({ columnas, filas, clave }: Props<T>) {
  const principal = columnas.find((c) => c.principal);
  const resto = columnas.filter((c) => !c.principal);
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-borde bg-fondo/70 text-xs uppercase tracking-wide text-suave">
              {columnas.map((c) => (
                <th key={c.clave} scope="col" className={cn('px-5 py-2.5 font-semibold', c.alinear === 'der' && 'text-right')}>{c.titulo}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={clave(f)} className="border-b border-borde last:border-0 hover:bg-fondo/60">
                {columnas.map((c) => (
                  <td key={c.clave} className={cn('px-5 py-3 align-middle', c.alinear === 'der' && 'text-right')}>{c.render(f)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-borde md:hidden">
        {filas.map((f) => (
          <li key={clave(f)} className="space-y-1.5 px-4 py-3 text-sm">
            {principal && <div className="font-semibold">{principal.render(f)}</div>}
            {resto.map((c) => (
              <div key={c.clave} className="flex items-center justify-between gap-3">
                <span className="text-xs text-suave">{c.titulo}</span>
                <span className="text-right">{c.render(f)}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}
