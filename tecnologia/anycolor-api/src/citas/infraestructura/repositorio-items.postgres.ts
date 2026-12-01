// =============================================================
// INFRAESTRUCTURA · Servicios de una cita (tabla cita_servicios) con PostgreSQL
// =============================================================
import type { Pool } from 'pg';
import type {
  ItemCita,
  RepositorioItemsCita,
  Servicio,
} from '../dominio/contratos';
import { HorarioOcupadoError } from '../dominio/errores';
import type { Cita } from '../dominio/modelos/cita.modelo';

interface FilaItem {
  id: string;
  servicio_id: string;
  nombre: string;
  precio: string;
  duracion_min: number;
  orden: number;
  origen: ItemCita['origen'];
  agregado_por: string | null;
  estado_pago: ItemCita['estadoPago'];
}

const SELECT = `
  SELECT cs.id, cs.servicio_id, sv.nombre, cs.precio, cs.duracion_min, cs.orden,
         cs.origen, cs.agregado_por, cs.estado_pago
  FROM cita_servicios cs JOIN servicios sv ON sv.id = cs.servicio_id`;

const aItem = (f: FilaItem): ItemCita => ({
  id: f.id,
  servicioId: f.servicio_id,
  nombre: f.nombre,
  precio: Number(f.precio),
  duracionMin: f.duracion_min,
  orden: f.orden,
  origen: f.origen,
  agregadoPor: f.agregado_por,
  estadoPago: f.estado_pago,
});

export class RepositorioItemsPostgres implements RepositorioItemsCita {
  constructor(private readonly pool: Pool) {}

  async listar(citaId: string): Promise<ItemCita[]> {
    const { rows } = await this.pool.query<FilaItem>(
      `${SELECT} WHERE cs.cita_id = $1 ORDER BY cs.orden, cs.creado_en`,
      [citaId],
    );
    return rows.map(aItem);
  }

  async obtener(citaId: string, itemId: string): Promise<ItemCita | null> {
    const { rows } = await this.pool.query<FilaItem>(
      `${SELECT} WHERE cs.cita_id = $1 AND cs.id = $2`,
      [citaId, itemId],
    );
    return rows[0] ? aItem(rows[0]) : null;
  }

  async agregar(
    cita: Cita,
    servicio: Servicio,
    usuarioId: string,
  ): Promise<ItemCita> {
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      const { rows } = await db.query<{ id: string }>(
        `INSERT INTO cita_servicios (cita_id, servicio_id, precio, duracion_min, orden, origen, agregado_por, estado_pago)
         VALUES ($1, $2, $3, $4,
                 COALESCE((SELECT max(orden) FROM cita_servicios WHERE cita_id = $1), 0) + 1,
                 'agregado', $5, 'por_cobrar')
         RETURNING id`,
        [
          cita.id,
          servicio.id,
          servicio.precio,
          servicio.duracionMin,
          usuarioId,
        ],
      );
      // La cita dura más: PostgreSQL (EXCLUDE) es la guardia final contra cruces
      await db.query(
        `UPDATE citas SET fin = fin + make_interval(mins => $2) WHERE id = $1`,
        [cita.id, servicio.duracionMin],
      );
      await db.query('COMMIT');
      return (await this.obtener(cita.id, rows[0].id))!;
    } catch (e) {
      await db.query('ROLLBACK').catch(() => undefined);
      if ((e as { code?: string }).code === '23P01')
        throw new HorarioOcupadoError(
          'El servicio extra se cruza con la siguiente cita',
        );
      throw e;
    } finally {
      db.release();
    }
  }

  async quitar(cita: Cita, item: ItemCita): Promise<void> {
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      const { rowCount } = await db.query(
        `DELETE FROM cita_servicios
         WHERE id = $1 AND cita_id = $2 AND origen = 'agregado' AND estado_pago <> 'cobrado'`,
        [item.id, cita.id],
      );
      if (rowCount)
        await db.query(
          `UPDATE citas SET fin = fin - make_interval(mins => $2) WHERE id = $1`,
          [cita.id, item.duracionMin],
        );
      await db.query('COMMIT');
    } catch (e) {
      await db.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      db.release();
    }
  }
}
