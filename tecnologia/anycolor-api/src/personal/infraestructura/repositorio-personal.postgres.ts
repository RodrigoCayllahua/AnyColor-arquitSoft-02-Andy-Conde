// =============================================================
// INFRAESTRUCTURA · Personal en PostgreSQL (tabla usuarios, rol distinto de CLIENTE)
// =============================================================
import { ConflictException } from '@nestjs/common';
import type { Pool } from 'pg';
import type { UsuarioToken } from '../../auth/autorizacion';
import { registrarAuditoria } from '../../compartido/auditoria';
import {
  DIAS_PAPELERA,
  type DatosPersonal,
  type MiembroEquipo,
  type Personal,
  type RepositorioPersonal,
} from '../dominio/personal';

const COLUMNAS = `u.id, u.alias, u.nombres, u.apellidos, u.nombre, u.dni, u.email, u.rol,
  u.sede_id AS "sedeId", s.nombre AS sede,
  u.porcentaje_comision::float AS "porcentajeComision",
  u.porcentaje_comision_productos::float AS "porcentajeComisionProductos",
  to_char(u.hora_entrada, 'HH24:MI') AS "horaEntrada",
  to_char(u.hora_salida, 'HH24:MI') AS "horaSalida",
  u.dia_descanso AS "diaDescanso", u.telefono, u.eliminado_en AS "eliminadoEn"`;
const DESDE = `FROM usuarios u LEFT JOIN sedes s ON s.id = u.sede_id`;

/** Traduce las violaciones de unicidad a un 409 con mensaje claro. */
function traducirDuplicado(e: unknown): never {
  const { code, constraint } = e as { code?: string; constraint?: string };
  if (code === '23505') {
    if (constraint === 'ux_usuarios_alias')
      throw new ConflictException('Ese alias ya está en uso');
    if (constraint === 'ux_usuarios_dni')
      throw new ConflictException('Ese DNI ya está registrado');
    if (constraint === 'usuarios_email_key')
      throw new ConflictException('Ese correo ya está registrado');
  }
  throw e;
}

// Campo de la API -> columna
const COLUMNA_DE: Record<keyof DatosPersonal, string> = {
  alias: 'alias',
  nombres: 'nombres',
  apellidos: 'apellidos',
  dni: 'dni',
  rol: 'rol',
  sedeId: 'sede_id',
  porcentajeComision: 'porcentaje_comision',
  porcentajeComisionProductos: 'porcentaje_comision_productos',
  horaEntrada: 'hora_entrada',
  horaSalida: 'hora_salida',
  diaDescanso: 'dia_descanso',
  telefono: 'telefono',
};

export class RepositorioPersonalPostgres implements RepositorioPersonal {
  constructor(private readonly pool: Pool) {}

  async listar(filtro: { sedeId: string | null; q?: string }) {
    const texto = filtro.q?.trim();
    const patron = texto ? `%${texto.replace(/[\\%_]/g, '\\$&')}%` : null;
    const { rows } = await this.pool.query<Personal>(
      `SELECT ${COLUMNAS} ${DESDE}
       WHERE u.rol <> 'CLIENTE' AND u.eliminado_en IS NULL
         AND ($1::uuid IS NULL OR u.sede_id = $1)
         AND ($2::text IS NULL OR u.nombre ILIKE $2 OR u.alias ILIKE $2 OR u.dni ILIKE $2)
       ORDER BY s.nombre NULLS FIRST, u.rol, u.nombre`,
      [filtro.sedeId, patron],
    );
    return rows;
  }

  async equipo(sedeId: string | null) {
    const { rows } = await this.pool.query<MiembroEquipo>(
      `SELECT id, alias, nombre, rol, sede_id AS "sedeId" FROM usuarios
       WHERE rol <> 'CLIENTE' AND eliminado_en IS NULL AND ($1::uuid IS NULL OR sede_id = $1)
       ORDER BY nombre`,
      [sedeId],
    );
    return rows;
  }

  async buscar(id: string, incluirEliminados = false) {
    const { rows } = await this.pool.query<Personal>(
      `SELECT ${COLUMNAS} ${DESDE}
       WHERE u.id = $1 AND u.rol <> 'CLIENTE'
         AND ($2::boolean OR u.eliminado_en IS NULL)
         AND (u.eliminado_en IS NULL OR u.eliminado_en > now() - make_interval(days => ${DIAS_PAPELERA}))`,
      [id, incluirEliminados],
    );
    return rows[0] ?? null;
  }

  async crear(
    d: DatosPersonal & { hashClave: string; email: string },
    actor: UsuarioToken,
  ) {
    try {
      const { rows } = await this.pool.query<{ id: string }>(
        `INSERT INTO usuarios (alias, nombres, apellidos, nombre, dni, email, hash_clave, rol, sede_id,
           porcentaje_comision, porcentaje_comision_productos, hora_entrada, hora_salida,
           dia_descanso, telefono, debe_cambiar_clave)
         VALUES ($1, $2, $3, $2 || ' ' || $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, true)
         RETURNING id`,
        [
          d.alias,
          d.nombres,
          d.apellidos,
          d.dni,
          d.email,
          d.hashClave,
          d.rol,
          d.sedeId,
          d.porcentajeComision,
          d.porcentajeComisionProductos,
          d.horaEntrada,
          d.horaSalida,
          d.diaDescanso,
          d.telefono,
        ],
      );
      await registrarAuditoria(this.pool, {
        sedeId: d.sedeId,
        usuarioId: actor.sub,
        accion: 'personal.crear',
        entidad: 'usuario',
        entidadId: rows[0].id,
        detalle: { alias: d.alias, rol: d.rol },
      });
      return await this.buscar(rows[0].id);
    } catch (e) {
      return traducirDuplicado(e);
    }
  }

  async actualizar(
    id: string,
    cambios: Partial<DatosPersonal>,
    actor: UsuarioToken,
  ) {
    const sets: string[] = [];
    const valores: unknown[] = [id];
    for (const [campo, valor] of Object.entries(cambios) as [
      keyof DatosPersonal,
      unknown,
    ][]) {
      if (valor === undefined) continue;
      valores.push(valor);
      sets.push(`${COLUMNA_DE[campo]} = $${valores.length}`);
    }
    // El nombre completo se mantiene al día con nombres + apellidos
    if (cambios.nombres !== undefined || cambios.apellidos !== undefined)
      sets.push(
        `nombre = trim(COALESCE(nombres, '') || ' ' || COALESCE(apellidos, ''))`,
      );
    if (cambios.dni !== undefined) sets.push(`email = dni || '@anycolor.pe'`);
    if (sets.length) {
      try {
        await this.pool.query(
          `UPDATE usuarios SET ${sets.join(', ')} WHERE id = $1`,
          valores,
        );
      } catch (e) {
        traducirDuplicado(e);
      }
    }
    await registrarAuditoria(this.pool, {
      sedeId: cambios.sedeId ?? actor.sedeId,
      usuarioId: actor.sub,
      accion: 'personal.editar',
      entidad: 'usuario',
      entidadId: id,
      detalle: {
        campos: Object.keys(cambios).filter(
          (k) => cambios[k as keyof DatosPersonal] !== undefined,
        ),
      },
    });
    return await this.buscar(id);
  }

  async ocultar(id: string, actor: UsuarioToken) {
    await this.pool.query(
      'UPDATE usuarios SET eliminado_en = now() WHERE id = $1 AND eliminado_en IS NULL',
      [id],
    );
    await registrarAuditoria(this.pool, {
      sedeId: actor.sedeId,
      usuarioId: actor.sub,
      accion: 'personal.eliminar',
      entidad: 'usuario',
      entidadId: id,
    });
  }

  async papelera(sedeId: string | null) {
    const { rows } = await this.pool.query<Personal>(
      `SELECT ${COLUMNAS} ${DESDE}
       WHERE u.rol <> 'CLIENTE' AND u.eliminado_en IS NOT NULL
         AND u.eliminado_en > now() - make_interval(days => ${DIAS_PAPELERA})
         AND ($1::uuid IS NULL OR u.sede_id = $1)
       ORDER BY u.eliminado_en DESC`,
      [sedeId],
    );
    return rows;
  }

  async restaurar(id: string, actor: UsuarioToken) {
    const r = await this.pool.query(
      `UPDATE usuarios SET eliminado_en = NULL
       WHERE id = $1 AND rol <> 'CLIENTE' AND eliminado_en IS NOT NULL
         AND eliminado_en > now() - make_interval(days => ${DIAS_PAPELERA})`,
      [id],
    );
    if (!r.rowCount) return false;
    await registrarAuditoria(this.pool, {
      sedeId: actor.sedeId,
      usuarioId: actor.sub,
      accion: 'personal.restaurar',
      entidad: 'usuario',
      entidadId: id,
    });
    return true;
  }
}
