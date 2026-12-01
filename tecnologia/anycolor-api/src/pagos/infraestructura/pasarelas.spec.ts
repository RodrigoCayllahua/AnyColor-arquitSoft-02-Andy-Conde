// Pruebas de los adapters de pasarela con fetch simulado (no se llama a Mercado Pago de verdad).
import { ServiceUnavailableException } from '@nestjs/common';
import { ReglaNegocioError } from '../../citas/dominio/errores';
import type { CobroTarjeta } from '../dominio/pago';
import {
  PasarelaMercadoPago,
  PasarelaMercadoPagoApi,
  PasarelaSimulada,
} from './pasarelas';

const PAGO_ID = '0f8e1d2c-3b4a-4596-8778-695a4b3c2d1e';
const cobro: CobroTarjeta = {
  pagoId: PAGO_ID,
  descripcion: 'AnyColor Salón · Corte',
  monto: 40,
  correo: 'clienta@correo.com',
  token: 'tokendeprueba123',
  metodoPago: 'master',
  emisorId: '1234',
  cuotas: 1,
  documento: { tipo: 'DNI', numero: '123456789' },
};

/** Respuesta JSON falsa de fetch. */
const respuesta = (status: number, cuerpo: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(cuerpo), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );

describe('Pasarelas', () => {
  let fetchFalso: jest.SpyInstance;
  beforeEach(() => {
    fetchFalso = jest.spyOn(global, 'fetch');
  });
  afterEach(() => fetchFalso.mockRestore());

  /** Cuerpo y cabeceras de la llamada número i a fetch. */
  const llamada = (i = 0) => {
    const [url, init] = fetchFalso.mock.calls[i] as [string, RequestInit];
    return {
      url,
      metodo: init.method,
      cabeceras: init.headers as Record<string, string>,
      cuerpo: init.body ? (JSON.parse(init.body as string) as unknown) : null,
    };
  };

  describe('Mercado Pago Checkout API', () => {
    const mp = new PasarelaMercadoPagoApi(
      'APP_USR-token-secreto',
      'https://web.test',
      'https://api.test',
    );

    it('el formulario de tarjeta es una página de nuestra web', () => {
      expect(mp.urlFormularioTarjeta(PAGO_ID)).toBe(
        `https://web.test/pago/tarjeta?pagoId=${PAGO_ID}`,
      );
      expect(mp.nombre).toBe('mercadopago');
    });

    it('aprobado: crea el pago con monto, correo, referencia, aviso e idempotencia', async () => {
      fetchFalso.mockReturnValueOnce(
        respuesta(201, {
          id: 555,
          status: 'approved',
          status_detail: 'accredited',
          external_reference: PAGO_ID,
          transaction_amount: 40,
        }),
      );
      const r = await mp.pagarConTarjeta(cobro);
      expect(r).toEqual({
        pagoId: PAGO_ID,
        estado: 'aprobado',
        idProveedor: '555',
        monto: 40,
      });
      const { url, metodo, cabeceras, cuerpo } = llamada();
      expect(url).toBe('https://api.mercadopago.com/v1/payments');
      expect(metodo).toBe('POST');
      expect(cabeceras.Authorization).toBe('Bearer APP_USR-token-secreto');
      expect(cabeceras['X-Idempotency-Key']).toMatch(
        new RegExp(`^${PAGO_ID}-[0-9a-f]{16}$`),
      );
      // la clave no contiene el token de la tarjeta
      expect(cabeceras['X-Idempotency-Key']).not.toContain(cobro.token);
      expect(cuerpo).toMatchObject({
        transaction_amount: 40,
        token: cobro.token,
        installments: 1,
        payment_method_id: 'master',
        issuer_id: 1234,
        external_reference: PAGO_ID,
        notification_url: 'https://api.test/api/v1/pagos/webhook',
        payer: {
          email: 'clienta@correo.com',
          identification: { type: 'DNI', number: '123456789' },
        },
      });
    });

    it('la misma tarjeta da la misma clave de idempotencia (no cobra dos veces)', async () => {
      const ok = {
        id: 1,
        status: 'approved',
        external_reference: PAGO_ID,
        transaction_amount: 40,
      };
      fetchFalso
        .mockReturnValueOnce(respuesta(201, ok))
        .mockReturnValueOnce(respuesta(201, ok));
      await mp.pagarConTarjeta(cobro);
      await mp.pagarConTarjeta(cobro);
      expect(llamada(0).cabeceras['X-Idempotency-Key']).toBe(
        llamada(1).cabeceras['X-Idempotency-Key'],
      );
    });

    it('rechazado e in_process se traducen a rechazado y pendiente', async () => {
      fetchFalso
        .mockReturnValueOnce(
          respuesta(201, {
            id: 2,
            status: 'rejected',
            status_detail: 'cc_rejected_other_reason',
            external_reference: PAGO_ID,
            transaction_amount: 40,
          }),
        )
        .mockReturnValueOnce(
          respuesta(201, {
            id: 3,
            status: 'in_process',
            external_reference: null,
            transaction_amount: 40,
          }),
        );
      expect((await mp.pagarConTarjeta(cobro)).estado).toBe('rechazado');
      const revision = await mp.pagarConTarjeta({
        ...cobro,
        emisorId: undefined,
      });
      expect(revision).toMatchObject({ estado: 'pendiente', pagoId: PAGO_ID });
      expect(llamada(1).cuerpo).not.toHaveProperty('issuer_id');
    });

    it('datos de tarjeta inválidos (4xx): error claro para la clienta', async () => {
      fetchFalso.mockReturnValueOnce(respuesta(400, { message: 'bad' }));
      await expect(mp.pagarConTarjeta(cobro)).rejects.toThrow(
        ReglaNegocioError,
      );
    });

    it('el error 4xx muestra el motivo y el código de Mercado Pago', async () => {
      fetchFalso.mockReturnValueOnce(
        respuesta(400, {
          message: 'Invalid users involved',
          cause: [{ code: 2034, description: 'Invalid users involved' }],
        }),
      );
      await expect(mp.pagarConTarjeta(cobro)).rejects.toThrow(
        /correo como pagador.*código 2034/,
      );
      fetchFalso.mockReturnValueOnce(
        respuesta(404, {
          message: 'Card Token not found',
          cause: [{ code: 2006, description: 'Card Token not found' }],
        }),
      );
      await expect(mp.pagarConTarjeta(cobro)).rejects.toThrow(
        /Public Key y el Access Token/,
      );
    });

    it('rechazado: devuelve el motivo legible', async () => {
      fetchFalso.mockReturnValueOnce(
        respuesta(201, {
          id: 9,
          status: 'rejected',
          status_detail: 'cc_rejected_high_risk',
          external_reference: PAGO_ID,
          transaction_amount: 40,
        }),
      );
      const r = await mp.pagarConTarjeta(cobro);
      expect(r.motivo).toContain('cc_rejected_high_risk');
    });

    it('MP_CORREO_PAGADOR reemplaza el correo del pagador', async () => {
      fetchFalso.mockReturnValueOnce(
        respuesta(201, {
          id: 10,
          status: 'approved',
          external_reference: PAGO_ID,
          transaction_amount: 40,
        }),
      );
      await new PasarelaMercadoPagoApi(
        'APP_USR-x',
        'https://web.test',
        undefined,
        'test_user_123@testuser.com',
      ).pagarConTarjeta(cobro);
      expect(llamada().cuerpo).toMatchObject({
        payer: { email: 'test_user_123@testuser.com' },
      });
    });

    it('error de red o de Mercado Pago (5xx): 503 sin mostrar el token', async () => {
      fetchFalso.mockRejectedValueOnce(new TypeError('fetch failed'));
      const error = await mp.pagarConTarjeta(cobro).catch((e: Error) => e);
      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect(String((error as Error).message)).not.toContain(cobro.token);

      fetchFalso.mockReturnValueOnce(respuesta(502, {}));
      await expect(mp.pagarConTarjeta(cobro)).rejects.toThrow(
        ServiceUnavailableException,
      );
    });

    it('sin URL pública https no envía notification_url', async () => {
      fetchFalso.mockReturnValueOnce(
        respuesta(201, {
          id: 4,
          status: 'approved',
          external_reference: PAGO_ID,
          transaction_amount: 40,
        }),
      );
      await new PasarelaMercadoPagoApi(
        'APP_USR-x',
        'http://localhost:3002',
      ).pagarConTarjeta(cobro);
      expect(llamada().cuerpo).not.toHaveProperty('notification_url');
    });
  });

  describe('Mercado Pago Checkout Pro (sigue igual)', () => {
    it('crea la preferencia y usa la URL de sandbox con token TEST-', async () => {
      fetchFalso.mockReturnValueOnce(
        respuesta(201, {
          init_point: 'https://mp/real',
          sandbox_init_point: 'https://mp/sandbox',
        }),
      );
      const r = await new PasarelaMercadoPago(
        'TEST-abc',
        'https://web.test',
        'https://api.test',
      ).crearCobro({ pagoId: PAGO_ID, descripcion: 'Corte', monto: 40 });
      expect(r.urlPago).toBe('https://mp/sandbox');
      expect(llamada().cuerpo).toMatchObject({
        external_reference: PAGO_ID,
        auto_return: 'approved',
        notification_url: 'https://api.test/api/v1/pagos/webhook',
      });
    });

    it('consulta por id o por referencia y valida el id', async () => {
      const mp = new PasarelaMercadoPago('APP_USR-x', 'http://localhost');
      expect(await mp.consultar({ idPagoProveedor: 'abc' })).toBeNull();
      fetchFalso
        .mockReturnValueOnce(
          respuesta(200, {
            id: 9,
            status: 'pending',
            external_reference: PAGO_ID,
            transaction_amount: 40,
          }),
        )
        .mockReturnValueOnce(respuesta(200, { results: [] }));
      expect(await mp.consultar({ idPagoProveedor: '9' })).toMatchObject({
        estado: 'pendiente',
        idProveedor: '9',
      });
      expect(await mp.consultar({ pagoId: PAGO_ID })).toBeNull();
      expect(await mp.consultar({})).toBeNull();
    });

    it('un error de Mercado Pago al consultar no se confunde con datos de tarjeta', async () => {
      fetchFalso.mockReturnValueOnce(respuesta(404, {}));
      await expect(
        new PasarelaMercadoPago('APP_USR-x', 'http://localhost').consultar({
          idPagoProveedor: '1',
        }),
      ).rejects.toThrow('Mercado Pago respondió 404');
    });
  });

  describe('Simulada', () => {
    const sim = new PasarelaSimulada('http://localhost:3002');
    it('decide el resultado por el token y no usa formulario propio', async () => {
      expect(
        (await sim.pagarConTarjeta({ ...cobro, token: 'cualquiera' })).estado,
      ).toBe('aprobado');
      expect(
        (await sim.pagarConTarjeta({ ...cobro, token: 'rechazada' })).estado,
      ).toBe('rechazado');
      expect(
        (await sim.pagarConTarjeta({ ...cobro, token: 'pendiente' })).estado,
      ).toBe('pendiente');
      expect('urlFormularioTarjeta' in sim).toBe(false);
      expect(await sim.consultar()).toBeNull();
      expect((await sim.crearCobro({ pagoId: 'x' })).urlPago).toContain(
        '/pago/simulado?pagoId=x',
      );
    });
  });
});
