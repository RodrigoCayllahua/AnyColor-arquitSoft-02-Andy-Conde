import type { MetadataRoute } from 'next';

// Permite instalar la web como app en el celular ("Agregar a pantalla de inicio")
// y sirve de base para empaquetarla como APK con PWABuilder.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'AnyColor Salón',
    short_name: 'AnyColor',
    description: 'Reserva tu cita en AnyColor Salón.',
    start_url: '/reservar',
    display: 'standalone',
    background_color: '#06142b',
    theme_color: '#0f1b33',
    lang: 'es-PE',
    icons: [{ src: '/logo-anycolor.png', sizes: '360x360', type: 'image/png', purpose: 'any' }],
  };
}
