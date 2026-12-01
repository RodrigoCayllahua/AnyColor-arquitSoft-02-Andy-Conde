import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  CitaYaAtendidaError,
  NoEncontradoError,
  ReglaNegocioError,
  StockInsuficienteError,
} from '../../citas/dominio/errores';
import {
  pasosHastaFinalizada,
  type EstadoCita,
} from '../../citas/dominio/modelos/cita.modelo';
import {
  calcularPuntosGanados,
  maximoCanjeableSoles,
  puntosASoles,
  solesAPuntos,
  type ItemParaPuntos,
} from '../../clientas/dominio/puntos';
import { registrarAuditoria } from '../../compartido/auditoria';
import { redondear } from '../../compartido/dinero';
import {
  calcularDescuento,
  calcularSaldo,
  calcularTotal,
  exigirCitaSinAtender,
  METODOS_PAGO,
  metodoPrincipal,
  repartirDescuento,
  resolverPagos,
  type AtencionPorCodigo,
  type CobroPasarela,
  type EstadoVenta,
  type FiltroVentas,
  type ItemVendido,
  type MetodoPago,
  type PagoAplicado,
  type PagoPedido,
  type PedidoVenta,
  type RepositorioVentas,
  type ResumenCaja,
  type VentaListada,
  type VentaRegistrada,
} from '../dominio/venta';

interface ItemListo {
  tipo: 'producto' | 'servicio';
  productoId: string | null;
  servicioId: string | null;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  estilistaId: string | null;
  esOferta: boolean;
  citaServicioId: string | null;
}

interface FilaCitaServicio {
  id: string;
  servicio_id: string;
  precio: string;
  nombre: string;
  precio_oferta: string | null;
}

const LIMA = `'America/Lima'`;
const num = (v: string | number | null | undefined) => Number(v ?? 0);

export class RepositorioVentasPostgres implements RepositorioVentas {
  constructor(private readonly pool: Pool) {}

  // ------------------------------------------------------------------ registrar
  /** Todo o nada: venta, ítems, stock, pagos, puntos y auditoría van en una transacción. */
  async registrar(pedido: PedidoVenta): Promise<VentaRegistrada> {
    const client = await this.pool.connect();
    const id = randomUUID();
    try {
      await client.query('BEGIN');

      // Atención de una cita: se bloquea la cita para que no se atienda dos veces a la vez
      let pasosCita: EstadoCita[] = [];
      let citaEstilista: string | null = null;
      let citaCliente: string | null = null;
      let pagoAdelanto: { id: string; monto: number } | null = null;
      let precargados: FilaCitaServicio[] = [];
      if (pedido.citaId) {
        const cita = await client.query<{
          estado: EstadoCita;
          cliente_id: string;
          estilista_id: string;
        }>(
          `SELECT estado, cliente_id, estilista_id FROM citas
           WHERE id = $1 AND sede_id = $2 FOR UPDATE`,
          [pedido.citaId, pedido.sedeId],
        );
        if (!cita.rows[0])
          throw new NoEncontradoError('La cita no existe en tu sede');
        const previa = await client.query(
          `SELECT 1 FROM ventas WHERE cita_id = $1 AND estado <> 'anulada'`,
          [pedido.citaId],
        );
        exigirCitaSinAtender((previa.rowCount ?? 0) > 0);
        pasosCita = pasosHastaFinalizada(cita.rows[0].estado);
        citaEstilista = cita.rows[0].estilista_id;
        citaCliente = cita.rows[0].cliente_id;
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
        precargados = await this.serviciosDeLaCita(client, pedido.citaId);
      }

      const clienteId = pedido.clienteId ?? citaCliente;
      await this.validarClienta(client, clienteId);
      await this.validarPersonal(client, pedido.sedeId, [
        ...pedido.items.map((i) => i.estilistaId),
        ...(pedido.propinas ?? []).map((p) => p.personalId),
        pedido.vale?.personalId,
        pedido.personalClienteId,
      ]);

      const items = await this.armarItems(
        client,
        pedido,
        precargados,
        citaEstilista,
      );
      if (!items.length)
        throw new ReglaNegocioError('La venta necesita al menos un ítem');

      const subtotal = redondear(items.reduce((s, i) => s + i.subtotal, 0));
      const descuento = calcularDescuento(subtotal, pedido.descuento);
      const propinas = redondear(
        (pedido.propinas ?? []).reduce((s, p) => s + p.monto, 0),
      );
      const total = calcularTotal(subtotal, descuento, propinas);
      const adelanto = pagoAdelanto?.monto ?? 0;
      const saldo = calcularSaldo(total, adelanto);

      const metodoInicial: MetodoPago =
        pedido.metodoPago ?? pedido.pagos?.[0]?.metodo ?? 'efectivo';
      // Nace pendiente; al cubrirse los pagos se finaliza dentro de esta misma transacción
      await client.query(
        `INSERT INTO ventas (id, sede_id, cajero_id, cita_id, metodo_pago, subtotal, descuento_tipo,
           descuento_valor, descuento, propinas, total, adelanto, saldo, estado, cliente_id,
           personal_cliente_id, vale_monto, vale_personal_id, notas)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'pendiente', $14, $15, $16, $17, $18)`,
        [
          id,
          pedido.sedeId,
          pedido.cajeroId,
          pedido.citaId ?? null,
          metodoInicial,
          subtotal,
          pedido.descuento && descuento > 0 ? pedido.descuento.tipo : null,
          pedido.descuento && descuento > 0 ? pedido.descuento.valor : 0,
          descuento,
          propinas,
          total,
          adelanto,
          saldo,
          clienteId,
          pedido.personalClienteId ?? null,
          pedido.vale?.monto ?? 0,
          pedido.vale?.personalId ?? null,
          pedido.notas?.trim() || null,
        ],
      );

      for (const i of items) {
        await client.query(
          `INSERT INTO venta_items (venta_id, tipo, producto_id, servicio_id, descripcion, cantidad,
             precio_unitario, subtotal, estilista_id, es_oferta, cita_servicio_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            id,
            i.tipo,
            i.productoId,
            i.servicioId,
            i.descripcion,
            i.cantidad,
            i.precioUnitario,
            i.subtotal,
            i.estilistaId,
            i.esOferta,
            i.citaServicioId,
          ],
        );
        if (i.tipo === 'producto') {
          await client.query(
            `INSERT INTO movimientos_inventario (sede_id, producto_id, usuario_id, cantidad, motivo)
             VALUES ($1, $2, $3, $4, 'Venta de caja')`,
            [pedido.sedeId, i.productoId, pedido.cajeroId, -i.cantidad],
          );
        }
      }
      for (const p of pedido.propinas ?? []) {
        await client.query(
          `INSERT INTO venta_propinas (venta_id, personal_id, monto) VALUES ($1, $2, $3)`,
          [id, p.personalId, redondear(p.monto)],
        );
      }

      if (!pedido.pendiente) {
        const pagos: PagoPedido[] =
          pedido.pagos ??
          (pedido.metodoPago && saldo > 0
            ? [{ metodo: pedido.metodoPago, monto: saldo }]
            : []);
        await this.aplicarPagos(client, id, pagos, true, pedido.cajeroId);
      }

      await registrarAuditoria(client, {
        sedeId: pedido.sedeId,
        usuarioId: pedido.cajeroId,
        accion: 'venta.crear',
        entidad: 'venta',
        entidadId: id,
        detalle: {
          total,
          items: items.length,
          estado: pedido.pendiente ? 'pendiente' : 'finalizada',
          descuento,
          propinas,
        },
      });

      if (pedido.citaId) {
        // El adelanto queda aplicado a esta venta, los servicios cobrados y la cita finalizada
        if (pagoAdelanto)
          await client.query('UPDATE pagos SET venta_id = $2 WHERE id = $1', [
            pagoAdelanto.id,
            id,
          ]);
        await client.query(
          `UPDATE cita_servicios SET estado_pago = 'cobrado'
           WHERE id IN (SELECT cita_servicio_id FROM venta_items
                        WHERE venta_id = $1 AND cita_servicio_id IS NOT NULL)`,
          [id],
        );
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
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      // 23505 en el índice de cita: otra caja atendió la cita justo antes
      const { code, constraint } = e as { code?: string; constraint?: string };
      if (code === '23505' && constraint === 'ux_ventas_cita_activa')
        throw new CitaYaAtendidaError('Esta cita ya fue atendida');
      throw e;
    } finally {
      client.release();
    }
    return (await this.detalle(id, null))!;
  }

  // ------------------------------------------------------------------ armado de ítems
  private async serviciosDeLaCita(
    client: PoolClient,
    citaId: string,
  ): Promise<FilaCitaServicio[]> {
    const existe = await client.query(
      `SELECT to_regclass('public.cita_servicios') IS NOT NULL AS ok`,
    );
    if (!existe.rows[0].ok) return [];
    const { rows } = await client.query<FilaCitaServicio>(
      `SELECT cs.id, cs.servicio_id, cs.precio, s.nombre, s.precio_oferta
       FROM cita_servicios cs JOIN servicios s ON s.id = cs.servicio_id
       WHERE cs.cita_id = $1 AND cs.estado_pago <> 'cobrado'
       ORDER BY cs.orden, cs.creado_en FOR UPDATE OF cs`,
      [citaId],
    );
    return rows;
  }

  private async armarItems(
    client: PoolClient,
    pedido: PedidoVenta,
    precargados: FilaCitaServicio[],
    citaEstilista: string | null,
  ): Promise<ItemListo[]> {
    const pendientes = [...precargados];
    const items: ItemListo[] = [];
    // Orden fijo para que dos ventas simultáneas no se bloqueen entre sí
    const clave = (i: PedidoVenta['items'][number]) =>
      i.tipo === 'producto' ? i.productoId : i.servicioId;
    const ordenados = [...pedido.items].sort((a, b) =>
      clave(a).localeCompare(clave(b)),
    );

    for (const it of ordenados) {
      if (it.tipo === 'servicio') {
        let faltan = it.cantidad;
        // Un servicio ya reservado en la cita se cobra con el precio de la reserva
        while (faltan > 0) {
          const k = pendientes.findIndex(
            (p) => p.servicio_id === it.servicioId,
          );
          if (k < 0) break;
          const [p] = pendientes.splice(k, 1);
          items.push(this.itemDeCita(p, it.estilistaId ?? citaEstilista));
          faltan--;
        }
        if (faltan > 0) {
          const { rows } = await client.query<{
            nombre: string;
            precio: string;
            oferta: boolean;
          }>(
            `SELECT nombre, COALESCE(precio_oferta, precio) AS precio,
                    precio_oferta IS NOT NULL AS oferta
             FROM servicios WHERE id = $1 AND activo`,
            [it.servicioId],
          );
          if (!rows[0]) throw new NoEncontradoError('Un servicio no existe');
          const precio = Number(rows[0].precio);
          items.push({
            tipo: 'servicio',
            productoId: null,
            servicioId: it.servicioId,
            descripcion: rows[0].nombre,
            cantidad: faltan,
            precioUnitario: precio,
            subtotal: redondear(precio * faltan),
            estilistaId: it.estilistaId ?? citaEstilista,
            esOferta: rows[0].oferta,
            citaServicioId: null,
          });
        }
        continue;
      }
      const { rows } = await client.query<{ nombre: string; precio: string }>(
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
      const precio = Number(rows[0].precio);
      items.push({
        tipo: 'producto',
        productoId: it.productoId,
        servicioId: null,
        descripcion: rows[0].nombre,
        cantidad: it.cantidad,
        precioUnitario: precio,
        subtotal: redondear(precio * it.cantidad),
        estilistaId: it.estilistaId ?? null,
        esOferta: false,
        citaServicioId: null,
      });
    }
    // Lo que la cita traía y la cajera no repitió se incluye igualmente (precarga)
    for (const p of pendientes) items.push(this.itemDeCita(p, citaEstilista));
    return items;
  }

  private itemDeCita(
    p: FilaCitaServicio,
    estilistaId: string | null,
  ): ItemListo {
    const precio = Number(p.precio);
    return {
      tipo: 'servicio',
      productoId: null,
      servicioId: p.servicio_id,
      descripcion: p.nombre,
      cantidad: 1,
      precioUnitario: precio,
      subtotal: precio,
      estilistaId,
      esOferta: p.precio_oferta !== null && Number(p.precio_oferta) === precio,
      citaServicioId: p.id,
    };
  }

  // ------------------------------------------------------------------ validaciones
  private async validarClienta(client: PoolClient, id: string | null) {
    if (!id) return;
    const { rowCount } = await client.query(
      `SELECT 1 FROM usuarios WHERE id = $1 AND rol = 'CLIENTE' AND eliminado_en IS NULL`,
      [id],
    );
    if (!rowCount) throw new NoEncontradoError('La clienta no existe');
  }

  private async validarPersonal(
    client: PoolClient,
    sedeId: string,
    ids: (string | undefined | null)[],
  ) {
    const unicos = [...new Set(ids.filter((x): x is string => !!x))];
    if (!unicos.length) return;
    const { rowCount } = await client.query(
      `SELECT 1 FROM usuarios
       WHERE id = ANY($1::uuid[]) AND rol <> 'CLIENTE' AND eliminado_en IS NULL
         AND (sede_id = $2 OR sede_id IS NULL)`,
      [unicos, sedeId],
    );
    if (rowCount !== unicos.length)
      throw new ReglaNegocioError(
        'Un trabajador indicado no existe o es de otra sede',
      );
  }

  // ------------------------------------------------------------------ pagos y puntos
  /**
   * Aplica pagos a una venta pendiente (con la fila bloqueada). Si queda cubierta, la finaliza:
   * guarda el método principal, el vuelto y suma los puntos de la clienta.
   */
  private async aplicarPagos(
    client: PoolClient,
    ventaId: string,
    pagos: PagoPedido[],
    completo: boolean,
    usuarioId: string,
  ) {
    const { rows } = await client.query<{
      estado: EstadoVenta;
      sede_id: string;
      total: string;
      adelanto: string;
      descuento: string;
      cliente_id: string | null;
      correlativo: string;
      puntos_canjeados: number;
    }>(
      `SELECT estado, sede_id, total, adelanto, descuento, cliente_id, correlativo, puntos_canjeados
       FROM ventas WHERE id = $1 FOR UPDATE`,
      [ventaId],
    );
    const v = rows[0];
    if (!v) throw new NoEncontradoError('La venta no existe');
    if (v.estado !== 'pendiente')
      throw new ReglaNegocioError('La venta ya no está pendiente de cobro');

    const previos = await client.query<{ metodo: MetodoPago; monto: string }>(
      'SELECT metodo, monto FROM venta_pagos WHERE venta_id = $1',
      [ventaId],
    );
    const pagadoPrevio = redondear(
      previos.rows.reduce((s, p) => s + Number(p.monto), 0),
    );
    const adelanto = num(v.adelanto);
    const meta = redondear(Math.max(num(v.total) - adelanto, 0));
    const porCobrar = redondear(Math.max(meta - pagadoPrevio, 0));
    const r = resolverPagos(pagos, porCobrar, completo);

    // Canje de puntos: solo clienta registrada y con los topes por ítem
    const soles = r.aplicados
      .filter((p) => p.metodo === 'puntos')
      .reduce((s, p) => s + p.monto, 0);
    const items = await this.itemsParaPuntos(client, ventaId, num(v.descuento));
    if (soles > 0) {
      if (!v.cliente_id)
        throw new ReglaNegocioError(
          'Para pagar con puntos elige a la clienta registrada',
        );
      const u = await client.query<{ puntos: number }>(
        'SELECT puntos FROM usuarios WHERE id = $1 FOR UPDATE',
        [v.cliente_id],
      );
      const yaCanjeado = puntosASoles(v.puntos_canjeados);
      const tope = Math.min(
        maximoCanjeableSoles(items, 1e9, 1e9) - yaCanjeado,
        puntosASoles(u.rows[0].puntos),
        porCobrar,
      );
      if (soles > tope + 0.001)
        throw new ReglaNegocioError(
          `Con puntos solo se pueden pagar hasta S/ ${Math.max(tope, 0).toFixed(2)} en esta venta`,
        );
      const puntos = solesAPuntos(soles);
      await client.query(
        `INSERT INTO puntos_movimientos (cliente_id, venta_id, tipo, puntos, detalle)
         VALUES ($1, $2, 'canje', $3, $4)`,
        [v.cliente_id, ventaId, -puntos, `Canje en la venta ${v.correlativo}`],
      );
      await client.query(
        'UPDATE ventas SET puntos_canjeados = puntos_canjeados + $2 WHERE id = $1',
        [ventaId, puntos],
      );
    }

    for (const p of r.aplicados) {
      await client.query(
        `INSERT INTO venta_pagos (venta_id, metodo, monto, recibido, referencia)
         VALUES ($1, $2, $3, $4, $5)`,
        [ventaId, p.metodo, p.monto, p.recibido, p.referencia],
      );
    }

    if (redondear(pagadoPrevio + r.totalAplicado) + 0.001 < meta) {
      await registrarAuditoria(client, {
        sedeId: v.sede_id,
        usuarioId,
        accion: 'venta.pago_parcial',
        entidad: 'venta',
        entidadId: ventaId,
        detalle: {
          aplicado: r.totalAplicado,
          faltante: porCobrar - r.totalAplicado,
        },
      });
      return;
    }

    // Venta cubierta: se finaliza
    const todos = [
      ...previos.rows.map((p) => ({
        metodo: p.metodo,
        monto: Number(p.monto),
      })),
      ...r.aplicados,
    ];
    const porMetodo: Record<string, number> = { adelanto: adelanto };
    for (const p of todos)
      porMetodo[p.metodo] = redondear((porMetodo[p.metodo] ?? 0) + p.monto);
    const ganados = v.cliente_id ? calcularPuntosGanados(items, porMetodo) : 0;
    if (ganados > 0 && v.cliente_id)
      await client.query(
        `INSERT INTO puntos_movimientos (cliente_id, venta_id, tipo, puntos, detalle)
         VALUES ($1, $2, 'acumulado', $3, $4)`,
        [
          v.cliente_id,
          ventaId,
          ganados,
          `Puntos por la venta ${v.correlativo}`,
        ],
      );
    await client.query(
      `UPDATE ventas SET estado = 'finalizada', metodo_pago = COALESCE($2, metodo_pago), vuelto = $3, puntos_ganados = $4
       WHERE id = $1`,
      [
        ventaId,
        todos.length ? metodoPrincipal(todos) : null,
        r.vuelto,
        ganados,
      ],
    );
  }

  private async itemsParaPuntos(
    client: PoolClient,
    ventaId: string,
    descuento: number,
  ): Promise<ItemParaPuntos[]> {
    const { rows } = await client.query<{
      descripcion: string;
      tipo: 'servicio' | 'producto';
      subtotal: string;
      es_oferta: boolean;
    }>(
      `SELECT descripcion, tipo, subtotal, es_oferta FROM venta_items
       WHERE venta_id = $1 ORDER BY id`,
      [ventaId],
    );
    const netos = repartirDescuento(
      rows.map((r) => Number(r.subtotal)),
      descuento,
    );
    return rows.map((r, i) => ({
      nombre: r.descripcion,
      tipo: r.tipo,
      neto: netos[i],
      enOferta: r.es_oferta,
    }));
  }

  async pagar(
    id: string,
    sedeId: string | null,
    pagos: PagoPedido[],
    usuarioId: string,
  ) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.exigirEnSede(client, id, sedeId);
      await this.aplicarPagos(client, id, pagos, false, usuarioId);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
    return (await this.detalle(id, sedeId))!;
  }

  private async exigirEnSede(
    client: PoolClient,
    id: string,
    sedeId: string | null,
  ) {
    const { rowCount } = await client.query(
      'SELECT 1 FROM ventas WHERE id = $1 AND ($2::uuid IS NULL OR sede_id = $2)',
      [id, sedeId],
    );
    if (!rowCount) throw new NoEncontradoError('La venta no existe');
  }

  // ------------------------------------------------------------------ anular
  async anular(
    id: string,
    sedeId: string | null,
    motivo: string,
    usuarioId: string,
  ) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<{
        estado: EstadoVenta;
        sede_id: string;
        cita_id: string | null;
        correlativo: string;
        total: string;
      }>(
        `SELECT estado, sede_id, cita_id, correlativo, total FROM ventas
         WHERE id = $1 AND ($2::uuid IS NULL OR sede_id = $2) FOR UPDATE`,
        [id, sedeId],
      );
      const v = rows[0];
      if (!v) throw new NoEncontradoError('La venta no existe');
      if (v.estado === 'anulada')
        throw new ReglaNegocioError('La venta ya está anulada');

      // Stock: lo vendido vuelve a la sede
      const productos = await client.query<{
        producto_id: string;
        cantidad: number;
      }>(
        `SELECT producto_id, sum(cantidad)::int AS cantidad FROM venta_items
         WHERE venta_id = $1 AND tipo = 'producto' GROUP BY producto_id ORDER BY producto_id`,
        [id],
      );
      for (const p of productos.rows) {
        await client.query(
          `INSERT INTO inventario (sede_id, producto_id, stock) VALUES ($1, $2, $3)
           ON CONFLICT (sede_id, producto_id) DO UPDATE SET stock = inventario.stock + $3`,
          [v.sede_id, p.producto_id, p.cantidad],
        );
        await client.query(
          `INSERT INTO movimientos_inventario (sede_id, producto_id, usuario_id, cantidad, motivo)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            v.sede_id,
            p.producto_id,
            usuarioId,
            p.cantidad,
            `Anulación de la venta ${v.correlativo}`,
          ],
        );
      }

      // Puntos: se devuelve lo canjeado y se quita lo acumulado
      const movs = await client.query<{ cliente_id: string; neto: number }>(
        `SELECT cliente_id, sum(puntos)::int AS neto FROM puntos_movimientos
         WHERE venta_id = $1 AND tipo IN ('acumulado', 'canje') GROUP BY cliente_id`,
        [id],
      );
      for (const m of movs.rows) {
        if (m.neto === 0) continue;
        await client.query(
          `INSERT INTO puntos_movimientos (cliente_id, venta_id, tipo, puntos, detalle)
           VALUES ($1, $2, 'anulacion', $3, $4)`,
          [m.cliente_id, id, -m.neto, `Anulación de la venta ${v.correlativo}`],
        );
      }

      // Adelanto, cita y servicios de la cita vuelven a quedar disponibles
      await client.query(
        'UPDATE pagos SET venta_id = NULL WHERE venta_id = $1',
        [id],
      );
      if (v.cita_id) {
        await client.query(
          `UPDATE cita_servicios SET estado_pago = 'por_cobrar'
           WHERE id IN (SELECT cita_servicio_id FROM venta_items
                        WHERE venta_id = $1 AND cita_servicio_id IS NOT NULL)`,
          [id],
        );
        await client.query(
          `UPDATE citas SET estado = 'en_atencion' WHERE id = $1 AND estado = 'finalizada'`,
          [v.cita_id],
        );
      }
      await client.query(
        `UPDATE venta_cobros SET estado = 'rechazado', actualizado_en = now()
         WHERE venta_id = $1 AND estado = 'pendiente'`,
        [id],
      );
      await client.query(
        `UPDATE ventas SET estado = 'anulada', anulada_en = now(), anulada_por = $2,
           motivo_anulacion = $3, cita_id = NULL
         WHERE id = $1`,
        [id, usuarioId, motivo],
      );
      await registrarAuditoria(client, {
        sedeId: v.sede_id,
        usuarioId,
        accion: 'venta.anular',
        entidad: 'venta',
        entidadId: id,
        detalle: {
          motivo,
          correlativo: v.correlativo,
          total: Number(v.total),
          citaId: v.cita_id,
        },
      });
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
    return (await this.detalle(id, sedeId))!;
  }

  // ------------------------------------------------------------------ consultas
  async detalle(id: string, sedeId: string | null) {
    const { rows } = await this.pool.query(
      `SELECT v.*, u.nombre AS cajero, s.nombre AS sede, cl.nombre AS cliente_nombre,
              pc.nombre AS personal_nombre, vp.nombre AS vale_nombre, an.nombre AS anulador
       FROM ventas v
       JOIN usuarios u ON u.id = v.cajero_id
       JOIN sedes s ON s.id = v.sede_id
       LEFT JOIN usuarios cl ON cl.id = v.cliente_id
       LEFT JOIN usuarios pc ON pc.id = v.personal_cliente_id
       LEFT JOIN usuarios vp ON vp.id = v.vale_personal_id
       LEFT JOIN usuarios an ON an.id = v.anulada_por
       WHERE v.id = $1 AND ($2::uuid IS NULL OR v.sede_id = $2)`,
      [id, sedeId],
    );
    const v = rows[0];
    if (!v) return null;
    const [items, pagos, propinas] = await Promise.all([
      this.pool.query(
        `SELECT i.descripcion, i.cantidad, i.precio_unitario, i.subtotal, i.tipo,
                i.estilista_id, e.nombre AS estilista
         FROM venta_items i LEFT JOIN usuarios e ON e.id = i.estilista_id
         WHERE i.venta_id = $1 ORDER BY i.tipo DESC, i.descripcion`,
        [id],
      ),
      this.pool.query(
        `SELECT metodo, monto, recibido, referencia FROM venta_pagos
         WHERE venta_id = $1 ORDER BY creado_en, id`,
        [id],
      ),
      this.pool.query(
        `SELECT pr.personal_id, u.nombre, pr.monto FROM venta_propinas pr
         JOIN usuarios u ON u.id = pr.personal_id WHERE pr.venta_id = $1 ORDER BY u.nombre`,
        [id],
      ),
    ]);
    const detalle: VentaRegistrada = {
      id: v.id,
      correlativo: v.correlativo,
      estado: v.estado,
      fecha: v.creado_en.toISOString(),
      subtotal: num(v.subtotal),
      descuento: num(v.descuento),
      propinas: num(v.propinas),
      total: num(v.total),
      adelanto: num(v.adelanto),
      saldo: num(v.saldo),
      vuelto: num(v.vuelto),
      metodoPago: v.metodo_pago,
      items: items.rows.map((i): ItemVendido => ({
        descripcion: i.descripcion,
        cantidad: i.cantidad,
        precioUnitario: num(i.precio_unitario),
        subtotal: num(i.subtotal),
        tipo: i.tipo,
        estilistaId: i.estilista_id,
        estilista: i.estilista,
      })),
      pagos: pagos.rows.map((p): PagoAplicado => ({
        metodo: p.metodo,
        monto: num(p.monto),
        recibido: num(p.recibido ?? p.monto),
        referencia: p.referencia,
      })),
      propinasDetalle: propinas.rows.map((p) => ({
        personalId: p.personal_id,
        personal: p.nombre,
        monto: num(p.monto),
      })),
      vale: v.vale_personal_id
        ? {
            personalId: v.vale_personal_id,
            personal: v.vale_nombre,
            monto: num(v.vale_monto),
          }
        : null,
      cliente: v.cliente_id
        ? { id: v.cliente_id, nombre: v.cliente_nombre }
        : null,
      personalCliente: v.personal_cliente_id
        ? { id: v.personal_cliente_id, nombre: v.personal_nombre }
        : null,
      cajero: v.cajero,
      sede: v.sede,
      sedeId: v.sede_id,
      citaId: v.cita_id,
      notas: v.notas,
      puntosGanados: v.puntos_ganados,
      puntosCanjeados: v.puntos_canjeados,
      anulacion: v.anulada_en
        ? {
            fecha: v.anulada_en.toISOString(),
            por: v.anulador,
            motivo: v.motivo_anulacion,
          }
        : null,
    };
    return detalle;
  }

  async listar(f: FiltroVentas) {
    const args: unknown[] = [f.sedeId, f.desde, f.hasta];
    const cond = [
      `($1::uuid IS NULL OR v.sede_id = $1)`,
      `v.creado_en >= ($2::date)::timestamp AT TIME ZONE ${LIMA}`,
      `v.creado_en < ($3::date + 1)::timestamp AT TIME ZONE ${LIMA}`,
    ];
    const agregar = (valor: unknown) => {
      args.push(valor);
      return `$${args.length}`;
    };
    if (f.cajeroId) cond.push(`v.cajero_id = ${agregar(f.cajeroId)}`);
    if (f.estado) cond.push(`v.estado = ${agregar(f.estado)}`);
    if (f.metodo)
      cond.push(
        `EXISTS (SELECT 1 FROM venta_pagos p WHERE p.venta_id = v.id AND p.metodo = ${agregar(f.metodo)})`,
      );
    const texto = f.q?.trim();
    if (texto) {
      const p = agregar(`%${texto.replace(/[\\%_]/g, '\\$&')}%`);
      cond.push(
        `(v.correlativo ILIKE ${p} OR cl.nombre ILIKE ${p} OR pc.nombre ILIKE ${p})`,
      );
    }
    const donde = cond.join(' AND ');
    const desde = `FROM ventas v
       JOIN usuarios u ON u.id = v.cajero_id
       JOIN sedes s ON s.id = v.sede_id
       LEFT JOIN usuarios cl ON cl.id = v.cliente_id
       LEFT JOIN usuarios pc ON pc.id = v.personal_cliente_id
       WHERE ${donde}`;

    const [filas, resumen] = await Promise.all([
      this.pool.query(
        `SELECT v.id, v.correlativo, v.estado, v.creado_en AS fecha, v.total, v.adelanto, v.saldo,
                v.metodo_pago, u.nombre AS cajero, s.nombre AS sede,
                COALESCE(cl.nombre, pc.nombre) AS cliente,
                COALESCE((SELECT json_agg(json_build_object(
                    'descripcion', i.descripcion, 'cantidad', i.cantidad,
                    'precioUnitario', i.precio_unitario::float, 'subtotal', i.subtotal::float)
                    ORDER BY i.descripcion)
                  FROM venta_items i WHERE i.venta_id = v.id), '[]'::json) AS items
         ${desde}
         ORDER BY v.creado_en DESC, v.id
         LIMIT ${agregar(f.limite)} OFFSET ${agregar((f.pagina - 1) * f.limite)}`,
        args,
      ),
      this.pool.query<{ n: number; monto: string }>(
        `SELECT count(*)::int AS n,
                COALESCE(sum(v.total) FILTER (WHERE v.estado = 'finalizada'), 0) AS monto
         ${desde}`,
        args.slice(0, args.length - 2),
      ),
    ]);
    return {
      filas: filas.rows.map((r): VentaListada => ({
        id: r.id,
        correlativo: r.correlativo,
        estado: r.estado,
        fecha: r.fecha.toISOString(),
        total: num(r.total),
        adelanto: num(r.adelanto),
        saldo: num(r.saldo),
        metodoPago: r.metodo_pago,
        cajero: r.cajero,
        sede: r.sede,
        cliente: r.cliente,
        items: r.items,
      })),
      total: resumen.rows[0].n,
      totalMonto: num(resumen.rows[0].monto),
    };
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
              (p.venta_id IS NOT NULL OR EXISTS (SELECT 1 FROM ventas v WHERE v.cita_id = c.id AND v.estado <> 'anulada')) AS ya_atendida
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

  // ------------------------------------------------------------------ caja diaria
  async resumenCaja(
    sedeId: string | null,
    fecha: string,
  ): Promise<ResumenCaja> {
    const args = [sedeId, fecha];
    const diaVenta = `v.creado_en >= ($2::date)::timestamp AT TIME ZONE ${LIMA}
       AND v.creado_en < ($2::date + 1)::timestamp AT TIME ZONE ${LIMA}`;
    const diaPago = `p.creado_en >= ($2::date)::timestamp AT TIME ZONE ${LIMA}
       AND p.creado_en < ($2::date + 1)::timestamp AT TIME ZONE ${LIMA}`;
    const sede = `($1::uuid IS NULL OR v.sede_id = $1)`;

    const [estados, metodos, sumas, propinas, vales] = await Promise.all([
      this.pool.query<{ estado: EstadoVenta; n: number }>(
        `SELECT v.estado, count(*)::int AS n FROM ventas v WHERE ${sede} AND ${diaVenta} GROUP BY v.estado`,
        args,
      ),
      this.pool.query<{ metodo: MetodoPago; monto: string }>(
        `SELECT p.metodo, sum(p.monto) AS monto FROM venta_pagos p JOIN ventas v ON v.id = p.venta_id
         WHERE v.estado <> 'anulada' AND ${sede} AND ${diaPago} GROUP BY p.metodo`,
        args,
      ),
      this.pool.query<{
        total: string;
        adelantos: string;
        descuentos: string;
        vueltos: string;
      }>(
        `SELECT COALESCE(sum(v.total), 0) AS total, COALESCE(sum(v.adelanto), 0) AS adelantos,
                COALESCE(sum(v.descuento), 0) AS descuentos, COALESCE(sum(v.vuelto), 0) AS vueltos
         FROM ventas v WHERE v.estado = 'finalizada' AND ${sede} AND ${diaVenta}`,
        args,
      ),
      this.pool.query<{ personal: string; monto: string }>(
        `SELECT u.nombre AS personal, sum(pr.monto) AS monto
         FROM venta_propinas pr JOIN ventas v ON v.id = pr.venta_id JOIN usuarios u ON u.id = pr.personal_id
         WHERE v.estado = 'finalizada' AND ${sede} AND ${diaVenta}
         GROUP BY u.nombre ORDER BY u.nombre`,
        args,
      ),
      this.pool.query<{ venta: string; personal: string; monto: string }>(
        `SELECT v.correlativo AS venta, u.nombre AS personal, v.vale_monto AS monto
         FROM ventas v JOIN usuarios u ON u.id = v.vale_personal_id
         WHERE v.estado <> 'anulada' AND v.vale_monto > 0 AND ${sede} AND ${diaVenta}
         ORDER BY v.creado_en`,
        args,
      ),
    ]);

    const conteo = { finalizadas: 0, pendientes: 0, anuladas: 0 };
    for (const e of estados.rows)
      conteo[
        e.estado === 'finalizada'
          ? 'finalizadas'
          : e.estado === 'pendiente'
            ? 'pendientes'
            : 'anuladas'
      ] = e.n;
    const porMetodo = Object.fromEntries(
      METODOS_PAGO.map((m) => [m, 0]),
    ) as Record<MetodoPago, number>;
    for (const m of metodos.rows)
      porMetodo[m.metodo] = redondear(Number(m.monto));
    const totalVales = redondear(
      vales.rows.reduce((s, r) => s + Number(r.monto), 0),
    );
    const totalPropinas = redondear(
      propinas.rows.reduce((s, r) => s + Number(r.monto), 0),
    );
    return {
      fecha,
      sedeId,
      ventas: conteo,
      totalVendido: num(sumas.rows[0].total),
      porMetodo,
      adelantosAplicados: num(sumas.rows[0].adelantos),
      descuentos: num(sumas.rows[0].descuentos),
      propinas: {
        total: totalPropinas,
        porPersonal: propinas.rows.map((r) => ({
          personal: r.personal,
          monto: Number(r.monto),
        })),
      },
      vales: {
        total: totalVales,
        detalle: vales.rows.map((r) => ({
          venta: r.venta,
          personal: r.personal,
          monto: Number(r.monto),
        })),
      },
      vueltos: num(sumas.rows[0].vueltos),
      efectivoNeto: redondear(porMetodo.efectivo - totalVales),
    };
  }

  // ------------------------------------------------------------------ cobro con pasarela
  async crearCobro(
    ventaId: string,
    sedeId: string | null,
    usuarioId: string,
    crearEnPasarela: (d: {
      pagoId: string;
      descripcion: string;
      monto: number;
    }) => Promise<{ urlPago: string }>,
    proveedor: string,
  ): Promise<CobroPasarela> {
    const { rows } = await this.pool.query<{
      estado: EstadoVenta;
      sede_id: string;
      correlativo: string;
      total: string;
      adelanto: string;
      pagado: string;
    }>(
      `SELECT v.estado, v.sede_id, v.correlativo, v.total, v.adelanto,
              COALESCE((SELECT sum(monto) FROM venta_pagos WHERE venta_id = v.id), 0) AS pagado
       FROM ventas v WHERE v.id = $1 AND ($2::uuid IS NULL OR v.sede_id = $2)`,
      [ventaId, sedeId],
    );
    const v = rows[0];
    if (!v) throw new NoEncontradoError('La venta no existe');
    if (v.estado !== 'pendiente')
      throw new ReglaNegocioError(
        'Solo se cobra por pasarela una venta pendiente',
      );
    const monto = redondear(num(v.total) - num(v.adelanto) - num(v.pagado));
    if (monto <= 0)
      throw new ReglaNegocioError('La venta no tiene saldo por cobrar');

    const cobroId = randomUUID();
    const { urlPago } = await crearEnPasarela({
      pagoId: cobroId,
      descripcion: `AnyColor Salón · venta ${v.correlativo}`,
      monto,
    });
    await this.pool.query(
      `INSERT INTO venta_cobros (id, venta_id, monto, proveedor, estado, creado_por)
       VALUES ($1, $2, $3, $4, 'pendiente', $5)`,
      [cobroId, ventaId, monto, proveedor, usuarioId],
    );
    await registrarAuditoria(this.pool, {
      sedeId: v.sede_id,
      usuarioId,
      accion: 'venta.cobro_pasarela',
      entidad: 'venta',
      entidadId: ventaId,
      detalle: { cobroId, monto, proveedor },
    });
    return { cobroId, ventaId, monto, proveedor, estado: 'pendiente', urlPago };
  }

  async buscarCobro(cobroId: string, sedeId: string | null) {
    const { rows } = await this.pool.query(
      `SELECT c.id, c.venta_id, c.monto, c.proveedor, c.estado
       FROM venta_cobros c JOIN ventas v ON v.id = c.venta_id
       WHERE c.id = $1 AND ($2::uuid IS NULL OR v.sede_id = $2)`,
      [cobroId, sedeId],
    );
    const c = rows[0];
    return c
      ? ({
          cobroId: c.id,
          ventaId: c.venta_id,
          monto: num(c.monto),
          proveedor: c.proveedor,
          estado: c.estado,
        } as CobroPasarela)
      : null;
  }

  async resolverCobro(
    cobroId: string,
    sedeId: string | null,
    resultado: {
      estado: 'aprobado' | 'rechazado' | 'pendiente';
      idProveedor?: string | null;
    },
    usuarioId: string | null,
  ): Promise<CobroPasarela> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<{
        id: string;
        venta_id: string;
        monto: string;
        proveedor: string;
        estado: CobroPasarela['estado'];
        sede_id: string;
        cajero_id: string;
      }>(
        `SELECT c.id, c.venta_id, c.monto, c.proveedor, c.estado, v.sede_id, v.cajero_id
         FROM venta_cobros c JOIN ventas v ON v.id = c.venta_id
         WHERE c.id = $1 AND ($2::uuid IS NULL OR v.sede_id = $2) FOR UPDATE OF c`,
        [cobroId, sedeId],
      );
      const c = rows[0];
      if (!c) throw new NoEncontradoError('El cobro no existe');
      // si paga la clienta desde su celular (sin sesión), se registra a nombre de la cajera que creó la venta
      const quien = usuarioId ?? c.cajero_id;
      const salida = (estado: CobroPasarela['estado']): CobroPasarela => ({
        cobroId: c.id,
        ventaId: c.venta_id,
        monto: Number(c.monto),
        proveedor: c.proveedor,
        estado,
      });
      // Un cobro ya resuelto no se vuelve a aplicar (webhooks y consultas repetidas)
      if (c.estado !== 'pendiente' || resultado.estado === 'pendiente') {
        await client.query('COMMIT');
        return salida(c.estado);
      }
      await client.query(
        `UPDATE venta_cobros SET estado = $2, id_proveedor = $3, actualizado_en = now() WHERE id = $1`,
        [cobroId, resultado.estado, resultado.idProveedor ?? null],
      );
      if (resultado.estado === 'aprobado') {
        await this.aplicarPagos(
          client,
          c.venta_id,
          [
            {
              metodo: 'mercadopago',
              monto: Number(c.monto),
              referencia: resultado.idProveedor ?? c.proveedor,
            },
          ],
          false,
          quien,
        );
      }
      await registrarAuditoria(client, {
        sedeId: c.sede_id,
        usuarioId: quien,
        accion: `venta.cobro_${resultado.estado}`,
        entidad: 'venta',
        entidadId: c.venta_id,
        detalle: { cobroId, monto: Number(c.monto) },
      });
      await client.query('COMMIT');
      return salida(resultado.estado);
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }
}
