// =============================================================
// Prueba de carga ligera contra PRODUCCIÓN (Render + Neon + Redis).
// Las pruebas pesadas (2 000 usuarios) se hacen en local con Docker; aquí solo se mide
// la latencia real desde Internet sin pasar el límite de 300 peticiones/min por IP.
// Ejecutar: k6 run -e BASE=https://anycolor-api.onrender.com/api/v1 produccion-ligera.js
// (o desde GitHub > Actions > "Prueba de carga en producción")
// =============================================================
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE || 'https://anycolor-api.onrender.com/api/v1';
const RUTAS = ['/catalogo/sedes', '/catalogo/servicios', '/catalogo/productos'];

export const options = {
  stages: [
    { duration: '20s', target: 4 },
    { duration: '1m', target: 4 }, // ~4 peticiones por segundo sostenidas
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800'], // desde Internet, con la API ya despierta
  },
};

// Despierta la API antes de medir (el plan gratis la apaga tras 15 min sin uso)
export function setup() {
  http.get(`${BASE}/catalogo/sedes`, { timeout: '120s' });
}

export default function () {
  const r = http.get(
    `${BASE}${RUTAS[Math.floor(Math.random() * RUTAS.length)]}`,
  );
  check(r, {
    'respuesta 200': (x) => x.status === 200,
    'trae caché HTTP': (x) =>
      (x.headers['Cache-Control'] || '').includes('s-maxage'),
  });
  sleep(1);
}
