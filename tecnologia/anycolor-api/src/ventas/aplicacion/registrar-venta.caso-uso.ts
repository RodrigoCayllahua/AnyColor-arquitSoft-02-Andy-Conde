// =============================================================
// APLICACIÓN · Caso de uso: registrar una venta de caja
// Reglas: ítems (o una cita que los traiga), cantidades enteras positivas, método(s) de pago
// válidos y sin ítems repetidos (se suman). Precios, stock y puntos los resuelve el repositorio.
// =============================================================
import { ReglaNegocioError } from '../../citas/dominio/errores';
import {
  METODOS_PAGO,
  type ItemPedido,
  type PedidoVenta,
  type RepositorioVentas,
} from '../dominio/venta';

const MAX_ITEMS = 50;

/** Une los ítems repetidos (mismo producto o servicio y mismo responsable) sumando sus cantidades. */
export function juntarItems(items: ItemPedido[]): ItemPedido[] {
  const mapa = new Map<string, ItemPedido>();
  for (const it of items) {
    const clave =
      (it.tipo === 'producto' ? `p:${it.productoId}` : `s:${it.servicioId}`) +
      `:${it.estilistaId ?? ''}`;
    const previo = mapa.get(clave);
    if (previo) previo.cantidad += it.cantidad;
    else mapa.set(clave, { ...it });
  }
  return [...mapa.values()];
}

export class RegistrarVentaCasoUso {
  constructor(private readonly repo: RepositorioVentas) {}

  ejecutar(pedido: PedidoVenta) {
    // Con una cita los servicios pueden venir de la propia cita
    if (!pedido.items.length && !pedido.citaId)
      throw new ReglaNegocioError('La venta necesita al menos un ítem');
    if (pedido.items.length > MAX_ITEMS)
      throw new ReglaNegocioError(`Máximo ${MAX_ITEMS} ítems por venta`);
    if (pedido.metodoPago && !METODOS_PAGO.includes(pedido.metodoPago))
      throw new ReglaNegocioError('Método de pago no válido');
    if (
      pedido.items.some((i) => !Number.isInteger(i.cantidad) || i.cantidad < 1)
    )
      throw new ReglaNegocioError('Las cantidades deben ser enteros positivos');

    if (pedido.pagos?.length && pedido.metodoPago)
      throw new ReglaNegocioError(
        'Envía metodoPago o pagos, no los dos a la vez',
      );
    if (pedido.pendiente) {
      if (pedido.pagos?.length || pedido.metodoPago)
        throw new ReglaNegocioError(
          'Una venta pendiente se registra sin pagos',
        );
      if (pedido.citaId)
        throw new ReglaNegocioError(
          'La atención de una cita se cobra completa: no puede quedar pendiente',
        );
    } else if (!pedido.pagos?.length && !pedido.metodoPago) {
      throw new ReglaNegocioError(
        'Indica cómo se paga (metodoPago o pagos) o registra la venta como pendiente',
      );
    }
    if (pedido.clienteId && pedido.personalClienteId)
      throw new ReglaNegocioError(
        'La venta es para una clienta o para un trabajador, no para ambos',
      );
    if (pedido.pagos?.some((p) => p.metodo === 'puntos') && !pedido.clienteId)
      throw new ReglaNegocioError(
        'Para pagar con puntos elige a la clienta registrada',
      );
    if (pedido.vale && !(pedido.vale.monto > 0))
      throw new ReglaNegocioError('El vale debe ser mayor a cero');
    if (pedido.propinas?.some((p) => !(p.monto > 0)))
      throw new ReglaNegocioError('Cada propina debe ser mayor a cero');

    return this.repo.registrar({ ...pedido, items: juntarItems(pedido.items) });
  }
}
