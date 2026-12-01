// =============================================================
// PRUEBAS DE PUNTA A PUNTA · API real + PostgreSQL + Redis (los de docker compose).
// Requisito: `docker compose up -d` y `npm run db:iniciar`. Ejecutar: npm run test:e2e
// =============================================================
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type Redis from 'ioredis';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configurarApp } from '../src/compartido/configurar-app';
import { REDIS } from '../src/compartido/redis.module';

// Todas las pruebas salen de la misma IP: se suben los límites por IP para que no se
// estorben entre sí. El bloqueo por fuerza bruta y el límite de peticiones se prueban aparte, abajo.
process.env.LIMITE_REGISTRO = '1000';
process.env.LIMITE_LOGIN = '1000';
process.env.LIMITE_BLOQUEOS = '1000';

/** Borra los contadores de límites y de intentos fallidos guardados en Redis. */
async function limpiarContadores(redis: Redis) {
  for (const patron of ['limite:*', 'login:fallos:*']) {
    const claves = await redis.keys(patron);
    if (claves.length) await redis.del(...claves);
  }
}

const CORTE = '44444444-1111-4111-8111-000000000001';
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

describe('API AnyColor (e2e)', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let pool: Pool;
  const fecha = dentroDe(7 + Math.floor(Math.random() * 300)); // fecha libre en cada ejecución

  const login = async (email: string) =>
    (await http.post('/api/v1/auth/login').send({ email, clave: CLAVE })).body
      .token as string;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configurarApp(app); // la misma configuración de seguridad que en producción
    await app.init();
    await limpiarContadores(app.get<Redis>(REDIS));
    http = request(app.getHttpServer());
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  it('EQ-04 · seguridad: sin token 401, rol indebido 403, clave mala 401', async () => {
    await http.get('/api/v1/citas/mias').expect(401);
    const ana = await login('ana@correo.com');
    await http
      .get(`/api/v1/citas/agenda?fecha=${fecha}`)
      .set('Authorization', `Bearer ${ana}`)
      .expect(403);
    await http
      .post('/api/v1/auth/login')
      .send({ email: 'ana@correo.com', clave: 'incorrecta' })
      .expect(401);
  });

  it('valida los datos de entrada (400)', async () => {
    const ana = await login('ana@correo.com');
    await http
      .post('/api/v1/citas/bloqueos')
      .set('Authorization', `Bearer ${ana}`)
      .send({ servicioId: 'x' })
      .expect(400);
  });

  it('catálogo y disponibilidad responden con datos', async () => {
    const servicios = await http.get('/api/v1/catalogo/servicios').expect(200);
    expect(servicios.body).toHaveLength(10);
    const balayage = (
      servicios.body as {
        nombre: string;
        precio: number;
        precioOferta: number | null;
        destacado: boolean;
      }[]
    ).find((x) => x.nombre === 'Balayage color Miel')!;
    expect(balayage).toMatchObject({
      precio: 250,
      precioOferta: 220,
      destacado: true,
    });
    const sedes = await http.get('/api/v1/catalogo/sedes').expect(200);
    expect(sedes.body).toHaveLength(3);
    // la sede con datos reales (Surco) va primero
    expect(sedes.body[0]).toMatchObject({
      nombre: 'AnyColor Surco',
      distrito: 'Santiago de Surco',
    });
    expect(
      sedes.body.find((x: { nombre: string }) => x.nombre === 'AnyColor Surco'),
    ).toMatchObject({
      telefono: '991 441 340',
      mapsUrl: expect.stringContaining('maps.app.goo.gl'),
    });
    const disp = await http
      .get(
        `/api/v1/citas/disponibilidad?servicioId=${CORTE}&estilistaId=${ESTHER}&fecha=${fecha}`,
      )
      .expect(200);
    expect(disp.body.turnos.length).toBeGreaterThanOrEqual(7); // turnos en punto: 10 de lun a sáb, 7 el domingo
  });

  it('EQ-05 · consistencia: 20 clientas piden el mismo horario a la vez → solo 1 lo obtiene', async () => {
    const tokens: string[] = [];
    for (let i = 0; i < 20; i++) {
      const r = await http.post('/api/v1/auth/registro').send({
        nombre: `Clienta Prueba ${i}`,
        email: `e2e-${Date.now()}-${i}@correo.com`,
        clave: CLAVE,
      });
      tokens.push(r.body.token);
    }
    const pedido = {
      servicioId: CORTE,
      estilistaId: ESTHER,
      inicio: `${fecha}T10:00:00-05:00`,
    };
    const respuestas = await Promise.all(
      tokens.map((t) =>
        http
          .post('/api/v1/citas/bloqueos')
          .set('Authorization', `Bearer ${t}`)
          .send(pedido),
      ),
    );
    const ganadoras = respuestas.filter((r) => r.status === 201);
    expect(ganadoras).toHaveLength(1);
    expect(respuestas.filter((r) => r.status === 409)).toHaveLength(19);

    const indice = respuestas.findIndex((r) => r.status === 201);
    const confirmada = await http
      .post('/api/v1/citas')
      .set('Authorization', `Bearer ${tokens[indice]}`)
      .send(pedido)
      .expect(201);
    expect(confirmada.body.estado).toBe('confirmada');
    // la perdedora no puede confirmar
    await http
      .post('/api/v1/citas')
      .set('Authorization', `Bearer ${tokens[(indice + 1) % 20]}`)
      .send(pedido)
      .expect(409);
  });

  it('EQ-05 · guardia final: PostgreSQL rechaza una cita cruzada aunque no haya bloqueo (EXCLUDE)', async () => {
    const { rows } = await pool.query(
      `SELECT * FROM citas WHERE estilista_id = $1 AND estado <> 'cancelada' ORDER BY creado_en DESC LIMIT 1`,
      [ESTHER],
    );
    const c = rows[0];
    await expect(
      pool.query(
        `INSERT INTO citas (id, sede_id, cliente_id, estilista_id, sillon_id, servicio_id, inicio, fin, estado)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, 'confirmada')`,
        [
          c.sede_id,
          c.cliente_id,
          c.estilista_id,
          c.sillon_id,
          c.servicio_id,
          new Date(c.inicio.getTime() + 15 * 60_000),
          new Date(c.fin.getTime() + 15 * 60_000),
        ],
      ),
    ).rejects.toMatchObject({ code: '23P01' });
  });

  it('el personal ve la agenda de su sede y cambia los estados', async () => {
    const admin = await login('linda@anycolor.pe');
    const agenda = await http
      .get(`/api/v1/citas/agenda?fecha=${fecha}`)
      .set('Authorization', `Bearer ${admin}`)
      .expect(200);
    expect(agenda.body.length).toBeGreaterThanOrEqual(1);
    const esther = await login('esther@anycolor.pe');
    const id = agenda.body[0].id as string;
    await http
      .patch(`/api/v1/citas/${id}/estado`)
      .set('Authorization', `Bearer ${esther}`)
      .send({ accion: 'finalizar' })
      .expect(400);
    const r = await http
      .patch(`/api/v1/citas/${id}/estado`)
      .set('Authorization', `Bearer ${esther}`)
      .send({ accion: 'iniciar' })
      .expect(200);
    expect(r.body.estado).toBe('en_atencion');
  });

  it('OWASP · cabeceras de seguridad y sin X-Powered-By', async () => {
    const r = await http.get('/api/v1/catalogo/sedes').expect(200);
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(r.headers['strict-transport-security']).toBeDefined();
    expect(r.headers['content-security-policy']).toBeDefined();
  });

  it('OWASP · CORS solo acepta la aplicación web conocida', async () => {
    const malo = await http
      .get('/api/v1/catalogo/sedes')
      .set('Origin', 'https://sitio-malicioso.com');
    expect(malo.headers['access-control-allow-origin']).toBeUndefined();
    const bueno = await http
      .get('/api/v1/catalogo/sedes')
      .set('Origin', 'http://localhost:3000');
    expect(bueno.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
  });

  it('OWASP · los errores no revelan detalles internos y los datos se validan', async () => {
    // JSON mal formado → 400 sin stack trace
    const mal = await http
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ')
      .expect(400);
    expect(JSON.stringify(mal.body)).not.toMatch(/at |\.ts|node_modules/);
    // cuerpo gigante → 413
    await http
      .post('/api/v1/auth/login')
      .send({ email: 'a@b.com', clave: 'x'.repeat(20_000) })
      .expect(413);
    // intento de inyección SQL en el correo → 400 (no llega a la base de datos)
    await http
      .post('/api/v1/auth/login')
      .send({ email: "' OR 1=1 --", clave: 'x' })
      .expect(400);
    // HTML en el nombre → 400
    await http
      .post('/api/v1/auth/registro')
      .send({
        nombre: '<script>alert(1)</script>',
        email: `xss-${Date.now()}@correo.com`,
        clave: 'Clave2026',
      })
      .expect(400);
    // campos extra (por ejemplo intentar darse rol de administrador) → 400
    await http
      .post('/api/v1/auth/registro')
      .send({
        nombre: 'Intrusa',
        email: `rol-${Date.now()}@correo.com`,
        clave: 'Clave2026',
        rol: 'SUPER_ADMIN',
      })
      .expect(400);
    // fecha imposible → 400
    await http
      .get(
        `/api/v1/citas/disponibilidad?servicioId=${CORTE}&estilistaId=${ESTHER}&fecha=2026-13-45`,
      )
      .expect(400);
  });

  it('OWASP · un token con otro algoritmo o sin firma es rechazado', async () => {
    const sinFirma =
      Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url') +
      '.' +
      Buffer.from('{"sub":"x","rol":"SUPER_ADMIN"}').toString('base64url') +
      '.';
    await http
      .get('/api/v1/citas/agenda?fecha=2026-12-01')
      .set('Authorization', `Bearer ${sinFirma}`)
      .expect(401);
  });

  it('fuerza bruta · 5 claves incorrectas bloquean el login aunque luego sea la correcta (429)', async () => {
    const email = `fb-${Date.now()}@correo.com`;
    await http
      .post('/api/v1/auth/registro')
      .send({ nombre: 'Clienta Fuerza Bruta', email, clave: 'Clave2026' })
      .expect(201);
    for (let i = 0; i < 5; i++) {
      await http
        .post('/api/v1/auth/login')
        .send({ email, clave: 'Incorrecta1' })
        .expect(401);
    }
    const bloqueada = await http
      .post('/api/v1/auth/login')
      .send({ email, clave: 'Clave2026' })
      .expect(429);
    expect(bloqueada.body.message).toMatch(/Demasiados intentos/);
  });

  it('rate limiting · al pasar el límite de peticiones responde 429 con Retry-After', async () => {
    await limpiarContadores(app.get<Redis>(REDIS));
    process.env.LIMITE_LOGIN = '3';
    try {
      for (let i = 0; i < 3; i++) {
        await http
          .post('/api/v1/auth/login')
          .send({ email: `nadie-${i}@correo.com`, clave: 'x' })
          .expect(401);
      }
      const r = await http
        .post('/api/v1/auth/login')
        .send({ email: 'nadie-4@correo.com', clave: 'x' })
        .expect(429);
      expect(r.headers['retry-after']).toBeDefined();
    } finally {
      process.env.LIMITE_LOGIN = '1000';
      await limpiarContadores(app.get<Redis>(REDIS));
    }
  });

  it('pagos (sandbox simulado): reservar, pagar y ver la cita pagada', async () => {
    const email = `pago-${Date.now()}@correo.com`;
    const token = (
      await http
        .post('/api/v1/auth/registro')
        .send({ nombre: 'Clienta Pago', email, clave: 'Clave2026' })
        .expect(201)
    ).body.token as string;
    const pedido = {
      servicioId: CORTE,
      estilistaId: ESTHER,
      inicio: `${fecha}T16:00:00-05:00`,
    };
    const auth = { Authorization: `Bearer ${token}` };
    await http
      .post('/api/v1/citas/bloqueos')
      .set(auth)
      .send(pedido)
      .expect(201);
    const cita = await http
      .post('/api/v1/citas')
      .set(auth)
      .send(pedido)
      .expect(201);

    // otra clienta no puede pagar esta cita
    const ana = await login('ana@correo.com');
    await http
      .post('/api/v1/pagos')
      .set('Authorization', `Bearer ${ana}`)
      .send({ citaId: cita.body.id })
      .expect(403);

    const pago = await http
      .post('/api/v1/pagos')
      .set(auth)
      .send({ citaId: cita.body.id })
      .expect(201);
    expect(pago.body.monto).toBe(40);
    expect(pago.body.urlPago).toContain('/pago/simulado?pagoId=');

    const aprobado = await http
      .post(`/api/v1/pagos/simulado/${pago.body.pagoId}`)
      .set(auth)
      .send({ resultado: 'aprobado' })
      .expect(200);
    expect(aprobado.body.estado).toBe('aprobado');

    const mias = await http.get('/api/v1/citas/mias').set(auth).expect(200);
    expect(mias.body[0].pago).toBe('aprobado');
    // no se puede pagar dos veces
    await http
      .post('/api/v1/pagos')
      .set(auth)
      .send({ citaId: cita.body.id })
      .expect(400);
  });

  it('pago con tarjeta (Checkout API) con la pasarela simulada: valida, rechaza y aprueba', async () => {
    const email = `tarjeta-${Date.now()}@correo.com`;
    const token = (
      await http
        .post('/api/v1/auth/registro')
        .send({ nombre: 'Clienta Tarjeta', email, clave: 'Clave2026' })
        .expect(201)
    ).body.token as string;
    const auth = { Authorization: `Bearer ${token}` };
    const pedido = {
      servicioId: CORTE,
      estilistaId: ESTHER,
      inicio: `${fecha}T14:00:00-05:00`,
    };
    await http
      .post('/api/v1/citas/bloqueos')
      .set(auth)
      .send(pedido)
      .expect(201);
    const cita = await http
      .post('/api/v1/citas')
      .set(auth)
      .send(pedido)
      .expect(201);
    const { pagoId } = (
      await http
        .post('/api/v1/pagos')
        .set(auth)
        .send({ citaId: cita.body.id })
        .expect(201)
    ).body as { pagoId: string };
    const ruta = `/api/v1/pagos/${pagoId}/tarjeta`;
    const tarjeta = {
      token: 'tokendeprueba123',
      payment_method_id: 'master',
      issuer_id: '1234',
      installments: 1,
      identification: { type: 'DNI', number: '123456789' },
    };

    // el formulario recibe el monto de la base de datos y el correo de la sesión
    const datos = await http.get(ruta).set(auth).expect(200);
    expect(datos.body).toMatchObject({ pagoId, monto: 40, correo: email });

    // sin sesión 401; otra clienta 403
    await http.post(ruta).send(tarjeta).expect(401);
    const ana = await login('ana@correo.com');
    await http
      .post(ruta)
      .set('Authorization', `Bearer ${ana}`)
      .send(tarjeta)
      .expect(403);

    // validación: datos incompletos, token raro o un monto enviado por el cliente → 400
    await http
      .post(ruta)
      .set(auth)
      .send({ ...tarjeta, identification: undefined })
      .expect(400);
    await http
      .post(ruta)
      .set(auth)
      .send({ ...tarjeta, token: '<script>' })
      .expect(400);
    await http
      .post(ruta)
      .set(auth)
      .send({ ...tarjeta, transaction_amount: 1 })
      .expect(400);
    await http
      .post('/api/v1/pagos/no-es-uuid/tarjeta')
      .set(auth)
      .send(tarjeta)
      .expect(400);

    // rechazado (titular OTHE en Mercado Pago) y luego aprobado (APRO)
    const rechazado = await http
      .post(ruta)
      .set(auth)
      .send({ ...tarjeta, token: 'rechazada' })
      .expect(200);
    expect(rechazado.body.estado).toBe('rechazado');
    const aprobado = await http.post(ruta).set(auth).send(tarjeta).expect(200);
    expect(aprobado.body).toMatchObject({
      pagoId,
      estado: 'aprobado',
      monto: 40,
    });
    expect(aprobado.body.codigo).toMatch(/^AC-[A-Z0-9]{6}$/);

    // ya pagado: no se cobra otra vez
    await http.post(ruta).set(auth).send(tarjeta).expect(400);
    const mias = await http.get('/api/v1/citas/mias').set(auth).expect(200);
    expect(mias.body[0].pago).toBe('aprobado');
  });

  describe('gestión del salón (ventas, inventario, reportes, auditoría)', () => {
    const SHAMPOO = '55555555-1111-4111-8111-000000000001';
    const ESMALTE = '55555555-1111-4111-8111-000000000005';
    const stockDe = async (token: string, productoId: string) => {
      const r = await http
        .get('/api/v1/inventario')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      return (r.body as { productoId: string; stock: number }[]).find(
        (p) => p.productoId === productoId,
      )!.stock;
    };

    it('el cajero vende 2 productos y baja el stock; sin stock → 409; la clienta no puede vender', async () => {
      const cajero = await login('maribel@anycolor.pe');
      const auth = { Authorization: `Bearer ${cajero}` };
      const antes = await stockDe(cajero, SHAMPOO);

      const venta = await http
        .post('/api/v1/ventas')
        .set(auth)
        .send({
          metodoPago: 'efectivo',
          items: [
            { tipo: 'producto', productoId: SHAMPOO, cantidad: 2 },
            { tipo: 'producto', productoId: ESMALTE, cantidad: 1 },
          ],
        })
        .expect(201);
      expect(venta.body.total).toBe(158); // 2 x 55 + 48, con precios del servidor
      expect(venta.body.items).toHaveLength(2);
      expect(await stockDe(cajero, SHAMPOO)).toBe(antes - 2);

      // más de lo que hay: 409 y el stock queda igual (la transacción se revierte)
      await http
        .post('/api/v1/ventas')
        .set(auth)
        .send({
          metodoPago: 'yape',
          items: [
            { tipo: 'producto', productoId: ESMALTE, cantidad: 1 },
            { tipo: 'producto', productoId: SHAMPOO, cantidad: 100 },
          ],
        })
        .expect(409);
      expect(await stockDe(cajero, SHAMPOO)).toBe(antes - 2);

      const ana = await login('ana@correo.com');
      await http
        .post('/api/v1/ventas')
        .set('Authorization', `Bearer ${ana}`)
        .send({
          metodoPago: 'efectivo',
          items: [{ tipo: 'producto', productoId: SHAMPOO, cantidad: 1 }],
        })
        .expect(403);
    });

    it('la super admin vende indicando la sede (sin sedeId → 400)', async () => {
      const anita = await login('anita@anycolor.pe');
      const auth = { Authorization: `Bearer ${anita}` };
      const items = [{ tipo: 'producto', productoId: ESMALTE, cantidad: 1 }];
      await http
        .post('/api/v1/ventas')
        .set(auth)
        .send({ metodoPago: 'tarjeta', items })
        .expect(400);
      const venta = await http
        .post('/api/v1/ventas')
        .set(auth)
        .send({
          metodoPago: 'tarjeta',
          sedeId: '11111111-1111-4111-8111-000000000003',
          items,
        })
        .expect(201);
      expect(venta.body.total).toBe(48);
    });

    it('un servicio en oferta se cobra con el precio de oferta', async () => {
      const cajero = await login('maribel@anycolor.pe');
      const venta = await http
        .post('/api/v1/ventas')
        .set('Authorization', `Bearer ${cajero}`)
        .send({
          metodoPago: 'yape',
          items: [
            {
              tipo: 'servicio',
              servicioId: '44444444-1111-4111-8111-000000000004',
              cantidad: 1,
            },
          ],
        })
        .expect(201);
      expect(venta.body.total).toBe(220);
    });

    it('el dashboard responde con los números del día', async () => {
      const admin = await login('linda@anycolor.pe');
      const r = await http
        .get('/api/v1/reportes/resumen')
        .set('Authorization', `Bearer ${admin}`)
        .expect(200);
      expect(typeof r.body.citasHoy).toBe('number');
      expect(r.body.ingresos7Dias).toHaveLength(7);
      expect(r.body.citasPorEstado).toHaveProperty('en_atencion');
    });

    it('la auditoría registra la venta', async () => {
      const admin = await login('linda@anycolor.pe');
      const r = await http
        .get('/api/v1/auditoria')
        .set('Authorization', `Bearer ${admin}`)
        .expect(200);
      expect(
        (r.body as { accion: string }[]).some(
          (a) => a.accion === 'venta.crear',
        ),
      ).toBe(true);
    });
  });
});

// ---------- Contenido de la página web y CRM
describe('Contenido web y clientas (e2e)', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;

  const login = async (email: string) =>
    (await http.post('/api/v1/auth/login').send({ email, clave: CLAVE })).body
      .token as string;

  // PNG válido de 1x1 píxel
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==',
    'base64',
  );

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configurarApp(app);
    await app.init();
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /contenido es público y trae textos y medios', async () => {
    const r = await http.get('/api/v1/contenido').expect(200);
    expect(r.body.textos.heroTitulo).toBeTruthy();
    expect(r.body.medios.length).toBeGreaterThan(0);
    expect(r.body.medios[0]).toHaveProperty('portadaUrl');
    expect(Array.isArray(r.body.testimonios)).toBe(true);
  });

  it('solo el SUPER_ADMIN sube, sirve, oculta y borra medios', async () => {
    const anita = await login('anita@anycolor.pe');
    const linda = await login('linda@anycolor.pe');
    const subir = (token: string, archivo: Buffer, mime: string) =>
      http
        .post('/api/v1/contenido/medios')
        .set('Authorization', `Bearer ${token}`)
        .field('titulo', 'Prueba e2e')
        .field('categoria', 'otros')
        .attach('archivo', archivo, { filename: 'x', contentType: mime });

    await subir(linda, png, 'image/png').expect(403);
    // el contenido no coincide con el tipo declarado
    await subir(anita, Buffer.from('no soy una imagen'), 'image/png').expect(
      400,
    );

    const creado = await subir(anita, png, 'image/png').expect(201);
    const id = creado.body.id as string;

    const publico = await http.get('/api/v1/contenido').expect(200);
    const medio = (publico.body.medios as { id: string; url: string }[]).find(
      (m) => m.id === id,
    );
    expect(medio?.url).toBe(`/api/v1/contenido/medios/${id}/archivo`);

    const archivo = await http
      .get(`/api/v1/contenido/medios/${id}/archivo`)
      .expect(200);
    expect(archivo.headers['content-type']).toContain('image/png');
    expect(archivo.headers['cache-control']).toContain('max-age=86400');
    const parte = await http
      .get(`/api/v1/contenido/medios/${id}/archivo`)
      .set('Range', 'bytes=0-7')
      .expect(206);
    expect(parte.headers['content-range']).toBe(`bytes 0-7/${png.length}`);

    // se oculta: sale del público pero sigue en el panel
    await http
      .patch(`/api/v1/contenido/medios/${id}`)
      .set('Authorization', `Bearer ${anita}`)
      .send({ activo: false })
      .expect(200);
    const oculto = await http.get('/api/v1/contenido');
    expect(
      (oculto.body.medios as { id: string }[]).some((m) => m.id === id),
    ).toBe(false);
    const admin = await http
      .get('/api/v1/contenido/medios/admin')
      .set('Authorization', `Bearer ${anita}`)
      .expect(200);
    expect((admin.body as { id: string }[]).some((m) => m.id === id)).toBe(
      true,
    );

    await http
      .delete(`/api/v1/contenido/medios/${id}`)
      .set('Authorization', `Bearer ${linda}`)
      .expect(403);
    await http
      .delete(`/api/v1/contenido/medios/${id}`)
      .set('Authorization', `Bearer ${anita}`)
      .expect(200);
    await http.get(`/api/v1/contenido/medios/${id}/archivo`).expect(404);
  });

  it('acepta una subida de unos 5 MB', async () => {
    const anita = await login('anita@anycolor.pe');
    const grande = Buffer.concat([png, Buffer.alloc(5 * 1024 * 1024)]);
    const r = await http
      .post('/api/v1/contenido/medios')
      .set('Authorization', `Bearer ${anita}`)
      .field('titulo', 'Grande')
      .field('categoria', 'otros')
      .attach('archivo', grande, {
        filename: 'g.png',
        contentType: 'image/png',
      })
      .expect(201);
    await http
      .delete(`/api/v1/contenido/medios/${r.body.id}`)
      .set('Authorization', `Bearer ${anita}`)
      .expect(200);
  });

  it('el SUPER_ADMIN gestiona textos y testimonios', async () => {
    const anita = await login('anita@anycolor.pe');
    const auth = { Authorization: `Bearer ${anita}` };
    const antes = (await http.get('/api/v1/contenido')).body.textos;
    await http
      .put('/api/v1/contenido/textos')
      .set(auth)
      .send({ ...antes, heroTitulo: 'Titular de prueba' })
      .expect(200);
    expect((await http.get('/api/v1/contenido')).body.textos.heroTitulo).toBe(
      'Titular de prueba',
    );
    await http
      .put('/api/v1/contenido/textos')
      .set(auth)
      .send(antes)
      .expect(200);

    const t = await http
      .post('/api/v1/contenido/testimonios')
      .set(auth)
      .send({
        nombre: 'Clienta',
        servicio: 'Corte',
        texto: 'Muy bien',
        estrellas: 5,
      })
      .expect(201);
    await http
      .post('/api/v1/contenido/testimonios')
      .set(auth)
      .send({ nombre: 'X', servicio: 'Y', texto: 'Z', estrellas: 9 })
      .expect(400);
    expect(
      (await http.get('/api/v1/contenido')).body.testimonios.length,
    ).toBeGreaterThan(0);
    await http
      .patch(`/api/v1/contenido/testimonios/${t.body.id}`)
      .set(auth)
      .send({ activo: false })
      .expect(200);
    await http
      .delete(`/api/v1/contenido/testimonios/${t.body.id}`)
      .set(auth)
      .expect(200);
  });

  it('GET /clientas: ADMIN_SEDE y SUPER_ADMIN sí; CLIENTE no', async () => {
    const linda = await login('linda@anycolor.pe');
    const r = await http
      .get('/api/v1/clientas?q=a')
      .set('Authorization', `Bearer ${linda}`)
      .expect(200);
    expect(Array.isArray(r.body)).toBe(true);
    if (r.body.length) {
      expect(r.body[0]).toHaveProperty('totalCitas');
      expect(r.body[0]).toHaveProperty('servicioFavorito');
    }
    const anita = await login('anita@anycolor.pe');
    const ana = await login('ana@correo.com');
    await http
      .get('/api/v1/clientas')
      .set('Authorization', `Bearer ${anita}`)
      .expect(200);
    await http
      .get('/api/v1/clientas')
      .set('Authorization', `Bearer ${ana}`)
      .expect(403);
  });

  it('atención con pago adelantado: código, caja con adelanto, 409 al repetir y detalle en /citas/mias', async () => {
    const SHAMPOO = '55555555-1111-4111-8111-000000000001';
    const fecha = dentroDe(7 + Math.floor(Math.random() * 300));
    const email = `atencion-${Date.now()}@correo.com`;
    const token = (
      await http
        .post('/api/v1/auth/registro')
        .send({ nombre: 'Clienta Atención', email, clave: 'Clave2026' })
        .expect(201)
    ).body.token as string;
    const auth = { Authorization: `Bearer ${token}` };
    const otraClienta = {
      Authorization: `Bearer ${await login('ana@correo.com')}`,
    };
    const jorge = {
      Authorization: `Bearer ${await login('jorge@anycolor.pe')}`,
    };
    const pedido = {
      servicioId: CORTE,
      estilistaId: ESTHER,
      // 11:00 es válido todos los días (el domingo se cierra a las 17:00)
      inicio: `${fecha}T11:00:00-05:00`,
    };
    await http
      .post('/api/v1/citas/bloqueos')
      .set(auth)
      .send(pedido)
      .expect(201);
    const cita = await http
      .post('/api/v1/citas')
      .set(auth)
      .send(pedido)
      .expect(201);
    const pago = await http
      .post('/api/v1/pagos')
      .set(auth)
      .send({ citaId: cita.body.id })
      .expect(201);
    // antes de aprobarse no hay código
    const pendiente = await http
      .get(`/api/v1/pagos/${pago.body.pagoId}/recibo`)
      .set(auth)
      .expect(200);
    expect(pendiente.body.codigo).toBeNull();
    const aprobado = await http
      .post(`/api/v1/pagos/simulado/${pago.body.pagoId}`)
      .set(auth)
      .send({ resultado: 'aprobado' })
      .expect(200);
    const codigo = aprobado.body.codigo as string;
    expect(codigo).toMatch(/^AC-[A-HJ-NP-Z2-9]{6}$/);

    // recibo: solo la dueña
    const recibo = await http
      .get(`/api/v1/pagos/${pago.body.pagoId}/recibo`)
      .set(auth)
      .expect(200);
    expect(recibo.body).toMatchObject({
      pagoId: pago.body.pagoId,
      codigo,
      monto: 40,
      estado: 'aprobado',
      cita: {
        id: cita.body.id,
        servicio: 'Corte Dama',
        sede: 'AnyColor Surco',
      },
    });
    await http
      .get(`/api/v1/pagos/${pago.body.pagoId}/recibo`)
      .set(otraClienta)
      .expect(403);

    const mias = await http.get('/api/v1/citas/mias').set(auth).expect(200);
    expect(mias.body[0]).toMatchObject({
      pagoId: pago.body.pagoId,
      pagoCodigo: codigo,
      atencion: null,
    });

    // caja de Surco consulta el código; el admin de San Borja no puede
    const cajera = {
      Authorization: `Bearer ${await login('maribel@anycolor.pe')}`,
    };
    const consulta = await http
      .get(`/api/v1/ventas/atencion/${codigo}`)
      .set(cajera)
      .expect(200);
    expect(consulta.body).toMatchObject({
      cita: {
        id: cita.body.id,
        servicioId: CORTE,
        estado: 'confirmada',
        sede: 'AnyColor Surco',
      },
      pago: { codigo, monto: 40, estado: 'aprobado' },
      yaAtendida: false,
    });
    await http.get('/api/v1/ventas/atencion/AC-ZZZZZZ').set(cajera).expect(404);
    await http.get('/api/v1/ventas/atencion/xx').set(cajera).expect(400);
    await http.get(`/api/v1/ventas/atencion/${codigo}`).set(jorge).expect(403);
    await http.get(`/api/v1/ventas/atencion/${codigo}`).set(auth).expect(403);

    // venta con citaId: servicio (40) + producto (55); el adelanto de 40 se descuenta
    const venta = {
      citaId: cita.body.id,
      metodoPago: 'yape',
      items: [
        { tipo: 'servicio', servicioId: CORTE, cantidad: 1 },
        { tipo: 'producto', productoId: SHAMPOO, cantidad: 1 },
      ],
    };
    const v = await http
      .post('/api/v1/ventas')
      .set(cajera)
      .send(venta)
      .expect(201);
    expect(v.body).toMatchObject({ total: 95, adelanto: 40, saldo: 55 });

    // repetir: la cita ya fue atendida
    const repetida = await http
      .post('/api/v1/ventas')
      .set(cajera)
      .send(venta)
      .expect(409);
    expect(repetida.body.message).toBe('Esta cita ya fue atendida');
    expect(
      (await http.get(`/api/v1/ventas/atencion/${codigo}`).set(cajera)).body
        .yaAtendida,
    ).toBe(true);

    const despues = await http.get('/api/v1/citas/mias').set(auth).expect(200);
    expect(despues.body[0].estado).toBe('finalizada');
    expect(despues.body[0].atencion).toMatchObject({
      ventaId: v.body.id,
      total: 95,
      adelanto: 40,
      saldo: 55,
      metodoPago: 'yape',
    });
    expect(despues.body[0].atencion.items).toHaveLength(2);
    expect(despues.body[0].atencion.items[0]).toHaveProperty('precioUnitario');
  });
});
