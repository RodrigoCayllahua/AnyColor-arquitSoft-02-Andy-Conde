// =============================================================
// INFRAESTRUCTURA · Asistencia en PostgreSQL
// =============================================================
import type { Pool } from 'pg';
import { ReglaNegocioError } from '../../citas/dominio/errores';
import { registrarAuditoria } from '../../compartido/auditoria';
import {
  esTardanzaMayor,
  type Jornada,
  type MarcaAsistencia,
  type PersonalMarcable,
  type RepositorioAsistencia,
  type ResumenHorasExtra,
} from '../dominio/asistencia';

const SELECT_MARCA = `SELECT a.id, a.personal_id, u.nombre AS personal, u.alias, a.sede_id,
    to_char(a.fecha, 'YYYY-MM-DD') AS fecha,
    to_char(a.entrada, 'HH24:MI') AS entrada, to_char(a.salida, 'HH24:MI') AS salida,
    a.tardanza_min, a.horas_programadas, a.horas_trabajadas, a.horas_extra, a.observacion
  FROM asistencia a JOIN usuarios u ON u.id = a.personal_id`;

interface FilaMarca {
  id: string;
  personal_id: string;
  personal: string;
  alias: string | null;
  sede_id: string;
  fecha: string;
  entrada: string | null;
  salida: string | null;
  tardanza_min: number;
  horas_programadas: string;
  horas_trabajadas: string;
  horas_extra: string;
  observacion: string | null;
}

const aMarca = (f: FilaMarca): MarcaAsistencia => ({
  id: f.id,
  personalId: f.personal_id,
  personal: f.personal,
  alias: f.alias,
  sedeId: f.sede_id,
  fecha: f.fecha,
  entrada: f.entrada,
  salida: f.salida,
  tardanzaMin: f.tardanza_min,
  tardanzaMayor: esTardanzaMayor(f.tardanza_min),
  horasProgramadas: Number(f.horas_programadas),
  horasTrabajadas: Number(f.horas_trabajadas),
  horasExtra: Number(f.horas_extra),
  observacion: f.observacion,
});

export class RepositorioAsistenciaPostgres implements RepositorioAsistencia {
  constructor(private readonly pool: Pool) {}

  async personal(id: string) {
    const { rows } = await this.pool.query<{
      id: string;
      nombre: string;
      sede_id: string;
      hora_entrada: string | null;
      hora_salida: string | null;
      dia_descanso: number | null;
    }>(
      `SELECT id, nombre, sede_id, to_char(hora_entrada, 'HH24:MI') AS hora_entrada,
              to_char(hora_salida, 'HH24:MI') AS hora_salida, dia_descanso
       FROM usuarios WHERE id = $1 AND rol <> 'CLIENTE' AND eliminado_en IS NULL
         AND sede_id IS NOT NULL`,
      [id],
    );
    const f = rows[0];
    return f
      ? ({
          id: f.id,
          nombre: f.nombre,
          sedeId: f.sede_id,
          horaEntrada: f.hora_entrada,
          horaSalida: f.hora_salida,
          diaDescanso: f.dia_descanso,
        } satisfies PersonalMarcable)
      : null;
  }

  async marca(personalId: string, fecha: string) {
    const { rows } = await this.pool.query<FilaMarca>(
      `${SELECT_MARCA} WHERE a.personal_id = $1 AND a.fecha = $2::date`,
      [personalId, fecha],
    );
    return rows[0] ? aMarca(rows[0]) : null;
  }

  async registrarEntrada(
    p: PersonalMarcable,
    fecha: string,
    entrada: string,
    tardanzaMin: number,
    horasProgramadas: number,
    actorId: string,
  ) {
    try {
      const { rows } = await this.pool.query<{ id: string }>(
        `INSERT INTO asistencia (personal_id, sede_id, fecha, entrada, tardanza_min, horas_programadas, creado_por)
         VALUES ($1, $2, $3::date, $4::time, $5, $6, $7) RETURNING id`,
        [
          p.id,
          p.sedeId,
          fecha,
          entrada,
          tardanzaMin,
          horasProgramadas,
          actorId,
        ],
      );
      await registrarAuditoria(this.pool, {
        sedeId: p.sedeId,
        usuarioId: actorId,
        accion: 'asistencia.entrada',
        entidad: 'asistencia',
        entidadId: rows[0].id,
        detalle: { personalId: p.id, fecha, entrada, tardanzaMin },
      });
      return (await this.marca(p.id, fecha))!;
    } catch (e) {
      if ((e as { code?: string }).code === '23505')
        throw new ReglaNegocioError('Ya hay una entrada registrada hoy');
      throw e;
    }
  }

  async registrarSalida(
    p: PersonalMarcable,
    fecha: string,
    salida: string,
    j: Jornada,
    actorId: string,
  ) {
    await this.pool.query(
      `UPDATE asistencia SET salida = $3::time, horas_trabajadas = $4, horas_extra = $5,
         horas_programadas = $6
       WHERE personal_id = $1 AND fecha = $2::date`,
      [
        p.id,
        fecha,
        salida,
        j.horasTrabajadas,
        j.horasExtra,
        j.horasProgramadas,
      ],
    );
    await registrarAuditoria(this.pool, {
      sedeId: p.sedeId,
      usuarioId: actorId,
      accion: 'asistencia.salida',
      entidad: 'asistencia',
      entidadId: p.id,
      detalle: { personalId: p.id, fecha, salida, horasExtra: j.horasExtra },
    });
    return (await this.marca(p.id, fecha))!;
  }

  async listar(f: {
    sedeId: string | null;
    desde: string;
    hasta: string;
    personalId?: string;
  }) {
    const { rows } = await this.pool.query<FilaMarca>(
      `${SELECT_MARCA}
       WHERE ($1::uuid IS NULL OR a.sede_id = $1)
         AND a.fecha BETWEEN $2::date AND $3::date
         AND ($4::uuid IS NULL OR a.personal_id = $4)
       ORDER BY a.fecha DESC, u.nombre`,
      [f.sedeId, f.desde, f.hasta, f.personalId ?? null],
    );
    return rows.map(aMarca);
  }

  async horasExtra(f: {
    sedeId: string | null;
    desde: string;
    hasta: string;
    personalId?: string;
  }) {
    const { rows } = await this.pool.query(
      `SELECT u.id AS personal_id, u.nombre AS personal, u.alias, u.sede_id,
              count(*)::int AS dias,
              count(*) FILTER (WHERE a.tardanza_min > 0)::int AS tardanzas,
              count(*) FILTER (WHERE a.tardanza_min > 10)::int AS mayores,
              COALESCE(sum(a.tardanza_min), 0)::int AS minutos_tarde,
              COALESCE(sum(a.horas_programadas), 0)::float AS programadas,
              COALESCE(sum(a.horas_trabajadas), 0)::float AS trabajadas,
              COALESCE(sum(a.horas_extra), 0)::float AS extra
       FROM asistencia a JOIN usuarios u ON u.id = a.personal_id
       WHERE ($1::uuid IS NULL OR a.sede_id = $1)
         AND a.fecha BETWEEN $2::date AND $3::date
         AND ($4::uuid IS NULL OR a.personal_id = $4)
         AND a.salida IS NOT NULL
       GROUP BY u.id, u.nombre, u.alias, u.sede_id
       ORDER BY u.nombre`,
      [f.sedeId, f.desde, f.hasta, f.personalId ?? null],
    );
    return rows.map((r): ResumenHorasExtra => ({
      personalId: r.personal_id,
      personal: r.personal,
      alias: r.alias,
      sedeId: r.sede_id,
      diasAsistidos: r.dias,
      tardanzas: r.tardanzas,
      tardanzasMayores: r.mayores,
      minutosTarde: r.minutos_tarde,
      horasProgramadas: Math.round(r.programadas * 100) / 100,
      horasTrabajadas: Math.round(r.trabajadas * 100) / 100,
      horasExtra: Math.round(r.extra * 100) / 100,
      saldoHoras: Math.round((r.trabajadas - r.programadas) * 100) / 100,
    }));
  }
}
