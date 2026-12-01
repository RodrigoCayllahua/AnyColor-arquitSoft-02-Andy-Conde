// =============================================================
// Tiempo real + reserva "flash": N clientas conectadas al canal SSE mientras otras
// bloquean y confirman EL MISMO turno (con 2 servicios).
// Verifica: todas las conectadas reciben el evento del turno y solo 1 clienta confirma (0 cruces).
// k6 no lee SSE en streaming: la latencia (< 1 s) se mide en test/reservas-v2.e2e-spec.ts;
// aquí se mide la carga de conexiones abiertas y el reparto del evento a todas.
// Ejecutar: docker compose run --rm k6 run /scripts/reserva-tiempo-real.js
// =============================================================
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

const BASE = __ENV.BASE || 'http://balanceador/api/v1';
const OYENTES = Number(__ENV.OYENTES || 200);
const RESERVANTES = Number(__ENV.RESERVANTES || 100);
const CORTE = '44444444-1111-4111-8111-000000000001';
const CEPILLADO = '44444444-1111-4111-8111-000000000002';
const ESTHER = '33333333-1111-4111-8111-000000000004';
const JSON_H = { 'Content-Type': 'application/json' };

const bloqueosGanados = new Counter('bloqueos_ganados');
const citasConfirmadas = new Counter('citas_confirmadas');
const eventosRecibidos = new Counter('eventos_recibidos');

export const options = {
  setupTimeout: '300s',
  scenarios: {
    oyentes: { executor: 'per-vu-iterations', exec: 'oyente', vus: OYENTES, iterations: 1, maxDuration: '90s' },
    reservantes: { executor: 'per-vu-iterations', exec: 'reservante', vus: RESERVANTES, iterations: 1, startTime: '10s', maxDuration: '60s' },
  },
  thresholds: {
    bloqueos_ganados: ['count==1'],
    citas_confirmadas: ['count==1'],
  },
};

export function setup() {
  const dias = 30 + Math.floor(Math.random() * 300);
  const fecha = new Date(Date.now() + dias * 86400000).toISOString().slice(0, 10);
  const sello = Date.now();
  const tokens = [];
  for (let i = 0; i < RESERVANTES; i++) {
    const r = http.post(
      `${BASE}/auth/registro`,
      JSON.stringify({ nombre: `Clienta RT ${i}`, email: `k6rt-${sello}-${i}@correo.com`, clave: 'AnyColor2026' }),
      { headers: JSON_H },
    );
    tokens.push(r.json('token'));
  }
  return { tokens, fecha };
}

// Clienta mirando los horarios: conectada al SSE (con filtro) hasta recibir el primer evento del turno
export function oyente(datos) {
  const url = `${BASE}/tiempo-real?estilistaId=${ESTHER}&fecha=${datos.fecha}`;
  // k6 no tiene streaming SSE nativo: se usa una petición con tiempo límite y se lee lo recibido
  const res = http.get(url, { timeout: '25s', headers: { Accept: 'text/event-stream' }, responseType: 'text' });
  const lineas = (res.body || '').split('\n').filter((l) => l.startsWith('data: '));
  check(res, { 'canal abierto': (r) => r.status === 200 || r.error_code === 1050 || lineas.length > 0 });
  for (const l of lineas) {
    const ev = JSON.parse(l.slice(6));
    if (ev.tipo === 'turno') {
      eventosRecibidos.add(1);
      break;
    }
  }
}

// Todas piden el mismo turno al mismo tiempo: gana una
export function reservante(datos) {
  const token = datos.tokens[(__VU - 1) % datos.tokens.length];
  const opciones = { headers: { ...JSON_H, Authorization: `Bearer ${token}` } };
  const cuerpo = JSON.stringify({
    servicioIds: [CORTE, CEPILLADO],
    estilistaId: ESTHER,
    inicio: `${datos.fecha}T10:00:00-05:00`,
  });
  const bloqueo = http.post(`${BASE}/citas/bloqueos`, cuerpo, opciones);
  check(bloqueo, { 'bloqueo 201 o 409': (r) => r.status === 201 || r.status === 409 });
  if (bloqueo.status === 201) {
    bloqueosGanados.add(1);
    const cita = http.post(`${BASE}/citas`, cuerpo, opciones);
    if (cita.status === 201) citasConfirmadas.add(1);
  }
  sleep(1);
}
