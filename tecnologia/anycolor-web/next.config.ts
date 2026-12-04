import type { NextConfig } from "next";

// =============================================================
// Cabeceras de seguridad HTTP de la aplicación web (OWASP).
// La más importante es la CSP: el navegador solo ejecuta scripts de este mismo sitio
// y solo permite conectarse a la API. Si alguien lograra inyectar código (XSS),
// no podría enviar el token a otro servidor.
// =============================================================
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";
const origenApi = new URL(API).origin;
const desarrollo = process.env.NODE_ENV !== "production";

// Mercado Pago Checkout API (Card Payment Brick): su SDK, sus campos seguros (iframes)
// y sus servicios antifraude. Solo se permiten sus dominios oficiales.
const mercadoPago = [
  "https://sdk.mercadopago.com",
  "https://*.mercadopago.com",
  "https://*.mercadolibre.com",
  "https://*.mercadolivre.com",
  "https://*.mlstatic.com",
].join(" ");

const csp = [
  "default-src 'self'",
  // Next.js necesita scripts en línea para hidratar la página; en desarrollo también eval
  `script-src 'self' 'unsafe-inline'${desarrollo ? " 'unsafe-eval'" : ""} ${mercadoPago}`,
  `style-src 'self' 'unsafe-inline' ${mercadoPago}`,
  `img-src 'self' data: ${origenApi} ${mercadoPago}`,
  `media-src 'self' blob: ${origenApi}`,
  `font-src 'self' data: ${mercadoPago}`,
  `connect-src 'self' ${origenApi} ${mercadoPago}${desarrollo ? " ws:" : ""}`,
  `frame-src 'self' ${mercadoPago}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const cabeceras = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },                        // evita clickjacking
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
  ...(desarrollo
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  poweredByHeader: false, // no anuncia "X-Powered-By: Next.js"
  async headers() {
    return [{ source: "/:path*", headers: cabeceras }];
  },
};

export default nextConfig;
