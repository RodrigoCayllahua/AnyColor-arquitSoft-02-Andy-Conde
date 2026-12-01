// =============================================================
// INFRAESTRUCTURA · Clientas en PostgreSQL (tabla usuarios con rol CLIENTE)
// =============================================================
import { ConflictException } from '@nestjs/common';
import type { Pool } from 'pg';
import type { UsuarioToken } from '../../auth/autorizacion';
import { registrarAuditoria } from '../../compartido/auditoria';
import {
  DIAS_PAPELERA_CLIENTAS,
  type Clienta,
  type DatosClienta,
  type FichaClienta,
  type MovimientoPuntos,
  type RepositorioClientas,
} from '../dominio/clienta';
import { BONO_BIENVENIDA, puntosASoles } from '../dominio/puntos';

const COLUMNAS = `id, nombre, dni, email, telefono, puntos, eliminado_en AS "eliminadoEn"`;
const VIGENTE = `eliminado_en IS NULL`;

function traducirDuplicado(e: unknown): never {
  const { code, constraint } = e as { code?: string; constraint?: string };
  if (code === '23505') {
    if (constraint === 'ux_usuarios_dni')
      throw new ConflictException('Ese DNI ya está registrado');
    if (constraint === 'usuarios_email_key')
      throw new ConflictException('Ese correo ya está registrado');
  }
  throw e;
}

export class RepositorioClientasPostgres implements RepositorioClientas {
  constructor(private readonly pool: Pool) {}

  async crear(
    d: DatosClienta & { hashClave: string },
    actor: UsuarioToken,
  ): Promise<Clienta> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO usuarios (nombre, dni, email, hash_clave, rol, telefono, debe_cambiar_clave)
         VALUES ($1, $2, $3, $4, 'CLIENTE', $5, true) RETURNING id`,
        [d.nombre, d.dni, d.email, d.hashClave, d.telefono],
      );
      await client.query(
        `INSERT INTO puntos_movimientos (cliente_id, tipo, puntos, detalle)
         VALUES ($1, 'bono', $2, 'Bono de bienvenida')`,
        [rows[0].id, BONO_BIENVENIDA],
      );
      await registrarAuditoria(client, {
        sedeId: actor.sedeId,
        usuarioId: actor.sub,
        accion: 'clienta.crear',
        entidad: 'usuario',
        entidadId: rows[0].id,
      });
      await client.query('COMMIT');
      return await this.buscar(rows[0].id);
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      return traducirDuplicado(e);
    } finally {
      client.release();
    }
  }

  async actualizar(
    id: string,
    cambios: Partial<DatosClienta>,
    actor: UsuarioToken,
  ) {
    const columnas: Record<keyof DatosClienta, string> = {
      nombre: 'nombre',
      dni: 'dni',
      email: 'email',
      telefono: 'telefono',
    };
    const sets: string[] = [];
    const valores: unknown[] = [id];
    for (const [campo, valor] of Object.entries(cambios) as [
      keyof DatosClienta,
      unknown,
    ][]) {
      if (valor === undefined) continue;
      valores.push(valor);
      sets.push(`${columnas[campo]} = $${valores.length}`);
    }
    if (sets.length) {
      try {
        const r = await this.pool.query(
          `UPDATE usuarios SET ${sets.join(', ')}
           WHERE id = $1 AND rol = 'CLIENTE' AND ${VIGENTE}`,
          valores,
        );
        if (!r.rowCount) return null;
      } catch (e) {
        traducirDuplicado(e);
      }
    }
    const c = await this.buscar(id);
    if (c)
      await registrarAuditoria(this.pool, {
        sedeId: actor.sedeId,
        usuarioId: actor.sub,
        accion: 'clienta.editar',
        entidad: 'usuario',
        entidadId: id,
        detalle: { campos: Object.keys(cambios) },
      });
    return c;
  }

  async buscar(id: string) {
    const { rows } = await this.pool.query<Clienta>(
      `SELECT ${COLUMNAS} FROM usuarios WHERE id = $1 AND rol = 'CLIENTE' AND ${VIGENTE}`,
      [id],
    );
    return rows[0] ?? null;
  }

  async ocultar(id: string, actor: UsuarioToken) {
    const r = await this.pool.query(
      `UPDATE usuarios SET eliminado_en = now()
       WHERE id = $1 AND rol = 'CLIENTE' AND ${VIGENTE}`,
      [id],
    );
    if (!r.rowCount) return false;
    await registrarAuditoria(this.pool, {
      sedeId: actor.sedeId,
      usuarioId: actor.sub,
      accion: 'clienta.eliminar',
      entidad: 'usuario',
      entidadId: id,
    });
    return true;
  }

  async papelera() {
    const { rows } = await this.pool.query<Clienta>(
      `SELECT ${COLUMNAS} FROM usuarios
       WHERE rol = 'CLIENTE' AND eliminado_en > now() - make_interval(days => ${DIAS_PAPELERA_CLIENTAS})
       ORDER BY eliminado_en DESC`,
    );
    return rows;
  }

  async restaurar(id: string, actor: UsuarioToken) {
    const r = await this.pool.query(
      `UPDATE usuarios SET eliminado_en = NULL
       WHERE id = $1 AND rol = 'CLIENTE'
         AND eliminado_en > now() - make_interval(days => ${DIAS_PAPELERA_CLIENTAS})`,
      [id],
    );
    if (!r.rowCount) return false;
    await registrarAuditoria(this.pool, {
      sedeId: actor.sedeId,
      usuarioId: actor.sub,
      accion: 'clienta.restaurar',
      entidad: 'usuario',
      entidadId: id,
    });
    return true;
  }

  async restablecerClave(id: string, hashClave: string, actor: UsuarioToken) {
    const r = await this.pool.query(
      `UPDATE usuarios SET hash_clave = $2, debe_cambiar_clave = true
       WHERE id = $1 AND rol = 'CLIENTE' AND ${VIGENTE}`,
      [id, hashClave],
    );
    if (!r.rowCount) return false;
    await registrarAuditoria(this.pool, {
      sedeId: actor.sedeId,
      usuarioId: actor.sub,
      accion: 'clienta.restablecer_clave',
      entidad: 'usuario',
      entidadId: id,
    });
    return true;
  }

  async qrDe(id: string) {
    const { rows } = await this.pool.query<{ qr_token: string }>(
      `SELECT qr_token FROM usuarios WHERE id = $1 AND rol = 'CLIENTE' AND ${VIGENTE}`,
      [id],
    );
    return rows[0]?.qr_token ?? null;
  }

  async ficha(
    filtro: { id?: string; qrToken?: string },
    sedeId: string | null,
  ): Promise<FichaClienta | null> {
    const { rows } = await this.pool.query<Clienta & { qr_token: string }>(
      `SELECT ${COLUMNAS}, qr_token FROM usuarios
       WHERE rol = 'CLIENTE' AND ${VIGENTE}
         AND ($1::uuid IS NULL OR id = $1) AND ($2::text IS NULL OR qr_token = $2)
         AND ($1::uuid IS NOT NULL OR $2::text IS NOT NULL)`,
      [filtro.id ?? null, filtro.qrToken ?? null],
    );
    const c = rows[0];
    if (!c) return null;
    // El personal de sede solo ve lo ocurrido en su sede
    const [citas, compras] = await Promise.all([
      this.pool.query(
        `SELECT c.id, c.inicio, c.estado, s.nombre AS servicio, e.nombre AS estilista, se.nombre AS sede
         FROM citas c JOIN servicios s ON s.id = c.servicio_id
         JOIN usuarios e ON e.id = c.estilista_id JOIN sedes se ON se.id = c.sede_id
         WHERE c.cliente_id = $1 AND ($2::uuid IS NULL OR c.sede_id = $2)
         ORDER BY c.inicio DESC LIMIT 5`,
        [c.id, sedeId],
      ),
      this.pool.query(
        `SELECT v.id, v.correlativo, v.creado_en AS fecha, v.total::float AS total, v.estado, se.nombre AS sede
         FROM ventas v JOIN sedes se ON se.id = v.sede_id
         WHERE v.cliente_id = $1 AND ($2::uuid IS NULL OR v.sede_id = $2)
         ORDER BY v.creado_en DESC LIMIT 5`,
        [c.id, sedeId],
      ),
    ]);
    return {
      id: c.id,
      nombre: c.nombre,
      dni: c.dni,
      email: c.email,
      telefono: c.telefono,
      puntos: c.puntos,
      puntosEnSoles: puntosASoles(c.puntos),
      qrToken: c.qr_token,
      ultimasCitas: citas.rows.map((f) => ({
        ...f,
        inicio: f.inicio.toISOString(),
      })),
      ultimasCompras: compras.rows.map((f) => ({
        ...f,
        fecha: f.fecha.toISOString(),
      })),
    };
  }

  async movimientos(id: string) {
    const { rows } = await this.pool.query<MovimientoPuntos>(
      `SELECT id, tipo, puntos, saldo_despues AS "saldoDespues", detalle, venta_id AS "ventaId",
              creado_en AS fecha
       FROM puntos_movimientos WHERE cliente_id = $1 ORDER BY creado_en DESC, id LIMIT 100`,
      [id],
    );
    return rows;
  }
}
