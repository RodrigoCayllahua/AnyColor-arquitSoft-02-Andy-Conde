import type { Metadata, Viewport } from 'next';
import { Fraunces, Geist } from 'next/font/google';
import { ToastProvider } from '@/components/ui/toast';
import './globals.css';

// Geist para la interfaz (nítida en tamaños pequeños) y Fraunces fino para los titulares de display
const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap', axes: ['opsz'] });

export const metadata: Metadata = {
  title: 'AnyColor Salón',
  description: 'Reserva tu cita en AnyColor Salón: coloración, corte, uñas y más en Santiago de Surco, San Borja y Miraflores, Lima.',
};

export const viewport: Viewport = { themeColor: '#06101f', colorScheme: 'dark' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${geist.variable} ${fraunces.variable}`}>
      <body>
        <div aria-hidden className="fondo-glass fixed inset-0 -z-10" />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
