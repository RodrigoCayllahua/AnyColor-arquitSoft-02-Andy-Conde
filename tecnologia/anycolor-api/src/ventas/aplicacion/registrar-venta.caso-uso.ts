// =============================================================
// APLICACIÓN · Caso de uso: registrar una venta de caja
// Reglas: al menos un ítem, cantidades enteras positivas, método de pago válido y
// sin ítems repetidos (se suman). Precios y stock los resuelve el repositorio.
// =============================================================
import { ReglaNegocioError } from '../../citas/dominio/errores';
import {
  METODOS_PAGO,
  type ItemPedido,
  type PedidoVenta,
  type RepositorioVentas,
} from '../dominio/venta';

const MAX_ITEMS = 50;

/** Une los ítems repetidos (mismo producto o servicio) sumando sus cantidades. */
export function juntarItems(items: ItemPedido[]): ItemPedido[] {
  const mapa = new Map<string, ItemPedido>();
  for (const it of items) {
    const clave =
      it.tipo === 'producto' ? `p:${it.productoId}` : `s:${it.servicioId}`;
    const previo = mapa.get(clave);
    if (previo) previo.cantidad += it.cantidad;
    else mapa.set(clave, { ...it });
  }
  return [...mapa.values()];
}

export class RegistrarVentaCasoUso {
  constructor(private readonly repo: RepositorioVentas) {}

  ejecutar(pedido: PedidoVenta) {
    if (!pedido.items.length)
      throw new ReglaNegocioError('La venta necesita al menos un ítem');
    if (pedido.items.length > MAX_ITEMS)
      throw new ReglaNegocioError(`Máximo ${MAX_ITEMS} ítems por venta`);
    if (!METODOS_PAGO.includes(pedido.metodoPago))
      throw new ReglaNegocioError('Método de pago no válido');
    if (
      pedido.items.some((i) => !Number.isInteger(i.cantidad) || i.cantidad < 1)
    )
      throw new ReglaNegocioError('Las cantidades deben ser enteros positivos');

    return this.repo.registrar({ ...pedido, items: juntarItems(pedido.items) });
  }
}
