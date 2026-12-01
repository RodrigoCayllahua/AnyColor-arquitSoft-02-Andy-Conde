// =============================================================
// PRUEBAS DE PUNTA A PUNTA · Gestión v2: personal, clientas, ventas de caja, asistencia, reportes.
// Requisito: `docker compose up -d` y `npm run db:iniciar`. Ejecutar: npm run test:e2e
// =============================================================
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configurarApp } from '../src/compartido/configurar-app';
import { REDIS } from '../src/compartido/redis.module';

process.env.LIMITE_REGISTRO = '1000';
process.env.LIMITE_LOGIN = '1000';
process.env.LIMITE_BLOQUEOS = '1000';

const CLAVE = 'AnyColor2026';
const SURCO = '11111111-1111-4111-8111-000000000001';
const SBORJA = '11111111-1111-4111-8111-000000000002';
const SILLON_SURCO = '22222222-1111-4111-8111-000000000001';
const ESTHER = '33333333-1111-4111-8111-000000000004';
const ANA = '33333333-1111-4111-8111-000000000007';
const CORTE = '44444444-1111-4111-8111-000000000001';
const CEPILLADO = '44444444-1111-4111-8111-000000000002';
const SHAMPOO = '55555555-1111-4111-8111-000000000001';

const dniAleatorio = () => String(Math.floor(1e7 + Math.random() * 9e7));
const sufijo = () => Math.random().toString(36).slice(2, 8);

describe('Gestión v2 (e2e)', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let pool: Pool;
  let linda: Record<string, string>; // ADMIN_SEDE Surco
  let jorge: Record<string, string>; // ADMIN_SEDE San Borja
  let anita: Record<string, string>; // SUPER_ADMIN
  let maribel: Record<string, string>; // CAJERO Surco
  let esther: Record<string, string>; // ESTILISTA Surco

  const token = async (email: string, clave = CLAVE) => {
    const r = await http.post('/api/v1/auth/login').send({ email, clave });
    return r.body.token as string;
  };
  const con = (t: string) => ({ Authorization: `Bearer ${t}` });
  const exp = (t: string) => {
    const p = JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString());
    return p.exp - p.iat;
  };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configurarApp(app);
    await app.init();
    const redis = app.get<Redis>(REDIS);
    for (const patron of ['limite:*', 'login:fallos:*']) {
      const claves = await redis.keys(patron);
      if (claves.length) await redis.del(...claves);
    }
    http = request(app.getHttpServer());
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    linda = con(await token('linda@anycolor.pe'));
    jorge = con(await token('jorge@anycolor.pe'));
    anita = con(await token('anita@anycolor.pe'));
    maribel = con(await token('maribel@anycolor.pe'));
    esther = con(await token('esther@anycolor.pe'));
  });

  afterAll(async () => {
    await pool.end();
    await app.close();
  });

  // ---------------------------------------------------------------- personal y auth
  describe('personal y cambio de clave', () => {
    const dni = dniAleatorio();
    const alias = `T${sufijo()}`.toUpperCase();
    let id = '';

    it('el admin de sede crea personal: email = DNI@anycolor.pe, clave inicial = DNI', async () => {
      const r = await http
        .post('/api/v1/personal')
        .set(linda)
        .send({
          alias: alias.toLowerCase(),
          nombres: 'Rosa',
          apellidos: 'Prueba Díaz',
          dni,
          rol: 'ESTILISTA',
          porcentajeComision: 30,
          horaEntrada: '10:00',
          horaSalida: '19:00',
          diaDescanso: null,
        })
        .expect(201);
      id = r.body.id;
      expect(r.body).toMatchObject({
        alias,
        email: `${dni}@anycolor.pe`,
        sedeId: SURCO,
        rol: 'ESTILISTA',
        porcentajeComisionProductos: 10,
      });
      expect(r.body).not.toHaveProperty('hash_clave');
    });

    it('DNI y alias son únicos (409) y los datos se validan (400)', async () => {
      await http
        .post('/api/v1/personal')
        .set(linda)
        .send({
          alias: `X${sufijo()}`,
          nombres: 'Otra',
          apellidos: 'Persona',
          dni,
          rol: 'CAJERO',
        })
        .expect(409);
      await http
        .post('/api/v1/personal')
        .set(linda)
        .send({
          alias,
          nombres: 'Otra',
          apellidos: 'Persona',
          dni: dniAleatorio(),
          rol: 'CAJERO',
        })
        .expect(409);
      await http
        .post('/api/v1/personal')
        .set(linda)
        .send({
          alias: 'AB',
          nombres: 'Otra',
          apellidos: 'Persona',
          dni: '123',
          rol: 'CAJERO',
        })
        .expect(400);
    });

    it('permisos: el admin de sede no crea SUPER_ADMIN ni toca otra sede; la estilista no gestiona', async () => {
      const base = { nombres: 'Zoe', apellidos: 'Admin', dni: dniAleatorio() };
      await http
        .post('/api/v1/personal')
        .set(linda)
        .send({ ...base, alias: `S${sufijo()}`, rol: 'SUPER_ADMIN' })
        .expect(403);
      await http.get(`/api/v1/personal/${id}`).set(jorge).expect(403);
      await http.get('/api/v1/personal').set(esther).expect(403);
      // el SUPER_ADMIN sí elige la sede
      const r = await http
        .post('/api/v1/personal')
        .set(anita)
        .send({ ...base, alias: `S${sufijo()}`, rol: 'CAJERO', sedeId: SBORJA })
        .expect(201);
      expect(r.body.sedeId).toBe(SBORJA);
    });

    it('primer ingreso con el DNI: debeCambiarClave; PATCH /auth/clave lo apaga', async () => {
      const login = await http
        .post('/api/v1/auth/login')
        .send({ email: `${dni}@anycolor.pe`, clave: dni })
        .expect(200);
      expect(login.body.debeCambiarClave).toBe(true);
      expect(exp(login.body.token)).toBe(8 * 3600);
      const t = con(login.body.token);

      await http
        .patch('/api/v1/auth/clave')
        .set(t)
        .send({ claveActual: 'incorrecta1', claveNueva: 'Nueva12345' })
        .expect(401);
      await http
        .patch('/api/v1/auth/clave')
        .set(t)
        .send({ claveActual: dni, claveNueva: 'corta' })
        .expect(400);
      await http
        .patch('/api/v1/auth/clave')
        .set(t)
        .send({ claveActual: dni, claveNueva: 'Nueva12345' })
        .expect(200);

      const otra = await http
        .post('/api/v1/auth/login')
        .send({ email: `${dni}@anycolor.pe`, clave: 'Nueva12345' })
        .expect(200);
      expect(otra.body.debeCambiarClave).toBe(false);
      await http
        .post('/api/v1/auth/login')
        .send({ email: `${dni}@anycolor.pe`, clave: dni })
        .expect(401);
    });

    it('el token de la clienta dura 4 días', async () => {
      const r = await http
        .post('/api/v1/auth/login')
        .send({ email: 'ana@correo.com', clave: CLAVE })
        .expect(200);
      expect(exp(r.body.token)).toBe(4 * 86400);
    });

    it('eliminar = ocultar: papelera, no puede entrar, restaurar dentro de 30 días', async () => {
      await http.delete(`/api/v1/personal/${id}`).set(linda).expect(204);
      const pap = await http
        .get('/api/v1/personal/papelera')
        .set(linda)
        .expect(200);
      expect((pap.body as { id: string }[]).some((p) => p.id === id)).toBe(
        true,
      );
      const lista = await http.get('/api/v1/personal').set(linda).expect(200);
      expect((lista.body as { id: string }[]).some((p) => p.id === id)).toBe(
        false,
      );
      await http
        .post('/api/v1/auth/login')
        .send({ email: `${dni}@anycolor.pe`, clave: 'Nueva12345' })
        .expect(401);
      // el historial no se borra: la fila sigue en la base
      const fila = await pool.query('SELECT 1 FROM usuarios WHERE id = $1', [
        id,
      ]);
      expect(fila.rowCount).toBe(1);

      const r = await http
        .post(`/api/v1/personal/${id}/restaurar`)
        .set(linda)
        .expect(201);
      expect(r.body.id).toBe(id);
      await http
        .post('/api/v1/auth/login')
        .send({ email: `${dni}@anycolor.pe`, clave: 'Nueva12345' })
        .expect(200);
    });

    it('pasados 30 días ya no aparece ni se restaura', async () => {
      await http.delete(`/api/v1/personal/${id}`).set(linda).expect(204);
      await pool.query(
        `UPDATE usuarios SET eliminado_en = now() - interval '31 days' WHERE id = $1`,
        [id],
      );
      const pap = await http
        .get('/api/v1/personal/papelera')
        .set(linda)
        .expect(200);
      expect((pap.body as { id: string }[]).some((p) => p.id === id)).toBe(
        false,
      );
      await http
        .post(`/api/v1/personal/${id}/restaurar`)
        .set(linda)
        .expect(404);
    });

    it('los alias de la semilla existen', async () => {
      const r = await http.get('/api/v1/personal').set(anita).expect(200);
      const alias = (r.body as { alias: string | null }[]).map((p) => p.alias);
      for (const a of [
        'ANITA',
        'LINDA',
        'JORGE',
        'MARIA',
        'ESTHER',
        'ISABEL',
        'MARIBEL',
      ])
        expect(alias).toContain(a);
    });
  });

  // ---------------------------------------------------------------- clientas
  describe('clientas, puntos y QR', () => {
    const email = `clienta.${sufijo()}@correo.com`;
    let id = '';

    it('la cajera crea una clienta con bono de 200 puntos y clave temporal', async () => {
      const r = await http
        .post('/api/v1/clientas')
        .set(maribel)
        .send({
          nombre: 'Clienta De Prueba',
          email,
          dni: dniAleatorio(),
          telefono: '987654321',
        })
        .expect(201);
      id = r.body.id;
      expect(r.body.puntos).toBe(200);
      expect(r.body.claveTemporal).toMatch(/^(?=.*[A-Za-z])(?=.*\d).{10}$/);

      const login = await http
        .post('/api/v1/auth/login')
        .send({ email, clave: r.body.claveTemporal })
        .expect(200);
      expect(login.body.debeCambiarClave).toBe(true);
    });

    it('correo duplicado: 409; la estilista no puede crear', async () => {
      await http
        .post('/api/v1/clientas')
        .set(maribel)
        .send({ nombre: 'Otra Clienta', email })
        .expect(409);
      await http
        .post('/api/v1/clientas')
        .set(esther)
        .send({ nombre: 'Otra Clienta', email: 'x@correo.com' })
        .expect(403);
    });

    it('la clienta ve su QR y el personal abre su ficha con él', async () => {
      const claveNueva = 'ClaveNueva123';
      const temp = await http
        .post(`/api/v1/clientas/${id}/restablecer-clave`)
        .set(linda)
        .expect(201);
      const t = con(await token(email, temp.body.claveTemporal));
      await http
        .patch('/api/v1/auth/clave')
        .set(t)
        .send({ claveActual: temp.body.claveTemporal, claveNueva })
        .expect(200);

      const qr = await http.get('/api/v1/clientas/mi-qr').set(t).expect(200);
      expect(qr.body.qrToken).toHaveLength(32);
      expect(qr.body.puntos).toBe(200);
      await http.get('/api/v1/clientas/mi-qr').set(maribel).expect(403);

      const ficha = await http
        .get(`/api/v1/clientas/qr/${qr.body.qrToken}`)
        .set(maribel)
        .expect(200);
      expect(ficha.body).toMatchObject({ id, puntos: 200, puntosEnSoles: 2 });
      expect(ficha.body).toHaveProperty('ultimasCitas');
      expect(ficha.body).toHaveProperty('ultimasCompras');
      await http.get('/api/v1/clientas/qr/noexiste').set(maribel).expect(404);
      await http
        .get(`/api/v1/clientas/qr/${qr.body.qrToken}`)
        .set(t)
        .expect(403);
    });

    it('editar, eliminar a la papelera y restaurar', async () => {
      const e = await http
        .patch(`/api/v1/clientas/${id}`)
        .set(maribel)
        .send({ telefono: '999111222' })
        .expect(200);
      expect(e.body.telefono).toBe('999111222');
      await http.delete(`/api/v1/clientas/${id}`).set(maribel).expect(403);
      await http.delete(`/api/v1/clientas/${id}`).set(linda).expect(204);
      const pap = await http
        .get('/api/v1/clientas/papelera')
        .set(linda)
        .expect(200);
      expect((pap.body as { id: string }[]).some((c) => c.id === id)).toBe(
        true,
      );
      await http
        .post(`/api/v1/clientas/${id}/restaurar`)
        .set(linda)
        .expect(201);
      const mov = await http
        .get(`/api/v1/clientas/${id}/puntos`)
        .set(maribel)
        .expect(200);
      expect(mov.body[0]).toMatchObject({ tipo: 'bono', puntos: 200 });
    });
  });

  // ---------------------------------------------------------------- ventas
  describe('ventas estilo caja', () => {
    const stock = async (productoId: string) => {
      const r = await pool.query(
        'SELECT stock FROM inventario WHERE sede_id = $1 AND producto_id = $2',
        [SURCO, productoId],
      );
      return r.rows[0].stock as number;
    };

    it('pagos múltiples, descuento, propina, vuelto, vale y correlativo', async () => {
      const antes = await stock(SHAMPOO);
      const r = await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({
          items: [
            {
              tipo: 'servicio',
              servicioId: CORTE,
              cantidad: 1,
              estilistaId: ESTHER,
            },
            {
              tipo: 'producto',
              productoId: SHAMPOO,
              cantidad: 1,
              estilistaId: ESTHER,
            },
          ],
          descuento: { tipo: 'porcentaje', valor: 10 },
          propinas: [{ personalId: ESTHER, monto: 5 }],
          pagos: [
            { metodo: 'yape', monto: 50 },
            { metodo: 'efectivo', monto: 50 },
          ],
          vale: { personalId: ESTHER, monto: 20 },
          notas: 'Prueba e2e',
        })
        .expect(201);
      // 40 + 55 = 95; -9.50 de descuento; +5 de propina = 90.50; pagan 100 -> vuelto 9.50
      expect(r.body).toMatchObject({
        estado: 'finalizada',
        subtotal: 95,
        descuento: 9.5,
        propinas: 5,
        total: 90.5,
        vuelto: 9.5,
        metodoPago: 'mixto',
      });
      expect(r.body.correlativo).toMatch(/^A-\d{6}$/);
      expect(r.body.pagos).toHaveLength(2);
      expect(
        r.body.pagos.find((p: { metodo: string }) => p.metodo === 'efectivo'),
      ).toMatchObject({
        monto: 40.5,
        recibido: 50,
      });
      expect(r.body.vale).toMatchObject({ monto: 20 });
      expect(r.body.items[0]).toHaveProperty('estilista');
      expect(await stock(SHAMPOO)).toBe(antes - 1);

      const d = await http
        .get(`/api/v1/ventas/${r.body.id}`)
        .set(maribel)
        .expect(200);
      expect(d.body.correlativo).toBe(r.body.correlativo);
      await http.get(`/api/v1/ventas/${r.body.id}`).set(jorge).expect(404); // otra sede

      // anular: solo admin, con motivo; devuelve el stock
      await http
        .post(`/api/v1/ventas/${r.body.id}/anular`)
        .set(maribel)
        .send({ motivo: 'Error de cobro' })
        .expect(403);
      await http
        .post(`/api/v1/ventas/${r.body.id}/anular`)
        .set(linda)
        .send({ motivo: 'x' })
        .expect(400);
      const a = await http
        .post(`/api/v1/ventas/${r.body.id}/anular`)
        .set(linda)
        .send({ motivo: 'Error de cobro' })
        .expect(201);
      expect(a.body.estado).toBe('anulada');
      expect(a.body.anulacion.motivo).toBe('Error de cobro');
      expect(await stock(SHAMPOO)).toBe(antes);
      await http
        .post(`/api/v1/ventas/${r.body.id}/anular`)
        .set(linda)
        .send({ motivo: 'Otra vez' })
        .expect(400);
    });

    it('los pagos deben cubrir el total (400) y no mezclar formas de pago', async () => {
      const items = [{ tipo: 'servicio', servicioId: CORTE, cantidad: 1 }];
      const corto = await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({ items, pagos: [{ metodo: 'yape', monto: 10 }] })
        .expect(400);
      expect(corto.body.message).toMatch(/faltan/);
      await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({
          items,
          metodoPago: 'yape',
          pagos: [{ metodo: 'yape', monto: 40 }],
        })
        .expect(400);
      await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({ items })
        .expect(400);
      await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({ items, pagos: [{ metodo: 'tarjeta', monto: 50 }] })
        .expect(400); // la tarjeta no da vuelto
    });

    it('puntos: acumula, canjea con tope y la anulación los revierte', async () => {
      const c = await http
        .post('/api/v1/clientas')
        .set(maribel)
        .send({
          nombre: 'Clienta Puntos',
          email: `puntos.${sufijo()}@correo.com`,
        })
        .expect(201);
      const items = [
        {
          tipo: 'servicio',
          servicioId: CORTE,
          cantidad: 1,
          estilistaId: ESTHER,
        },
      ];

      // el corte (S/ 40, servicio general) permite canjear hasta el 50 %: 200 pts = S/ 2
      const exceso = await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({
          items,
          clienteId: c.body.id,
          pagos: [
            { metodo: 'puntos', monto: 3 },
            { metodo: 'efectivo', monto: 37 },
          ],
        })
        .expect(400);
      expect(exceso.body.message).toMatch(/hasta S\/ 2.00/);

      const v = await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({
          items,
          clienteId: c.body.id,
          pagos: [
            { metodo: 'puntos', monto: 2 },
            { metodo: 'efectivo', monto: 38 },
          ],
        })
        .expect(201);
      // pagó 38 de 40 en efectivo: 40 * (38/40) * 10 = 380 puntos
      expect(v.body).toMatchObject({
        puntosCanjeados: 200,
        puntosGanados: 380,
      });
      const saldo = async () =>
        (await http.get(`/api/v1/clientas/${c.body.id}`).set(maribel)).body
          .puntos as number;
      expect(await saldo()).toBe(380);

      await http
        .post(`/api/v1/ventas/${v.body.id}/anular`)
        .set(linda)
        .send({ motivo: 'Devolución total' })
        .expect(201);
      expect(await saldo()).toBe(200);
      const mov = await http
        .get(`/api/v1/clientas/${c.body.id}/puntos`)
        .set(maribel)
        .expect(200);
      expect((mov.body as { tipo: string }[]).map((m) => m.tipo)).toContain(
        'anulacion',
      );

      // sin clienta registrada no se paga con puntos
      await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({
          items,
          pagos: [
            { metodo: 'puntos', monto: 2 },
            { metodo: 'efectivo', monto: 38 },
          ],
        })
        .expect(400);
    });

    it('venta a un trabajador: no acumula puntos', async () => {
      const r = await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({
          items: [{ tipo: 'servicio', servicioId: CEPILLADO, cantidad: 1 }],
          personalClienteId: ESTHER,
          metodoPago: 'efectivo',
        })
        .expect(201);
      expect(r.body.personalCliente.nombre).toBeDefined();
      expect(r.body.puntosGanados).toBe(0);
    });

    it('venta pendiente: pago parcial, cobro con pasarela simulada y finalización', async () => {
      const v = await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({
          items: [{ tipo: 'servicio', servicioId: CEPILLADO, cantidad: 1 }],
          pendiente: true,
        })
        .expect(201);
      expect(v.body.estado).toBe('pendiente');

      const parcial = await http
        .post(`/api/v1/ventas/${v.body.id}/pagos`)
        .set(maribel)
        .send({ pagos: [{ metodo: 'yape', monto: 10 }] })
        .expect(201);
      expect(parcial.body.estado).toBe('pendiente');

      const cobro = await http
        .post(`/api/v1/ventas/${v.body.id}/cobro-pasarela`)
        .set(maribel)
        .expect(201);
      expect(cobro.body).toMatchObject({ monto: 20, estado: 'pendiente' });
      expect(cobro.body.urlPago).toContain(cobro.body.cobroId);

      await http
        .post(`/api/v1/ventas/cobros/${cobro.body.cobroId}/simular`)
        .set(maribel)
        .send({ resultado: 'aprobado' })
        .expect(201);
      // repetir no cobra dos veces
      await http
        .post(`/api/v1/ventas/cobros/${cobro.body.cobroId}/simular`)
        .set(maribel)
        .send({ resultado: 'aprobado' })
        .expect(201);
      const fin = await http
        .get(`/api/v1/ventas/${v.body.id}`)
        .set(maribel)
        .expect(200);
      expect(fin.body.estado).toBe('finalizada');
      expect(fin.body.pagos.map((p: { metodo: string }) => p.metodo)).toEqual([
        'yape',
        'mercadopago',
      ]);
      const estado = await http
        .get(`/api/v1/ventas/cobros/${cobro.body.cobroId}`)
        .set(maribel)
        .expect(200);
      expect(estado.body.estado).toBe('aprobado');
      await http
        .post(`/api/v1/ventas/${v.body.id}/cobro-pasarela`)
        .set(maribel)
        .expect(400);
    });

    it('atender una cita: carga cita_servicios, resta el adelanto y marca cobrado', async () => {
      const citaId = randomUUID();
      const inicio = new Date(
        // rango propio (no se cruza con las otras suites)
        Date.now() + (1000 + Math.floor(Math.random() * 400)) * 86_400_000,
      );
      inicio.setUTCHours(15, 0, 0, 0);
      await pool.query(
        `INSERT INTO citas (id, sede_id, cliente_id, estilista_id, sillon_id, servicio_id, inicio, fin, estado)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $7::timestamptz + interval '75 minutes', 'confirmada')`,
        [citaId, SURCO, ANA, ESTHER, SILLON_SURCO, CORTE, inicio],
      );
      await pool.query(
        `INSERT INTO cita_servicios (cita_id, servicio_id, precio, duracion_min, orden, estado_pago)
         VALUES ($1, $2, 40, 30, 1, 'adelantado'), ($1, $3, 30, 45, 2, 'por_cobrar')`,
        [citaId, CORTE, CEPILLADO],
      );
      await pool.query(
        `INSERT INTO pagos (id, cita_id, cliente_id, monto, proveedor, estado, id_proveedor, codigo)
         VALUES ($1, $2, $3, 40, 'simulado', 'aprobado', 'SIM-X', $4)`,
        [
          randomUUID(),
          citaId,
          ANA,
          `AC-${sufijo().toUpperCase().padEnd(6, 'X').slice(0, 6)}`,
        ],
      );

      // sin ítems: se cargan los de la cita; el corte ya estaba pagado (adelanto 40)
      const v = await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({ citaId, metodoPago: 'yape' })
        .expect(201);
      expect(v.body).toMatchObject({
        total: 70,
        adelanto: 40,
        saldo: 30,
        estado: 'finalizada',
      });
      expect(v.body.items).toHaveLength(2);
      expect(v.body.cliente.id).toBe(ANA);
      expect(v.body.pagos).toEqual([
        { metodo: 'yape', monto: 30, recibido: 30, referencia: null },
      ]);
      const cs = await pool.query(
        'SELECT estado_pago FROM cita_servicios WHERE cita_id = $1',
        [citaId],
      );
      expect(cs.rows.every((f) => f.estado_pago === 'cobrado')).toBe(true);
      const cita = await pool.query('SELECT estado FROM citas WHERE id = $1', [
        citaId,
      ]);
      expect(cita.rows[0].estado).toBe('finalizada');

      await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({ citaId, metodoPago: 'yape' })
        .expect(409);

      // anular libera la cita y los servicios
      await http
        .post(`/api/v1/ventas/${v.body.id}/anular`)
        .set(linda)
        .send({ motivo: 'Cobro duplicado' })
        .expect(201);
      const libre = await pool.query(
        'SELECT estado_pago FROM cita_servicios WHERE cita_id = $1',
        [citaId],
      );
      expect(libre.rows.every((f) => f.estado_pago === 'por_cobrar')).toBe(
        true,
      );
      await http
        .post('/api/v1/ventas')
        .set(maribel)
        .send({ citaId, metodoPago: 'efectivo' })
        .expect(201);
    });

    it('listado con filtros y paginación; resumen de caja', async () => {
      const hoy = new Date().toLocaleDateString('en-CA', {
        timeZone: 'America/Lima',
      });
      const pag = await http
        .get(
          `/api/v1/ventas?desde=${hoy}&hasta=${hoy}&pagina=1&limite=2&estado=finalizada`,
        )
        .set(linda)
        .expect(200);
      expect(pag.body.items.length).toBeLessThanOrEqual(2);
      expect(pag.body).toHaveProperty('total');
      expect(pag.body).toHaveProperty('totalMonto');
      expect(pag.body.items[0].estado).toBe('finalizada');

      const porMetodo = await http
        .get(`/api/v1/ventas?desde=${hoy}&hasta=${hoy}&metodo=mercadopago`)
        .set(linda)
        .expect(200);
      expect(Array.isArray(porMetodo.body)).toBe(true);
      expect(porMetodo.body.length).toBeGreaterThan(0);

      const texto = await http
        .get(`/api/v1/ventas?desde=${hoy}&hasta=${hoy}&q=A-0`)
        .set(linda)
        .expect(200);
      expect(texto.body.length).toBeGreaterThan(0);
      await http.get('/api/v1/ventas?pagina=0').set(linda).expect(400);

      const caja = await http
        .get('/api/v1/caja/resumen')
        .set(maribel)
        .expect(200);
      expect(caja.body.porMetodo).toHaveProperty('efectivo');
      expect(caja.body.ventas.finalizadas).toBeGreaterThan(0);
      expect(caja.body.vales.total).toBeGreaterThanOrEqual(0);
      await http.get('/api/v1/caja/resumen').set(esther).expect(403);
      await http.get('/api/v1/caja/resumen').set(jorge).expect(200);
    });

    it('la auditoría registra la anulación y los cobros', async () => {
      const r = await http.get('/api/v1/auditoria').set(linda).expect(200);
      const acciones = (r.body as { accion: string }[]).map((a) => a.accion);
      expect(acciones).toContain('venta.anular');
    });
  });

  // ---------------------------------------------------------------- asistencia
  describe('asistencia y horas extra', () => {
    const dni = dniAleatorio();
    let id = '';
    let propio: Record<string, string>;

    beforeAll(async () => {
      const r = await http
        .post('/api/v1/personal')
        .set(linda)
        .send({
          alias: `A${sufijo()}`,
          nombres: 'Asis',
          apellidos: 'Tente',
          dni,
          rol: 'ESTILISTA',
          horaEntrada: '10:00',
          horaSalida: '19:00',
        })
        .expect(201);
      id = r.body.id;
      propio = con(await token(`${dni}@anycolor.pe`, dni));
    });

    it('el admin corrige una jornada: tardanza de 18 min y 1.2 h extra', async () => {
      const fecha = '2026-01-14'; // miércoles
      const e = await http
        .post('/api/v1/asistencia/entrada')
        .set(linda)
        .send({ personalId: id, fecha, hora: '10:18' })
        .expect(201);
      expect(e.body).toMatchObject({
        entrada: '10:18',
        tardanzaMin: 18,
        tardanzaMayor: true,
      });
      await http
        .post('/api/v1/asistencia/entrada')
        .set(linda)
        .send({ personalId: id, fecha, hora: '10:20' })
        .expect(400);
      const s = await http
        .post('/api/v1/asistencia/salida')
        .set(linda)
        .send({ personalId: id, fecha, hora: '20:30' })
        .expect(201);
      expect(s.body).toMatchObject({
        horasProgramadas: 8,
        horasTrabajadas: 9.2,
        horasExtra: 1.2,
      });

      const lista = await http
        .get(
          `/api/v1/asistencia?desde=2026-01-01&hasta=2026-01-31&personal=${id}`,
        )
        .set(linda)
        .expect(200);
      expect(lista.body).toHaveLength(1);

      const he = await http
        .get(`/api/v1/asistencia/horas-extra?periodo=2026-01&personal=${id}`)
        .set(linda)
        .expect(200);
      expect(he.body.personas[0]).toMatchObject({
        personalId: id,
        diasAsistidos: 1,
        tardanzas: 1,
        tardanzasMayores: 1,
        horasExtra: 1.2,
        saldoHoras: 1.2,
      });
    });

    it('el trabajador marca su propia entrada; no puede marcar a otro ni usar hora manual', async () => {
      const r = await http
        .post('/api/v1/asistencia/entrada')
        .set(propio)
        .send({ hora: '03:00', fecha: '2020-01-01' }) // se ignoran: solo los admins corrigen
        .expect(201);
      expect(r.body.fecha).not.toBe('2020-01-01');
      await http
        .post('/api/v1/asistencia/entrada')
        .set(propio)
        .send({})
        .expect(400); // ya marcó
      await http
        .post('/api/v1/asistencia/salida')
        .set(esther)
        .send({ personalId: id })
        .expect(403);
      await http
        .post('/api/v1/asistencia/entrada')
        .set(jorge)
        .send({ personalId: id })
        .expect(403);
      // el propio trabajador solo ve lo suyo
      const mis = await http.get('/api/v1/asistencia').set(propio).expect(200);
      expect(
        (mis.body as { personalId: string }[]).every(
          (m) => m.personalId === id,
        ),
      ).toBe(true);
      await http.get('/api/v1/asistencia/horas-extra').set(propio).expect(403);
    });

    it('la semilla trae 2 semanas de asistencia con tardanzas y horas extra', async () => {
      const hoy = new Date().toLocaleDateString('en-CA', {
        timeZone: 'America/Lima',
      });
      const r = await http
        .get(`/api/v1/asistencia/horas-extra?periodo=${hoy.slice(0, 7)}`)
        .set(linda)
        .expect(200);
      expect(r.body.periodo).toBe(hoy.slice(0, 7));
      const lista = await http
        .get(
          `/api/v1/asistencia?desde=${new Date(Date.now() - 20 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Lima' })}&hasta=${hoy}`,
        )
        .set(linda)
        .expect(200);
      const filas = lista.body as {
        tardanzaMayor: boolean;
        horasExtra: number;
      }[];
      expect(filas.some((m) => m.tardanzaMayor)).toBe(true);
      expect(filas.some((m) => m.horasExtra > 0)).toBe(true);
    });
  });

  // ---------------------------------------------------------------- reportes
  describe('reportes', () => {
    const hoy = new Date().toLocaleDateString('en-CA', {
      timeZone: 'America/Lima',
    });
    const hace30 = new Date(Date.now() - 30 * 86_400_000).toLocaleDateString(
      'en-CA',
      {
        timeZone: 'America/Lima',
      },
    );

    it('producción por estilista con comisión', async () => {
      const r = await http
        .get(`/api/v1/reportes/produccion?desde=${hace30}&hasta=${hoy}`)
        .set(linda)
        .expect(200);
      const e = (
        r.body.personal as { personalId: string; produccion: number }[]
      ).find((p) => p.personalId === ESTHER);
      expect(e!.produccion).toBeGreaterThan(0);
      expect(r.body.totales.comision).toBeGreaterThan(0);
      expect(e).toHaveProperty('porDia');
      expect(e).toHaveProperty('porServicio');
      await http
        .get(`/api/v1/reportes/produccion?desde=${hoy}&hasta=${hace30}`)
        .set(linda)
        .expect(400);
      await http.get('/api/v1/reportes/produccion').set(esther).expect(403);
    });

    it('reporte administrativo: ingresos por método y sede, ticket promedio y tops', async () => {
      const r = await http
        .get(`/api/v1/reportes/admin?desde=${hace30}&hasta=${hoy}`)
        .set(anita)
        .expect(200);
      expect(r.body.ingresos).toBeGreaterThan(0);
      expect(r.body.ticketPromedio).toBeGreaterThan(0);
      expect(r.body.porSede.length).toBeGreaterThanOrEqual(2);
      expect(r.body.porMetodo).toHaveProperty('efectivo');
      expect(r.body.topServicios.length).toBeGreaterThan(0);
      // el admin de sede solo ve su sede
      const s = await http
        .get(`/api/v1/reportes/admin?desde=${hace30}&hasta=${hoy}`)
        .set(jorge)
        .expect(200);
      expect(
        s.body.porSede.every((x: { sedeId: string }) => x.sedeId === SBORJA),
      ).toBe(true);
    });

    it('mi reporte: la estilista ve su producción y la cajera su caja', async () => {
      const e = await http
        .get(`/api/v1/reportes/mi-reporte?desde=${hace30}&hasta=${hoy}`)
        .set(esther)
        .expect(200);
      expect(e.body.produccion.personalId).toBe(ESTHER);
      expect(e.body.produccion.produccion).toBeGreaterThan(0);
      expect(e.body.caja).toBeNull();
      expect(e.body.asistencia.diasAsistidos).toBeGreaterThan(0);

      const m = await http
        .get(`/api/v1/reportes/mi-reporte?desde=${hace30}&hasta=${hoy}`)
        .set(maribel)
        .expect(200);
      expect(m.body.caja.ventas).toBeGreaterThan(0);
      const ana = con(await token('ana@correo.com'));
      await http.get('/api/v1/reportes/mi-reporte').set(ana).expect(403);
    });
  });
});
