// =============================================================
// INFRAESTRUCTURA · Adapters de pasarela de pago
// - PasarelaSimulada: sandbox propio, sin cuenta externa (para clase y pruebas).
// - PasarelaMercadoPago: Checkout Pro de Mercado Pago con credenciales de PRUEBA.
// - PasarelaMercadoPagoApi: Checkout API (formulario de tarjeta en nuestra web).
// =============================================================
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ReglaNegocioError } from '../../citas/dominio/errores';
import type {
  CobroTarjeta,
  EstadoPago,
  PasarelaPagos,
  ResultadoPasarela,
} from '../dominio/pago';

export class PasarelaSimulada implements PasarelaPagos {
  readonly nombre = 'simulado' as const;
  constructor(private readonly urlWeb: string) {}

  crearCobro(datos: { pagoId: string }) {
    return Promise.resolve({
      urlPago: `${this.urlWeb}/pago/simulado?pagoId=${datos.pagoId}`,
    });
  }

  // En el modo simulado el resultado lo decide la página de prueba (SimularPagoCasoUso)
  consultar(): Promise<ResultadoPasarela | null> {
    return Promise.resolve(null);
  }

  /**
   * Cobro con tarjeta simulado (para pruebas e2e sin Mercado Pago).
   * El token "rechazada" rechaza y "pendiente" deja en revisión; cualquier otro aprueba.
   */
  pagarConTarjeta(datos: CobroTarjeta): Promise<ResultadoPasarela> {
    const estado: EstadoPago =
      datos.token === 'rechazada'
        ? 'rechazado'
        : datos.token === 'pendiente'
          ? 'pendiente'
          : 'aprobado';
    return Promise.resolve({
      pagoId: datos.pagoId,
      estado,
      idProveedor: `SIM-${datos.pagoId.slice(0, 8)}`,
      monto: datos.monto,
    });
  }
}

const API_MP = 'https://api.mercadopago.com';

interface PagoMP {
  id: number;
  status: string;
  external_reference: string | null;
  transaction_amount: number;
}

const estadoMP = (status: string): EstadoPago =>
  status === 'approved'
    ? 'aprobado'
    : ['rejected', 'cancelled', 'refunded', 'charged_back'].includes(status)
      ? 'rechazado'
      : 'pendiente';

export class PasarelaMercadoPago implements PasarelaPagos {
  readonly nombre = 'mercadopago' as const;

  constructor(
    private readonly token: string, // MP_ACCESS_TOKEN (de prueba), solo desde .env
    protected readonly urlWeb: string,
    protected readonly urlApiPublica?: string,
  ) {}

  protected async pedir<T>(
    ruta: string,
    cuerpo?: unknown,
    cabeceras: Record<string, string> = {},
  ): Promise<T> {
    const r = await fetch(API_MP + ruta, {
      method: cuerpo ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        ...cabeceras,
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      // Se registra el motivo que da Mercado Pago (mensaje y códigos), nunca el token ni la tarjeta
      const error = (await r.json().catch(() => null)) as {
        message?: string;
        cause?: { code?: string | number; description?: string }[];
      } | null;
      const causas = (error?.cause ?? [])
        .map((c) => `${c.code ?? ''} ${c.description ?? ''}`.trim())
        .join('; ');
      new Logger('MercadoPago').warn(
        `${r.status} en ${ruta.split('?')[0]}: ${error?.message ?? 'sin detalle'}${causas ? ` (${causas})` : ''}`,
      );
      // Datos de tarjeta inválidos (token vencido, documento mal escrito...): error de la clienta
      if (ruta === '/v1/payments' && r.status >= 400 && r.status < 500)
        throw new ReglaNegocioError(
          'Mercado Pago no aceptó los datos de la tarjeta. Revísalos e inténtalo de nuevo.',
        );
      // Se registra el código, nunca el token
      throw new Error(
        `Mercado Pago respondió ${r.status} en ${ruta.split('?')[0]}`,
      );
    }
    return (await r.json()) as T;
  }

  async crearCobro(datos: {
    pagoId: string;
    descripcion: string;
    monto: number;
  }) {
    const vuelta = `${this.urlWeb}/pago/resultado?pagoId=${datos.pagoId}`;
    const https = this.urlWeb.startsWith('https://');
    const preferencia = await this.pedir<{
      init_point: string;
      sandbox_init_point?: string;
    }>('/checkout/preferences', {
      items: [
        {
          id: datos.pagoId,
          title: datos.descripcion,
          quantity: 1,
          unit_price: datos.monto,
          currency_id: 'PEN',
        },
      ],
      external_reference: datos.pagoId,
      back_urls: { success: vuelta, failure: vuelta, pending: vuelta },
      // Mercado Pago solo regresa automáticamente a direcciones https
      ...(https ? { auto_return: 'approved' } : {}),
      ...(this.urlApiPublica?.startsWith('https://')
        ? { notification_url: `${this.urlApiPublica}/api/v1/pagos/webhook` }
        : {}),
    });
    const urlPago = this.token.startsWith('TEST-')
      ? (preferencia.sandbox_init_point ?? preferencia.init_point)
      : preferencia.init_point;
    return { urlPago };
  }

  async consultar(datos: { pagoId?: string; idPagoProveedor?: string }) {
    let pago: PagoMP | undefined;
    if (datos.idPagoProveedor) {
      if (!/^\d+$/.test(datos.idPagoProveedor)) return null;
      pago = await this.pedir<PagoMP>(`/v1/payments/${datos.idPagoProveedor}`);
    } else if (datos.pagoId) {
      const r = await this.pedir<{ results: PagoMP[] }>(
        `/v1/payments/search?sort=date_created&criteria=desc&external_reference=${encodeURIComponent(datos.pagoId)}`,
      );
      pago = r.results[0];
    }
    if (!pago?.external_reference) return null;
    return {
      pagoId: pago.external_reference,
      estado: estadoMP(pago.status),
      idProveedor: String(pago.id),
      monto: Number(pago.transaction_amount),
    };
  }
}

/** Respuesta de Mercado Pago al crear un pago con tarjeta. */
interface PagoCreadoMP extends PagoMP {
  status_detail?: string;
}

/**
 * Checkout API de Mercado Pago: la clienta escribe su tarjeta en NUESTRA web
 * (Card Payment Brick) y el backend crea el pago en POST /v1/payments.
 * - El monto sale de la base de datos y el correo es el de la clienta en sesión.
 * - Los cobros de caja (QR) siguen usando Checkout Pro: se heredan crearCobro y consultar.
 */
export class PasarelaMercadoPagoApi extends PasarelaMercadoPago {
  urlFormularioTarjeta(pagoId: string): string {
    return `${this.urlWeb}/pago/tarjeta?pagoId=${pagoId}`;
  }

  async pagarConTarjeta(datos: CobroTarjeta): Promise<ResultadoPasarela> {
    // Misma tarjeta (token de un solo uso) = misma clave: si se reintenta, no se cobra dos veces
    const huella = createHash('sha256')
      .update(datos.token)
      .digest('hex')
      .slice(0, 16);
    let pago: PagoCreadoMP;
    try {
      pago = await this.pedir<PagoCreadoMP>(
        '/v1/payments',
        {
          transaction_amount: datos.monto,
          token: datos.token,
          description: datos.descripcion,
          installments: datos.cuotas,
          payment_method_id: datos.metodoPago,
          ...(datos.emisorId ? { issuer_id: Number(datos.emisorId) } : {}),
          payer: {
            email: datos.correo,
            identification: {
              type: datos.documento.tipo,
              number: datos.documento.numero,
            },
          },
          external_reference: datos.pagoId,
          statement_descriptor: 'ANYCOLOR SALON',
          ...(this.urlApiPublica?.startsWith('https://')
            ? {
                notification_url: `${this.urlApiPublica}/api/v1/pagos/webhook`,
              }
            : {}),
        },
        { 'X-Idempotency-Key': `${datos.pagoId}-${huella}` },
      );
    } catch (e) {
      if (e instanceof ReglaNegocioError) throw e;
      // Caída de red o de Mercado Pago: no se sabe si cobró; el webhook lo confirmará
      throw new ServiceUnavailableException(
        'No pudimos comunicarnos con Mercado Pago. Revisa Mis citas en unos minutos antes de reintentar.',
      );
    }
    return {
      pagoId: pago.external_reference ?? datos.pagoId,
      estado: estadoMP(pago.status),
      idProveedor: String(pago.id),
      monto: Number(pago.transaction_amount),
    };
  }
}
