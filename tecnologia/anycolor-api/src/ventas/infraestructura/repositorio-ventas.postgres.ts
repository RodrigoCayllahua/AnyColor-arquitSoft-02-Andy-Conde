import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import {
  NoEncontradoError,
  StockInsuficienteError,
} from '../../citas/dominio/errores';
import { registrarAuditoria } from '../../compartido/auditoria';
import type {
  ItemVendido,
  MetodoPago,
  PedidoVenta,
  RepositorioVentas,
  VentaListada,
  VentaRegistrada,
} from '../dominio/venta';

interface ItemListo extends ItemVendido {
  tipo: 'producto' | 'servicio';
  productoId: string | null;
  servicioId: string | null;
}

interface FilaPrecio {
  nombre: string;
  precio: string;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

function armarItem(
  tipo: 'producto' | 'servicio',
  productoId: string | null,
  servicioId: string | null,
  fila: FilaPrecio,
  cantidad: number,
): ItemListo {
  const precioUnitario = Number(fila.precio);
  return {
    tipo,
    productoId,
    servicioId,
    descripcion: fila.nombre,
    cantidad,
    precioUnitario,
    subtotal: redondear(precioUnitario * cantidad),
  };
}

export class RepositorioVentasPostgres implements RepositorioVentas {
  constructor(private readonly pool: Pool) {}

  /** Todo o nada: la venta, sus ítems, el descuento de stock y la auditoría van en una transacción. */
  async registrar(pedido: PedidoVenta): Promise<VentaRegistrada> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      if (pedido.citaId) {
        const { rowCount } = await client.query(
          'SELECT 1 FROM citas WHERE id = $1 AND sede_id = $2',
          [pedido.citaId, pedido.sedeId],
        );
        if (!rowCount)
          throw new NoEncontradoError('La cita no existe en tu sede');
      }

      // Orden fijo para que dos ventas simultáneas no se bloqueen entre sí
      const clave = (i: PedidoVenta['items'][number]) =>
        i.tipo === 'producto' ? i.productoId : i.servicioId;
      const ordenados = [...pedido.items].sort((a, b) =>
        clave(a).localeCompare(clave(b)),
      );

      const items: ItemListo[] = [];
      for (const it of ordenados) {
        if (it.tipo === 'servicio') {
          const { rows } = await client.query<FilaPrecio>(
            'SELECT nombre, COALESCE(precio_oferta, precio) AS precio FROM servicios WHERE id = $1 AND activo',
            [it.servicioId],
          );
          if (!rows[0]) throw new NoEncontradoError('Un servicio no existe');
          items.push(
            armarItem('servicio', null, it.servicioId, rows[0], it.cantidad),
          );
          continue;
        }
        const { rows } = await client.query<FilaPrecio>(
          'SELECT nombre, precio FROM productos WHERE id = $1 AND activo',
          [it.productoId],
        );
        if (!rows[0]) throw new NoEncontradoError('Un producto no existe');
        // Descuento atómico: si no alcanza el stock, no afecta ninguna fila
        const descuento = await client.query(
          `UPDATE inventario SET stock = stock - $3
           WHERE sede_id = $1 AND producto_id = $2 AND stock >= $3`,
          [pedido.sedeId, it.productoId, it.cantidad],
        );
        if (!descuento.rowCount)
          throw new StockInsuficienteError(
            `No hay stock suficiente de ${rows[0].nombre}`,
          );
        items.push(
          armarItem('producto', it.productoId, null, rows[0], it.cantidad),
        );
      }

      const total = redondear(items.reduce((s, i) => s + i.subtotal, 0));
      const id = randomUUID();
      const { rows } = await client.query<{ creado_en: Date }>(
        `INSERT INTO ventas (id, sede_id, cajero_id, cita_id, metodo_pago, total)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING creado_en`,
        [
          id,
          pedido.sedeId,
          pedido.cajeroId,
          pedido.citaId ?? null,
          pedido.metodoPago,
          total,
        ],
      );

      for (const i of items) {
        await client.query(
          `INSERT INTO venta_items (venta_id, tipo, producto_id, servicio_id, descripcion, cantidad, precio_unitario, subtotal)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            id,
            i.tipo,
            i.productoId,
            i.servicioId,
            i.descripcion,
            i.cantidad,
            i.precioUnitario,
            i.subtotal,
          ],
        );
        if (i.tipo === 'producto') {
          await client.query(
            `INSERT INTO movimientos_inventario (sede_id, producto_id, usuario_id, cantidad, motivo)
             VALUES ($1, $2, $3, $4, $5)`,
            [
              pedido.sedeId,
              i.productoId,
              pedido.cajeroId,
              -i.cantidad,
              'Venta de caja',
            ],
          );
        }
      }

      await registrarAuditoria(client, {
        sedeId: pedido.sedeId,
        usuarioId: pedido.cajeroId,
        accion: 'venta.crear',
        entidad: 'venta',
        entidadId: id,
        detalle: { total, metodoPago: pedido.metodoPago, items: items.length },
      });

      await client.query('COMMIT');
      return {
        id,
        fecha: rows[0].creado_en.toISOString(),
        total,
        metodoPago: pedido.metodoPago,
        items: items.map((i) => ({
          descripcion: i.descripcion,
          cantidad: i.cantidad,
          precioUnitario: i.precioUnitario,
          subtotal: i.subtotal,
        })),
      };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  async listar(filtro: {
    sedeId: string | null;
    fecha: string;
  }): Promise<VentaListada[]> {
    const { rows } = await this.pool.query<{
      id: string;
      fecha: Date;
      total: string;
      metodo_pago: MetodoPago;
      cajero: string;
      sede: string;
      items: ItemVendido[];
    }>(
      `SELECT v.id, v.creado_en AS fecha, v.total, v.metodo_pago, u.nombre AS cajero, s.nombre AS sede,
              COALESCE((SELECT json_agg(json_build_object(
                  'descripcion', i.descripcion, 'cantidad', i.cantidad,
                  'precioUnitario', i.precio_unitario::float, 'subtotal', i.subtotal::float)
                  ORDER BY i.descripcion)
                FROM venta_items i WHERE i.venta_id = v.id), '[]'::json) AS items
       FROM ventas v
       JOIN usuarios u ON u.id = v.cajero_id
       JOIN sedes s ON s.id = v.sede_id
       WHERE ($1::uuid IS NULL OR v.sede_id = $1)
         AND v.creado_en >= ($2::date)::timestamp AT TIME ZONE 'America/Lima'
         AND v.creado_en <  ($2::date + 1)::timestamp AT TIME ZONE 'America/Lima'
       ORDER BY v.creado_en DESC`,
      [filtro.sedeId, filtro.fecha],
    );
    return rows.map((f) => ({
      id: f.id,
      fecha: f.fecha.toISOString(),
      total: Number(f.total),
      metodoPago: f.metodo_pago,
      cajero: f.cajero,
      sede: f.sede,
      items: f.items,
    }));
  }
}
