// =============================================================
// INFRAESTRUCTURA · Adapters de pasarela de pago
// - PasarelaSimulada: sandbox propio, sin cuenta externa (para clase y pruebas).
// - PasarelaMercadoPago: Checkout Pro de Mercado Pago con credenciales de PRUEBA.
// =============================================================
import type {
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
    private readonly urlWeb: string,
    private readonly urlApiPublica?: string,
  ) {}

  private async pedir<T>(ruta: string, cuerpo?: unknown): Promise<T> {
    const r = await fetch(API_MP + ruta, {
      method: cuerpo ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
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
