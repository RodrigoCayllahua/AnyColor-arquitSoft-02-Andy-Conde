import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

type Variante = 'primario' | 'reserva' | 'marino' | 'secundario' | 'fantasma' | 'peligro';
type Tamano = 'sm' | 'md' | 'lg';

const variantes: Record<Variante, string> = {
  primario: 'boton-brillo bg-boton text-sobre-boton hover:bg-boton-hover',
  // Acción principal del sitio (reservar): el contraste más alto de la página
  reserva: 'boton-reserva',
  marino: 'border border-borde bg-tinta text-texto hover:bg-tinta-2',
  secundario: 'border border-borde-fuerte bg-fondo text-texto hover:bg-hover',
  fantasma: 'text-texto hover:bg-hover',
  peligro: 'bg-error-50 text-error-700 hover:ring-1 hover:ring-error-700/40',
};
const tamanos: Record<Tamano, string> = {
  sm: 'h-8 px-3 text-sm',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
};

interface Props extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  tamano?: Tamano;
  cargando?: boolean;
}

/** Clases de botón, para reutilizarlas en enlaces. */
export function estiloBoton(variante: Variante = 'primario', tamano: Tamano = 'md', extra?: string) {
  return cn(
    'presiona inline-flex items-center justify-center gap-2 rounded-full font-semibold',
    'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
    variantes[variante], tamanos[tamano], extra,
  );
}

export function Button({ variante, tamano, cargando, className, children, disabled, type = 'button', ...resto }: Props) {
  return (
    <button type={type} disabled={disabled || cargando} className={estiloBoton(variante, tamano, className)} {...resto}>
      {cargando && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
