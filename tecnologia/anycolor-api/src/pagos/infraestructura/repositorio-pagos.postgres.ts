import type { Pool } from 'pg';
import { registrarAuditoria } from '../../compartido/auditoria';
import type {
  CitaPorPagar,
  EstadoPago,
  Pago,
  RepositorioPagos,
} from '../dominio/pago';

interface FilaPago {
  id: string;
  cita_id: string;
  cliente_id: string;
  monto: string;
  proveedor: Pago['proveedor'];
  estado: EstadoPago;
  id_proveedor: string | null;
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
      `SELECT c.id, c.cliente_id, c.estado, s.nombre AS servicio, COALESCE(s.precio_oferta, s.precio) AS precio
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
      `INSERT INTO pagos (id, cita_id, cliente_id, monto, proveedor, estado, id_proveedor)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        p.id,
        p.citaId,
        p.clienteId,
        p.monto,
        p.proveedor,
        p.estado,
        p.idProveedor,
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
        }
      : null;
  }

  async actualizarEstado(
    id: string,
    estado: EstadoPago,
    idProveedor: string | null,
  ) {
    try {
      await this.pool.query(
        `UPDATE pagos SET estado = $2, id_proveedor = COALESCE($3, id_proveedor), actualizado_en = now()
         WHERE id = $1`,
        [id, estado, idProveedor],
      );
      if (estado === 'aprobado') await this.auditarAprobado(id);
    } catch (e) {
      // 23505: la cita ya tenía otro pago aprobado (índice único). No se aprueba dos veces.
      if ((e as { code?: string }).code !== '23505') throw e;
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
