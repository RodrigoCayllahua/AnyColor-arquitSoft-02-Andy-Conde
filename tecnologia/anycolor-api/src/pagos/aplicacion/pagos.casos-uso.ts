// =============================================================
// APLICACIÓN · Casos de uso de pagos
// Reglas: solo la dueña paga su cita; el monto sale del servicio (nunca del cliente);
// una cita no se paga dos veces; el estado final SIEMPRE se confirma con la pasarela.
// =============================================================
import { randomUUID } from 'node:crypto';
import {
  NoEncontradoError,
  PermisoDenegadoError,
  ReglaNegocioError,
} from '../../citas/dominio/errores';
import {
  ESTADOS_PAGABLES,
  vistaPago,
  type DatosTarjeta,
  type EstadoPago,
  type Pago,
  type PasarelaPagos,
  type ReciboPago,
  type RepositorioPagos,
  type ResultadoPasarela,
} from '../dominio/pago';

/**
 * Aplica a un pago el resultado que dio la pasarela (consulta, aviso o cobro con tarjeta).
 * Si el monto cobrado no coincide con el del servicio, no se aprueba.
 */
async function aplicarResultado(
  repo: RepositorioPagos,
  pago: Pago,
  info: ResultadoPasarela,
) {
  const estado: EstadoPago =
    info.estado === 'aprobado' && Math.abs(info.monto - pago.monto) > 0.01
      ? 'rechazado'
      : info.estado;
  if (estado !== pago.estado) {
    await repo.actualizarEstado(pago.id, estado, info.idProveedor);
    pago.estado = estado;
    // Al aprobarse se genera el código: se vuelve a leer para devolverlo
    if (estado === 'aprobado')
      return vistaPago((await repo.buscar(pago.id)) ?? pago);
  }
  return vistaPago(pago);
}

export class IniciarPagoCasoUso {
  constructor(
    private readonly repo: RepositorioPagos,
    private readonly pasarela: PasarelaPagos,
  ) {}

  async ejecutar(citaId: string, clienteId: string) {
    const cita = await this.repo.citaPorPagar(citaId);
    if (!cita) throw new NoEncontradoError('La cita no existe');
    if (cita.clienteId !== clienteId)
      throw new PermisoDenegadoError('Solo puedes pagar tus propias citas');
    if (!ESTADOS_PAGABLES.includes(cita.estado))
      throw new ReglaNegocioError('Esta cita ya no se puede pagar');
    if (await this.repo.tienePagoAprobado(citaId))
      throw new ReglaNegocioError('Esta cita ya está pagada');

    const pago: Pago = {
      id: randomUUID(),
      citaId,
      clienteId,
      monto: cita.precio,
      proveedor: this.pasarela.nombre,
      estado: 'pendiente',
      idProveedor: null,
      codigo: null,
    };
    await this.repo.crear(pago);
    // Checkout API: la clienta paga en el formulario de tarjeta de la web (sin redirigir)
    const { urlPago } = this.pasarela.urlFormularioTarjeta
      ? { urlPago: this.pasarela.urlFormularioTarjeta(pago.id) }
      : await this.pasarela.crearCobro({
          pagoId: pago.id,
          descripcion: `AnyColor Salón · ${cita.servicio}`,
          monto: pago.monto,
        });
    return {
      pagoId: pago.id,
      urlPago,
      monto: pago.monto,
      proveedor: pago.proveedor,
    };
  }
}

export class VerificarPagoCasoUso {
  constructor(
    private readonly repo: RepositorioPagos,
    private readonly pasarela: PasarelaPagos,
  ) {}

  /** clienteId = null cuando lo llama el webhook (no hay usuaria). */
  async ejecutar(
    pagoId: string,
    clienteId: string | null,
    idPagoProveedor?: string,
  ) {
    const pago = await this.repo.buscar(pagoId);
    if (!pago) throw new NoEncontradoError('El pago no existe');
    if (clienteId && pago.clienteId !== clienteId)
      throw new PermisoDenegadoError('Ese pago no es tuyo');
    if (pago.estado === 'aprobado') return vistaPago(pago);

    const info = await this.pasarela.consultar({ pagoId, idPagoProveedor });
    if (!info || info.pagoId !== pago.id) return vistaPago(pago);
    return aplicarResultado(this.repo, pago, info);
  }

  /** Aviso de la pasarela (webhook): se consulta a la pasarela, nunca se cree en el aviso. */
  async desdeAviso(idPagoProveedor: string) {
    const info = await this.pasarela.consultar({ idPagoProveedor });
    if (!info) return null;
    return this.ejecutar(info.pagoId, null, idPagoProveedor);
  }
}

/** Pago de la clienta, ya validado, listo para cobrar con tarjeta. */
async function pagoParaTarjeta(
  repo: RepositorioPagos,
  pasarela: PasarelaPagos,
  pagoId: string,
  clienteId: string,
) {
  if (!pasarela.pagarConTarjeta)
    throw new ReglaNegocioError('El pago con tarjeta no está activo');
  const pago = await repo.buscar(pagoId);
  if (!pago) throw new NoEncontradoError('El pago no existe');
  if (pago.clienteId !== clienteId)
    throw new PermisoDenegadoError('Ese pago no es tuyo');
  if (pago.estado === 'aprobado')
    throw new ReglaNegocioError('Este pago ya está aprobado');
  const cita = await repo.citaPorPagar(pago.citaId);
  if (!cita || !ESTADOS_PAGABLES.includes(cita.estado))
    throw new ReglaNegocioError('Esta cita ya no se puede pagar');
  if (await repo.tienePagoAprobado(pago.citaId))
    throw new ReglaNegocioError('Esta cita ya está pagada');
  const correo = await repo.correoCliente(clienteId);
  if (!correo) throw new NoEncontradoError('No encontramos tu cuenta');
  return { pago, cita, correo };
}

/** Datos para mostrar el formulario de tarjeta: monto (de la base de datos) y correo de la clienta. */
export class DatosTarjetaCasoUso {
  constructor(
    private readonly repo: RepositorioPagos,
    private readonly pasarela: PasarelaPagos,
  ) {}

  async ejecutar(pagoId: string, clienteId: string) {
    const { pago, cita, correo } = await pagoParaTarjeta(
      this.repo,
      this.pasarela,
      pagoId,
      clienteId,
    );
    return {
      pagoId: pago.id,
      citaId: pago.citaId,
      monto: pago.monto,
      servicio: cita.servicio,
      correo,
    };
  }
}

/**
 * Checkout API: cobra con el token de la tarjeta (Card Payment Brick).
 * El monto sale de NUESTRA base de datos y el correo es el de la clienta en sesión.
 */
export class PagarConTarjetaCasoUso {
  constructor(
    private readonly repo: RepositorioPagos,
    private readonly pasarela: PasarelaPagos,
  ) {}

  async ejecutar(pagoId: string, clienteId: string, tarjeta: DatosTarjeta) {
    const { pago, cita, correo } = await pagoParaTarjeta(
      this.repo,
      this.pasarela,
      pagoId,
      clienteId,
    );
    const info = await this.pasarela.pagarConTarjeta!({
      ...tarjeta,
      pagoId: pago.id,
      descripcion: `AnyColor Salón · ${cita.servicio}`,
      monto: pago.monto,
      correo,
    });
    if (info.pagoId !== pago.id) return vistaPago(pago);
    const vista = await aplicarResultado(this.repo, pago, info);
    return vista.estado === 'rechazado' && info.motivo
      ? { ...vista, motivo: info.motivo }
      : vista;
  }
}

export class SimularPagoCasoUso {
  constructor(
    private readonly repo: RepositorioPagos,
    private readonly pasarela: PasarelaPagos,
  ) {}

  async ejecutar(
    pagoId: string,
    clienteId: string,
    resultado: 'aprobado' | 'rechazado',
  ) {
    if (this.pasarela.nombre !== 'simulado')
      throw new ReglaNegocioError('La pasarela simulada no está activa');
    const pago = await this.repo.buscar(pagoId);
    if (!pago) throw new NoEncontradoError('El pago no existe');
    if (pago.clienteId !== clienteId)
      throw new PermisoDenegadoError('Ese pago no es tuyo');
    if (pago.estado !== 'aprobado') {
      await this.repo.actualizarEstado(
        pago.id,
        resultado,
        `SIM-${pago.id.slice(0, 8)}`,
      );
      pago.estado = resultado;
      if (resultado === 'aprobado')
        return vistaPago((await this.repo.buscar(pago.id)) ?? pago);
    }
    return vistaPago(pago);
  }
}

export class ObtenerReciboCasoUso {
  constructor(private readonly repo: RepositorioPagos) {}

  /** Solo la dueña del pago ve su recibo. */
  async ejecutar(pagoId: string, clienteId: string): Promise<ReciboPago> {
    const r = await this.repo.recibo(pagoId);
    if (!r) throw new NoEncontradoError('El pago no existe');
    if (r.clienteId !== clienteId)
      throw new PermisoDenegadoError('Ese pago no es tuyo');
    return {
      pagoId: r.pagoId,
      codigo: r.codigo,
      monto: r.monto,
      fecha: r.fecha,
      estado: r.estado,
      cita: r.cita,
    };
  }
}
