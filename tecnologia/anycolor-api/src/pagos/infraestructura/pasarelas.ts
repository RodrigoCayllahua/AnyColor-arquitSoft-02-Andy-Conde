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

type ErrorMP = {
  message?: string;
  cause?: { code?: string | number; description?: string }[];
} | null;

/** Mensaje claro para la clienta a partir del error 4xx de Mercado Pago (nunca incluye la tarjeta). */
export function motivoErrorMP(error: ErrorMP): string {
  const causa = error?.cause?.[0];
  const codigo = String(causa?.code ?? '');
  const texto =
    `${causa?.description ?? ''} ${error?.message ?? ''}`.toLowerCase();
  const sufijo = codigo ? ` (código ${codigo})` : '';
  if (codigo === '2034' || codigo === '4390' || texto.includes('invalid users'))
    return `Mercado Pago no acepta este correo como pagador en la cuenta de prueba${sufijo}. Configura MP_CORREO_PAGADOR con el correo de un comprador de prueba.`;
  if (
    ['2006', '3003', '2062'].includes(codigo) ||
    texto.includes('card token') ||
    texto.includes('card_token')
  )
    return `Mercado Pago no reconoce la tarjeta${sufijo}. Revisa que la Public Key y el Access Token sean de la misma aplicación, recarga la página e inténtalo de nuevo.`;
  if (codigo === '2067' || texto.includes('identification'))
    return `El número de documento no es válido${sufijo}. Para DNI usa 8 dígitos.`;
  if (texto.includes('payer'))
    return `Mercado Pago rechazó los datos del pagador${sufijo}: ${causa?.description ?? error?.message ?? ''}`.trim();
  const detalle = causa?.description ?? error?.message;
  return `Mercado Pago no aceptó los datos de la tarjeta${sufijo}${detalle ? `: ${detalle}` : ''}. Revísalos e inténtalo de nuevo.`;
}

/** Motivo legible de un pago rechazado (status_detail de Mercado Pago). */
export function motivoRechazoMP(detalle?: string): string | undefined {
  if (!detalle) return undefined;
  const motivos: Record<string, string> = {
    cc_rejected_bad_filled_card_number: 'Revisa el número de la tarjeta.',
    cc_rejected_bad_filled_date: 'Revisa la fecha de vencimiento.',
    cc_rejected_bad_filled_security_code:
      'Revisa el código de seguridad (CVV).',
    cc_rejected_bad_filled_other: 'Revisa los datos de la tarjeta.',
    cc_rejected_insufficient_amount: 'La tarjeta no tiene fondos suficientes.',
    cc_rejected_call_for_authorize: 'Debes autorizar el pago con tu banco.',
    cc_rejected_card_disabled: 'La tarjeta está desactivada.',
    cc_rejected_duplicated_payment:
      'Ya hiciste un pago por ese monto. Usa otra tarjeta o espera unos minutos.',
    cc_rejected_high_risk:
      'Mercado Pago lo rechazó por prevención de fraude. En pruebas usa el titular APRO y una cuenta con correo de comprador de prueba.',
    cc_rejected_max_attempts:
      'Llegaste al límite de intentos. Usa otra tarjeta.',
    cc_rejected_other_reason:
      'El emisor de la tarjeta rechazó el pago (en pruebas, el titular debe ser APRO).',
  };
  return `${motivos[detalle] ?? 'Mercado Pago rechazó el pago.'} (${detalle})`;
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
      const error = (await r.json().catch(() => null)) as ErrorMP;
      const causas = (error?.cause ?? [])
        .map((c) => `${c.code ?? ''} ${c.description ?? ''}`.trim())
        .join('; ');
      new Logger('MercadoPago').warn(
        `${r.status} en ${ruta.split('?')[0]}: ${error?.message ?? 'sin detalle'}${causas ? ` (${causas})` : ''}`,
      );
      // Datos de tarjeta inválidos (token vencido, documento mal escrito...): error de la clienta,
      // con el motivo y el código de Mercado Pago para poder corregirlo
      if (ruta === '/v1/payments' && r.status >= 400 && r.status < 500)
        throw new ReglaNegocioError(motivoErrorMP(error));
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
  /**
   * correoPagador (MP_CORREO_PAGADOR, opcional): con una cuenta vendedora de PRUEBA, Mercado Pago
   * rechaza pagadores con correos de cuentas reales; aquí va el correo de un comprador de prueba.
   */
  constructor(
    token: string,
    urlWeb: string,
    urlApiPublica?: string,
    private readonly correoPagador?: string,
  ) {
    super(token, urlWeb, urlApiPublica);
  }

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
            email: this.correoPagador || datos.correo,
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
    const estado = estadoMP(pago.status);
    if (estado !== 'aprobado')
      new Logger('MercadoPago').warn(
        `Pago ${pago.id} ${pago.status}: ${pago.status_detail ?? 'sin detalle'}`,
      );
    const motivo =
      estado === 'rechazado' ? motivoRechazoMP(pago.status_detail) : undefined;
    return {
      pagoId: pago.external_reference ?? datos.pagoId,
      estado,
      idProveedor: String(pago.id),
      monto: Number(pago.transaction_amount),
      ...(motivo ? { motivo } : {}),
    };
  }
}
