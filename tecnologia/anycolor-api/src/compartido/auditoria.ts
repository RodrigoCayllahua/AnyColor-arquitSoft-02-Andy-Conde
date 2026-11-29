// =============================================================
// Bitácora de auditoría (EQ-06): quién hizo qué y cuándo.
// Recibe el pool o un client de una transacción, así la anotación entra en la misma
// transacción que la operación auditada.
// =============================================================
import type { Pool, PoolClient } from 'pg';

export interface EntradaAuditoria {
  sedeId: string | null;
  usuarioId: string | null;
  accion: string;
  entidad: string;
  entidadId?: string | null;
  detalle?: Record<string, unknown>;
}

export async function registrarAuditoria(
  db: Pick<Pool | PoolClient, 'query'>,
  e: EntradaAuditoria,
): Promise<void> {
  await db.query(
    `INSERT INTO auditoria (sede_id, usuario_id, accion, entidad, entidad_id, detalle)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      e.sedeId,
      e.usuarioId,
      e.accion,
      e.entidad,
      e.entidadId ?? null,
      JSON.stringify(e.detalle ?? {}),
    ],
  );
}
