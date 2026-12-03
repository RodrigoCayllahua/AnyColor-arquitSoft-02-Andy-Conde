import type { Metadata, Viewport } from 'next';
import { Hanken_Grotesk, Montserrat } from 'next/font/google';
import { ToastProvider } from '@/components/ui/toast';
import './globals.css';

// Tipografías del manual de marca: Hanken Grotesk para el texto y Montserrat para los titulares
const cuerpo = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-cuerpo', display: 'swap' });
const titulo = Montserrat({ subsets: ['latin'], variable: '--font-titulo', display: 'swap' });

export const metadata: Metadata = {
  title: 'AnyColor Salón',
  description: 'Reserva tu cita en AnyColor Salón: coloración, corte, uñas y más en Santiago de Surco, San Borja y Miraflores, Lima.',
};

export const viewport: Viewport = { themeColor: '#121114', colorScheme: 'dark' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${cuerpo.variable} ${titulo.variable}`}>
      <body>
        <div aria-hidden className="fondo-glass fixed inset-0 -z-10" />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
