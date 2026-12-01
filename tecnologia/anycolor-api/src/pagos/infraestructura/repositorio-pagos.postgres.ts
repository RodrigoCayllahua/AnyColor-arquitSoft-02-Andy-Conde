import type { Pool } from 'pg';
import { registrarAuditoria } from '../../compartido/auditoria';
import {
  generarCodigoPago,
  type CitaPorPagar,
  type EstadoPago,
  type Pago,
  type ReciboPago,
  type RepositorioPagos,
} from '../dominio/pago';

interface FilaPago {
  id: string;
  cita_id: string;
  cliente_id: string;
  monto: string;
  proveedor: Pago['proveedor'];
  estado: EstadoPago;
  id_proveedor: string | null;
  codigo: string | null;
}

export class RepositorioPagosPostgres implements RepositorioPagos {
  constructor(private readonly pool: Pool) {}

  async citaPorPagar(citaId: string): Promise<CitaPorPagar | null> {
    const { rows } = await this.pool.query<{
      id: string;
      cliente_id: string;
      estado: string;
      servicio: string;
      precio: string;
    }>(
      // Monto = suma de los servicios RESERVADOS (los extras de la atención se cobran en caja)
      `SELECT c.id, c.cliente_id, c.estado,
              COALESCE((SELECT string_agg(sv.nombre, ' + ' ORDER BY cs.orden)
                        FROM cita_servicios cs JOIN servicios sv ON sv.id = cs.servicio_id
                        WHERE cs.cita_id = c.id AND cs.origen = 'reserva'), s.nombre) AS servicio,
              COALESCE((SELECT sum(cs.precio) FROM cita_servicios cs
                        WHERE cs.cita_id = c.id AND cs.origen = 'reserva'),
                       COALESCE(s.precio_oferta, s.precio)) AS precio
       FROM citas c JOIN servicios s ON s.id = c.servicio_id WHERE c.id = $1`,
      [citaId],
    );
    const f = rows[0];
    return f
      ? {
          id: f.id,
          clienteId: f.cliente_id,
          estado: f.estado,
          servicio: f.servicio,
          precio: Number(f.precio),
        }
      : null;
  }

  async tienePagoAprobado(citaId: string): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `SELECT 1 FROM pagos WHERE cita_id = $1 AND estado = 'aprobado'`,
      [citaId],
    );
    return (rowCount ?? 0) > 0;
  }

  async crear(p: Pago): Promise<void> {
    await this.pool.query(
      `INSERT INTO pagos (id, cita_id, cliente_id, monto, proveedor, estado, id_proveedor, codigo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        p.id,
        p.citaId,
        p.clienteId,
        p.monto,
        p.proveedor,
        p.estado,
        p.idProveedor,
        p.codigo,
      ],
    );
  }

  async buscar(id: string): Promise<Pago | null> {
    const { rows } = await this.pool.query<FilaPago>(
      'SELECT * FROM pagos WHERE id = $1',
      [id],
    );
    const f = rows[0];
    return f
      ? {
          id: f.id,
          citaId: f.cita_id,
          clienteId: f.cliente_id,
          monto: Number(f.monto),
          proveedor: f.proveedor,
          estado: f.estado,
          idProveedor: f.id_proveedor,
          codigo: f.codigo,
        }
      : null;
  }

  async correoCliente(clienteId: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ email: string }>(
      'SELECT email FROM usuarios WHERE id = $1 AND eliminado_en IS NULL',
      [clienteId],
    );
    return rows[0]?.email ?? null;
  }

  async recibo(id: string) {
    const { rows } = await this.pool.query<{
      id: string;
      cliente_id: string;
      codigo: string | null;
      monto: string;
      estado: EstadoPago;
      fecha: Date;
      cita_id: string;
      inicio: Date;
      servicio: string;
      estilista: string;
      sede: string;
    }>(
      `SELECT p.id, p.cliente_id, p.codigo, p.monto, p.estado, p.actualizado_en AS fecha,
              c.id AS cita_id, c.inicio,
              COALESCE((SELECT string_agg(sv.nombre, ' + ' ORDER BY cs.orden)
                        FROM cita_servicios cs JOIN servicios sv ON sv.id = cs.servicio_id
                        WHERE cs.cita_id = c.id AND cs.origen = 'reserva'), s.nombre) AS servicio,
              e.nombre AS estilista, se.nombre AS sede
       FROM pagos p
       JOIN citas c ON c.id = p.cita_id
       JOIN servicios s ON s.id = c.servicio_id
       JOIN usuarios e ON e.id = c.estilista_id
       JOIN sedes se ON se.id = c.sede_id
       WHERE p.id = $1`,
      [id],
    );
    const f = rows[0];
    if (!f) return null;
    const recibo: ReciboPago & { clienteId: string } = {
      clienteId: f.cliente_id,
      pagoId: f.id,
      codigo: f.codigo,
      monto: Number(f.monto),
      fecha: f.fecha.toISOString(),
      estado: f.estado,
      cita: {
        id: f.cita_id,
        servicio: f.servicio,
        estilista: f.estilista,
        sede: f.sede,
        inicio: f.inicio.toISOString(),
      },
    };
    return recibo;
  }

  async actualizarEstado(
    id: string,
    estado: EstadoPago,
    idProveedor: string | null,
  ) {
    // Al aprobarse se asigna un código único; si justo choca con otro, se genera uno nuevo
    for (let intento = 0; intento < 5; intento++) {
      try {
        await this.pool.query(
          `UPDATE pagos SET estado = $2, id_proveedor = COALESCE($3, id_proveedor),
                  codigo = COALESCE(codigo, $4), actualizado_en = now()
           WHERE id = $1`,
          [
            id,
            estado,
            idProveedor,
            estado === 'aprobado' ? generarCodigoPago() : null,
          ],
        );
        if (estado === 'aprobado') {
          // El adelanto cubre los servicios reservados: dejan de estar "por cobrar"
          await this.pool.query(
            `UPDATE cita_servicios SET estado_pago = 'adelantado'
             WHERE origen = 'reserva' AND estado_pago = 'por_cobrar'
               AND cita_id = (SELECT cita_id FROM pagos WHERE id = $1)`,
            [id],
          );
          await this.auditarAprobado(id);
        }
        return;
      } catch (e) {
        const { code, constraint } = e as {
          code?: string;
          constraint?: string;
        };
        if (code === '23505' && constraint === 'pagos_codigo_key') continue;
        // 23505: la cita ya tenía otro pago aprobado (índice único). No se aprueba dos veces.
        if (code !== '23505') throw e;
        return;
      }
    }
  }

  /** Anota en la bitácora que el pago de una cita fue aprobado. */
  private async auditarAprobado(pagoId: string) {
    const { rows } = await this.pool.query<{
      cliente_id: string;
      sede_id: string;
      cita_id: string;
      monto: string;
    }>(
      `SELECT p.cliente_id, c.sede_id, p.cita_id, p.monto
       FROM pagos p JOIN citas c ON c.id = p.cita_id WHERE p.id = $1`,
      [pagoId],
    );
    const f = rows[0];
    if (!f) return;
    await registrarAuditoria(this.pool, {
      sedeId: f.sede_id,
      usuarioId: f.cliente_id,
      accion: 'pago.aprobado',
      entidad: 'pago',
      entidadId: pagoId,
      detalle: { citaId: f.cita_id, monto: Number(f.monto) },
    });
  }
}
