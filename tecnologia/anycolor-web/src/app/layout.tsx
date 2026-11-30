import type { Metadata } from 'next';
import { Fraunces, Geist } from 'next/font/google';
import { ToastProvider } from '@/components/ui/toast';
import './globals.css';

// Geist para la interfaz (más nítida en tamaños pequeños) y Fraunces para los titulares
const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap' });

export const metadata: Metadata = {
  title: 'AnyColor Salón',
  description: 'Reserva tu cita en AnyColor Salón: coloración, corte, uñas y más en Santiago de Surco, San Borja y Miraflores, Lima.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${geist.variable} ${fraunces.variable}`}>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
