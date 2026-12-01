// =============================================================
// PRUEBAS e2e · Reservas con varios servicios, tiempo real (SSE), extras y catálogo.
// Requisito: docker compose up -d y npm run db:iniciar.
// =============================================================
import type { AddressInfo } from 'node:net';
import http from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type Redis from 'ioredis';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configurarApp } from '../src/compartido/configurar-app';
import { REDIS } from '../src/compartido/redis.module';

process.env.LIMITE_REGISTRO = '1000';
process.env.LIMITE_LOGIN = '1000';
process.env.LIMITE_BLOQUEOS = '1000';

const CORTE = '44444444-1111-4111-8111-000000000001';
const CEPILLADO = '44444444-1111-4111-8111-000000000002';
const MANICURE = '44444444-1111-4111-8111-000000000006'; // oferta 45
const QUERATINA = '44444444-1111-4111-8111-000000000005'; // 180 min
const ESTHER = '33333333-1111-4111-8111-000000000004';
const CLAVE = 'AnyColor2026';
// Fecha futura en Lima que nunca cae domingo (ese día el salón cierra a las 17:00)
const dentroDe = (dias: number): string => {
  const d = new Date(Date.now() + dias * 86_400_000).toLocaleDateString(
    'en-CA',
    { timeZone: 'America/Lima' },
  );
  return new Date(`${d}T12:00:00-05:00`).getUTCDay() === 0
    ? dentroDe(dias + 1)
    : d;
};

interface EventoSse {
  tipo: string;
  estado?: string;
  estilistaId?: string;
  inicio?: string;
  sedeId?: string;
  fecha?: string;
}

describe('Reservas v2 (e2e)', () => {
  let app: NestExpressApplication;
  let api: ReturnType<typeof request>;
  let pool: Pool;
  let puerto: number;
  const fecha = dentroDe(320 + Math.floor(Math.random() * 300));
  const sello = Date.now();

  const login = async (email: string) =>
    (await api.post('/api/v1/auth/login').send({ email, clave: CLAVE })).body
      .token as string;
  const clienta = async (i: number) =>
    (
      await api.post('/api/v1/auth/registro').send({
        nombre: `Clienta V2 ${i}`,
        email: `v2-${sello}-${i}@correo.com`,
        clave: CLAVE,
      })
    ).body.token as string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  /** Abre el canal SSE y junta los eventos que llegan. */
  const escuchar = (query = '') => {
    const eventos: { evento: EventoSse; en: number }[] = [];
    let cerrar!: () => void;
    const listo = new Promise<{
      status: number;
      cabeceras: http.IncomingHttpHeaders;
    }>((resolver) => {
      const req = http.get(
        `http://127.0.0.1:${puerto}/api/v1/tiempo-real${query}`,
        (res) => {
          res.setEncoding('utf8');
          res.on('data', (trozo: string) => {
            for (const linea of trozo.split('\n'))
              if (linea.startsWith('data: '))
                eventos.push({
                  evento: JSON.parse(linea.slice(6)) as EventoSse,
                  en: Date.now(),
                });
          });
          resolver({ status: res.statusCode ?? 0, cabeceras: res.headers });
        },
      );
      cerrar = () => req.destroy();
      req.on('error', () => undefined);
    });
    return { eventos, listo, cerrar: () => cerrar() };
  };
  const esperar = async (cond: () => boolean, ms = 3000) => {
    const limite = Date.now() + ms;
    while (!cond() && Date.now() < limite)
      await new Promise((r) => setTimeout(r, 20));
    return cond();
  };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configurarApp(app);
    await app.listen(0);
    puerto = (app.getHttpServer().address() as AddressInfo).port;
    api = request(app.getHttpServer());
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const redis = app.get<Redis>(REDIS);
    for (const patron of ['limite:*', 'login:fallos:*']) {
      const claves = await redis.keys(patron);
      if (claves.length) await redis.del(...claves);
    }
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  it('varios servicios: 15 clientas piden el mismo turno → solo 1 bloquea y confirma; un turno que se cruza también es rechazado', async () => {
    const tokens = await Promise.all(
      Array.from({ length: 15 }, (_, i) => clienta(i)),
    );
    // Corte (30) + Cepillado (45) = 75 min → 10:00 a 11:15
    const pedido = {
      servicioIds: [CORTE, CEPILLADO],
      estilistaId: ESTHER,
      inicio: `${fecha}T10:00:00-05:00`,
    };
    const resp = await Promise.all(
      tokens.map((t) =>
        api.post('/api/v1/citas/bloqueos').set(auth(t)).send(pedido),
      ),
    );
    expect(resp.filter((r) => r.status === 201)).toHaveLength(1);
    expect(resp.filter((r) => r.status === 409)).toHaveLength(14);
    const g = resp.findIndex((r) => r.status === 201);
    expect(
      new Date(resp[g].body.fin).getTime() -
        new Date(resp[g].body.inicio).getTime(),
    ).toBe(75 * 60_000);

    // Otra clienta pide un servicio a las 11:00: el rango 10:00-11:15 ocupa ese turno → 409
    const otra = tokens[(g + 1) % 15];
    await api
      .post('/api/v1/citas/bloqueos')
      .set(auth(otra))
      .send({
        servicioId: CORTE,
        estilistaId: ESTHER,
        inicio: `${fecha}T11:00:00-05:00`,
      })
      .expect(409);

    // Retomar al refrescar y confirmar
    const mio = await api
      .get('/api/v1/citas/bloqueos/mio')
      .set(auth(tokens[g]))
      .expect(200);
    expect(mio.body.servicioIds).toEqual([CORTE, CEPILLADO]);
    expect(mio.body.estilistaId).toBe(ESTHER);
    const cita = await api
      .post('/api/v1/citas')
      .set(auth(tokens[g]))
      .send(pedido)
      .expect(201);
    expect(cita.body.total).toBe(70);
    await api.post('/api/v1/citas').set(auth(otra)).send(pedido).expect(409);

    // Guardia final: PostgreSQL rechaza una cita cruzada con el rango total
    const { rows } = await pool.query('SELECT * FROM citas WHERE id = $1', [
      cita.body.id,
    ]);
    await expect(
      pool.query(
        `INSERT INTO citas (id, sede_id, cliente_id, estilista_id, sillon_id, servicio_id, inicio, fin, estado)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, 'confirmada')`,
        [
          rows[0].sede_id,
          rows[0].cliente_id,
          rows[0].estilista_id,
          rows[0].sillon_id,
          CORTE,
          new Date(rows[0].fin.getTime() - 5 * 60_000),
          new Date(rows[0].fin.getTime() + 25 * 60_000),
        ],
      ),
    ).rejects.toMatchObject({ code: '23P01' });
    const items = await pool.query(
      'SELECT estado_pago FROM cita_servicios WHERE cita_id = $1',
      [cita.body.id],
    );
    expect(items.rowCount).toBe(2);
  });

  it('disponibilidad por varios servicios; más de 180 min o más de 4 servicios → 400', async () => {
    const r = await api
      .get(
        `/api/v1/citas/disponibilidad?servicioIds=${CORTE},${CEPILLADO}&estilistaId=${ESTHER}&fecha=${fecha}`,
      )
      .expect(200);
    expect(r.body.duracionMin).toBe(75);
    expect(r.body.turnos[0].inicio).toBe(`${fecha}T15:00:00.000Z`);
    expect(r.body.turnos[0].estado).toBe('ocupado'); // la cita de las 10:00 del test anterior
    expect(r.body.turnos[1].estado).toBe('ocupado'); // 11:00 cae dentro de 10:00-11:15
    expect(r.body.turnos[2].estado).toBe('libre');
    await api
      .get(
        `/api/v1/citas/disponibilidad?servicioIds=${QUERATINA},${CORTE}&estilistaId=${ESTHER}&fecha=${fecha}`,
      )
      .expect(400);
    await api
      .post('/api/v1/citas/bloqueos')
      .set(auth(await clienta(900)))
      .send({
        servicioIds: [CORTE, CEPILLADO, MANICURE, QUERATINA, CORTE],
        estilistaId: ESTHER,
        inicio: `${fecha}T14:00:00-05:00`,
      })
      .expect(400);
  });

  it('tiempo real: el evento llega en menos de 1 s, sin datos personales, y liberar avisa "libre"', async () => {
    const sse = escuchar(`?estilistaId=${ESTHER}&fecha=${fecha}`);
    const cab = await sse.listo;
    expect(cab.status).toBe(200);
    expect(cab.cabeceras['content-type']).toContain('text/event-stream');
    expect(cab.cabeceras['x-accel-buffering']).toBe('no');
    const sinFiltro = escuchar(
      '?estilistaId=33333333-1111-4111-8111-000000000005',
    );
    await sinFiltro.listo;

    const token = await clienta(901);
    const antes = Date.now();
    await api
      .post('/api/v1/citas/bloqueos')
      .set(auth(token))
      .send({
        servicioId: CORTE,
        estilistaId: ESTHER,
        inicio: `${fecha}T16:00:00-05:00`,
      })
      .expect(201);
    expect(
      await esperar(() =>
        sse.eventos.some((e) => e.evento.estado === 'en_proceso'),
      ),
    ).toBe(true);
    const ev = sse.eventos.find((e) => e.evento.estado === 'en_proceso')!;
    expect(ev.en - antes).toBeLessThan(1000);
    expect(ev.evento).toEqual({
      tipo: 'turno',
      estilistaId: ESTHER,
      fecha,
      inicio: `${fecha}T21:00:00.000Z`,
      estado: 'en_proceso',
    });

    await api.delete('/api/v1/citas/bloqueos/mio').set(auth(token)).expect(200);
    expect(
      await esperar(() => sse.eventos.some((e) => e.evento.estado === 'libre')),
    ).toBe(true);
    const nulo = await api
      .get('/api/v1/citas/bloqueos/mio')
      .set(auth(token))
      .expect(200);
    expect(nulo.body).toBeNull();
    // otra estilista: el filtro del servidor no le envía nada de Esther
    expect(sinFiltro.eventos).toHaveLength(0);
    sse.cerrar();
    sinFiltro.cerrar();
  });

  it('extras: la estilista agrega un servicio por cobrar, la agenda lo muestra y un cruce da 409', async () => {
    const token = await clienta(902);
    const base = {
      servicioIds: [MANICURE],
      estilistaId: ESTHER,
      inicio: `${fecha}T12:00:00-05:00`,
    };
    await api
      .post('/api/v1/citas/bloqueos')
      .set(auth(token))
      .send(base)
      .expect(201);
    const cita = (
      await api.post('/api/v1/citas').set(auth(token)).send(base).expect(201)
    ).body;
    // siguiente cita pegada: 13:00-14:00
    const t2 = await clienta(903);
    const sig = {
      servicioIds: [MANICURE],
      estilistaId: ESTHER,
      inicio: `${fecha}T13:00:00-05:00`,
    };
    await api
      .post('/api/v1/citas/bloqueos')
      .set(auth(t2))
      .send(sig)
      .expect(201);
    await api.post('/api/v1/citas').set(auth(t2)).send(sig).expect(201);

    const esther = await login('esther@anycolor.pe');
    const anita = await login('anita@anycolor.pe');
    const maria = await login('maria@anycolor.pe'); // otra estilista
    await api
      .post(`/api/v1/citas/${cita.id}/servicios`)
      .set(auth(maria))
      .send({ servicioId: CORTE })
      .expect(403);
    // 12:00-13:00 + 30 min se cruza con la cita de las 13:00
    await api
      .post(`/api/v1/citas/${cita.id}/servicios`)
      .set(auth(esther))
      .send({ servicioId: CORTE })
      .expect(409);

    // Se cancela la siguiente y ya cabe
    const citaSig = (
      await pool.query(
        `SELECT id FROM citas WHERE cliente_id = (SELECT id FROM usuarios WHERE email = $1) AND estado <> 'cancelada'`,
        [`v2-${sello}-903@correo.com`],
      )
    ).rows[0].id as string;
    await api
      .patch(`/api/v1/citas/${citaSig}/estado`)
      .set(auth(esther))
      .send({ accion: 'cancelar' })
      .expect(200);
    const sse = escuchar(`?estilistaId=${ESTHER}&fecha=${fecha}`);
    await sse.listo;
    const extra = await api
      .post(`/api/v1/citas/${cita.id}/servicios`)
      .set(auth(esther))
      .send({ servicioId: CORTE })
      .expect(201);
    expect(extra.body.item.estadoPago).toBe('por_cobrar');
    expect(extra.body.porCobrar).toBe(85); // oferta Manicure 45 (por cobrar hasta el pago) + Corte 40
    expect(
      await esperar(() => sse.eventos.some((e) => e.evento.tipo === 'agenda')),
    ).toBe(true);
    sse.cerrar();

    const agenda = await api
      .get(`/api/v1/citas/agenda?fecha=${fecha}`)
      .set(auth(anita))
      .expect(200);
    const c = (
      agenda.body as {
        id: string;
        servicios: unknown[];
        estadoAgenda: string;
        fin: string;
        porCobrar: number;
      }[]
    ).find((x) => x.id === cita.id)!;
    expect(c.servicios).toHaveLength(2);
    expect(c.estadoAgenda).toBe('pendiente'); // aún sin pago online
    expect(new Date(c.fin).toISOString()).toBe(`${fecha}T18:30:00.000Z`);

    // Pago online: solo lo reservado (45); el extra sigue por cobrar
    const pago = await api
      .post('/api/v1/pagos')
      .set(auth(token))
      .send({ citaId: cita.id })
      .expect(201);
    expect(pago.body.monto).toBe(45);
    await api
      .post(`/api/v1/pagos/simulado/${pago.body.pagoId}`)
      .set(auth(token))
      .send({ resultado: 'aprobado' })
      .expect(200);
    const agenda2 = await api
      .get(`/api/v1/citas/agenda?fecha=${fecha}`)
      .set(auth(anita))
      .expect(200);
    const c2 = (
      agenda2.body as {
        id: string;
        estadoAgenda: string;
        porCobrar: number;
        adelanto: number;
      }[]
    ).find((x) => x.id === cita.id)!;
    expect(c2.estadoAgenda).toBe('espera_por_cobrar');
    expect(c2.porCobrar).toBe(40);
    expect(c2.adelanto).toBe(45);

    // Quitar el extra devuelve el tiempo; lo reservado no se puede quitar
    await api
      .delete(`/api/v1/citas/${cita.id}/servicios/${extra.body.item.id}`)
      .set(auth(esther))
      .expect(200);
    const reservado = (
      await pool.query(
        `SELECT id FROM cita_servicios WHERE cita_id = $1 AND origen = 'reserva'`,
        [cita.id],
      )
    ).rows[0].id as string;
    await api
      .delete(`/api/v1/citas/${cita.id}/servicios/${reservado}`)
      .set(auth(esther))
      .expect(400);
    const mias = await api
      .get('/api/v1/citas/mias')
      .set(auth(token))
      .expect(200);
    expect(mias.body[0].servicios).toHaveLength(1);
    expect(mias.body[0].estadoAgenda).toBe('pagado_adelantado');
  });

  it('catálogo: solo el SUPER_ADMIN crea, edita, da de baja y asigna estilistas', async () => {
    const anita = await login('anita@anycolor.pe');
    const ana = await login('ana@correo.com');
    const nuevo = {
      nombre: `Prueba ${sello}`,
      categoria: 'Prueba',
      precio: 50,
      duracionMin: 45,
    };
    await api
      .post('/api/v1/catalogo/servicios')
      .set(auth(ana))
      .send(nuevo)
      .expect(403);
    const creado = await api
      .post('/api/v1/catalogo/servicios')
      .set(auth(anita))
      .send(nuevo)
      .expect(201);
    const id = creado.body.id as string;
    await api.get('/api/v1/catalogo/servicios').expect(200); // llena la caché
    await api
      .patch(`/api/v1/catalogo/servicios/${id}`)
      .set(auth(anita))
      .send({ precioOferta: 60 })
      .expect(400);
    const editado = await api
      .patch(`/api/v1/catalogo/servicios/${id}`)
      .set(auth(anita))
      .send({ precioOferta: 40, destacado: true })
      .expect(200);
    expect(editado.body.precioOferta).toBe(40);
    const lista = await api.get('/api/v1/catalogo/servicios').expect(200);
    expect((lista.body as { id: string }[]).some((s) => s.id === id)).toBe(
      true,
    ); // caché invalidada
    const est = await api
      .put(`/api/v1/catalogo/servicios/${id}/estilistas`)
      .set(auth(anita))
      .send({ estilistaIds: [ESTHER] })
      .expect(200);
    expect(est.body.estilistaIds).toEqual([ESTHER]);
    await api
      .put(`/api/v1/catalogo/servicios/${id}/estilistas`)
      .set(auth(anita))
      .send({ estilistaIds: [CORTE] })
      .expect(400);
    await api
      .delete(`/api/v1/catalogo/servicios/${id}`)
      .set(auth(anita))
      .expect(200);
    const tras = await api.get('/api/v1/catalogo/servicios').expect(200);
    expect((tras.body as { id: string }[]).some((s) => s.id === id)).toBe(
      false,
    );
  });
});
