// =============================================================
// EQ-03 (escalabilidad): 10 000 usuarios concurrentes.
// Cada usuario virtual se comporta como una clienta real: mira el catálogo, elige
// estilista, consulta horarios y lee la pantalla entre 15 y 25 s antes de seguir.
// Corre en GitHub Actions contra 3 copias de la API detrás de Nginx
// (.github/workflows/k6-diez-mil.yml), porque una laptop no genera 10 000 usuarios.
// =============================================================
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE || 'http://localhost:8080/api/v1';
const CORTE = '44444444-1111-4111-8111-000000000001';
const ESTHER = '33333333-1111-4111-8111-000000000004';

export const options = {
  stages: [
    { duration: '1m', target: 2000 },
    { duration: '1m', target: 5000 },
    { duration: '1m', target: 10000 },
    { duration: '3m', target: 10000 }, // meseta: 10 000 usuarios a la vez
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'], // menos de 1 % de errores
    'http_req_duration{tipo:catalogo}': ['p(95)<1000'],
    'http_req_duration{tipo:disponibilidad}': ['p(95)<3000'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'max'],
};

function fecha(dias) {
  return new Date(Date.now() + dias * 86400000).toISOString().slice(0, 10);
}

export default function () {
  const r1 = http.get(`${BASE}/catalogo/servicios`, { tags: { tipo: 'catalogo' } });
  check(r1, { 'catálogo 200': (r) => r.status === 200 });
  sleep(2 + Math.random() * 3);

  const r2 = http.get(`${BASE}/catalogo/servicios/${CORTE}/estilistas`, { tags: { tipo: 'catalogo' } });
  check(r2, { 'estilistas 200': (r) => r.status === 200 });
  sleep(2 + Math.random() * 3);

  const dia = fecha(1 + Math.floor(Math.random() * 14));
  const r3 = http.get(`${BASE}/citas/disponibilidad?servicioId=${CORTE}&estilistaId=${ESTHER}&fecha=${dia}`, {
    tags: { tipo: 'disponibilidad' },
  });
  check(r3, { 'disponibilidad 200': (r) => r.status === 200 });

  sleep(15 + Math.random() * 10); // la clienta lee la pantalla antes de volver a buscar
}
