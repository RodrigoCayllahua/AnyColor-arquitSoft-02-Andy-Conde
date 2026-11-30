import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import {
  CitaYaAtendidaError,
  NoEncontradoError,
  StockInsuficienteError,
} from '../../citas/dominio/errores';
import {
  pasosHastaFinalizada,
  type EstadoCita,
} from '../../citas/dominio/modelos/cita.modelo';
import { registrarAuditoria } from '../../compartido/auditoria';
import {
  calcularSaldo,
  exigirCitaSinAtender,
  type AtencionPorCodigo,
  type ItemVendido,
  type MetodoPago,
  type PedidoVenta,
  type RepositorioVentas,
  type VentaListada,
  type VentaRegistrada,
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

      // Atención de una cita: se bloquea la cita para que no se atienda dos veces a la vez
      let pasosCita: EstadoCita[] = [];
      let pagoAdelanto: { id: string; monto: number } | null = null;
      if (pedido.citaId) {
        const cita = await client.query<{ estado: EstadoCita }>(
          'SELECT estado FROM citas WHERE id = $1 AND sede_id = $2 FOR UPDATE',
          [pedido.citaId, pedido.sedeId],
        );
        if (!cita.rows[0])
          throw new NoEncontradoError('La cita no existe en tu sede');
        const previa = await client.query(
          'SELECT 1 FROM ventas WHERE cita_id = $1',
          [pedido.citaId],
        );
        exigirCitaSinAtender((previa.rowCount ?? 0) > 0);
        pasosCita = pasosHastaFinalizada(cita.rows[0].estado);
        const pago = await client.query<{ id: string; monto: string }>(
          `SELECT id, monto FROM pagos
           WHERE cita_id = $1 AND estado = 'aprobado' AND venta_id IS NULL FOR UPDATE`,
          [pedido.citaId],
        );
        if (pago.rows[0])
          pagoAdelanto = {
            id: pago.rows[0].id,
            monto: Number(pago.rows[0].monto),
          };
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
      const adelanto = pagoAdelanto?.monto ?? 0;
      const saldo = calcularSaldo(total, adelanto);
      const id = randomUUID();
      const { rows } = await client.query<{ creado_en: Date }>(
        `INSERT INTO ventas (id, sede_id, cajero_id, cita_id, metodo_pago, total, adelanto, saldo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING creado_en`,
        [
          id,
          pedido.sedeId,
          pedido.cajeroId,
          pedido.citaId ?? null,
          pedido.metodoPago,
          total,
          adelanto,
          saldo,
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

      if (pedido.citaId) {
        // El adelanto queda aplicado a esta venta y la cita pasa a finalizada
        if (pagoAdelanto)
          await client.query('UPDATE pagos SET venta_id = $2 WHERE id = $1', [
            pagoAdelanto.id,
            id,
          ]);
        if (pasosCita.length)
          await client.query(
            `UPDATE citas SET estado = 'finalizada' WHERE id = $1`,
            [pedido.citaId],
          );
        await registrarAuditoria(client, {
          sedeId: pedido.sedeId,
          usuarioId: pedido.cajeroId,
          accion: 'venta.atencion',
          entidad: 'venta',
          entidadId: id,
          detalle: { citaId: pedido.citaId, total, adelanto, saldo },
        });
      }

      await client.query('COMMIT');
      return {
        id,
        fecha: rows[0].creado_en.toISOString(),
        total,
        adelanto,
        saldo,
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
      // 23505 en ventas.cita_id: otra caja atendió la cita justo antes
      const { code, constraint } = e as { code?: string; constraint?: string };
      if (code === '23505' && constraint === 'ventas_cita_id_key')
        throw new CitaYaAtendidaError('Esta cita ya fue atendida');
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
      adelanto: string;
      saldo: string;
      metodo_pago: MetodoPago;
      cajero: string;
      sede: string;
      items: ItemVendido[];
    }>(
      `SELECT v.id, v.creado_en AS fecha, v.total, v.adelanto, v.saldo, v.metodo_pago, u.nombre AS cajero, s.nombre AS sede,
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
      adelanto: Number(f.adelanto),
      saldo: Number(f.saldo),
      metodoPago: f.metodo_pago,
      cajero: f.cajero,
      sede: f.sede,
      items: f.items,
    }));
  }

  async atencionPorCodigo(codigo: string): Promise<AtencionPorCodigo | null> {
    const { rows } = await this.pool.query<{
      cita_id: string;
      cliente: string;
      servicio: string;
      servicio_id: string;
      estilista: string;
      inicio: Date;
      estado: string;
      sede: string;
      sede_id: string;
      codigo: string;
      monto: string;
      pago_estado: string;
      ya_atendida: boolean;
    }>(
      `SELECT c.id AS cita_id, u.nombre AS cliente, s.nombre AS servicio, s.id AS servicio_id,
              e.nombre AS estilista, c.inicio, c.estado, se.nombre AS sede, se.id AS sede_id,
              p.codigo, p.monto, p.estado AS pago_estado,
              (p.venta_id IS NOT NULL OR EXISTS (SELECT 1 FROM ventas v WHERE v.cita_id = c.id)) AS ya_atendida
       FROM pagos p
       JOIN citas c ON c.id = p.cita_id
       JOIN servicios s ON s.id = c.servicio_id
       JOIN usuarios e ON e.id = c.estilista_id
       JOIN usuarios u ON u.id = c.cliente_id
       JOIN sedes se ON se.id = c.sede_id
       WHERE p.codigo = $1`,
      [codigo],
    );
    const f = rows[0];
    if (!f) return null;
    return {
      cita: {
        id: f.cita_id,
        cliente: f.cliente,
        servicio: f.servicio,
        servicioId: f.servicio_id,
        estilista: f.estilista,
        inicio: f.inicio.toISOString(),
        estado: f.estado,
        sede: f.sede,
        sedeId: f.sede_id,
      },
      pago: { codigo: f.codigo, monto: Number(f.monto), estado: f.pago_estado },
      yaAtendida: f.ya_atendida,
    };
  }
}
