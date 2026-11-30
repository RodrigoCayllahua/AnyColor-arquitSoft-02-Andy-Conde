// =============================================================
// INFRAESTRUCTURA · RepositorioCitas implementado con PostgreSQL (patrón Repository)
// =============================================================
import type { Pool } from 'pg';
import type {
  AtencionVista,
  CitaVista,
  RepositorioCitas,
} from '../dominio/contratos';
import { HorarioOcupadoError } from '../dominio/errores';
import { Cita, type EstadoCita } from '../dominio/modelos/cita.modelo';
import { RangoHorario } from '../dominio/modelos/rango-horario';

interface FilaCita {
  id: string;
  sede_id: string;
  cliente_id: string;
  estilista_id: string;
  sillon_id: string;
  servicio_id: string;
  inicio: Date;
  fin: Date;
  estado: EstadoCita;
}

// Detalle de la venta de caja de la cita (null si aún no se atendió)
const ATENCION = `
  (SELECT json_build_object(
      'ventaId', v.id, 'fecha', v.creado_en, 'total', v.total::float,
      'adelanto', v.adelanto::float, 'saldo', v.saldo::float, 'metodoPago', v.metodo_pago,
      'items', COALESCE((SELECT json_agg(json_build_object(
          'descripcion', i.descripcion, 'cantidad', i.cantidad,
          'precioUnitario', i.precio_unitario::float, 'subtotal', i.subtotal::float)
          ORDER BY i.descripcion)
        FROM venta_items i WHERE i.venta_id = v.id), '[]'::json))
   FROM ventas v WHERE v.cita_id = c.id)`;

const selectVista = (conAtencion: boolean) => `
  SELECT c.id, c.inicio, c.fin, c.estado, s.nombre AS servicio, COALESCE(s.precio_oferta, s.precio) AS precio,
         e.nombre AS estilista, u.nombre AS cliente, se.nombre AS sede,
         (SELECT p.estado FROM pagos p WHERE p.cita_id = c.id
          ORDER BY (p.estado = 'aprobado') DESC, p.creado_en DESC LIMIT 1) AS pago,
         (SELECT p.id FROM pagos p WHERE p.cita_id = c.id AND p.estado = 'aprobado') AS pago_id,
         (SELECT p.codigo FROM pagos p WHERE p.cita_id = c.id AND p.estado = 'aprobado') AS pago_codigo
         ${conAtencion ? `, ${ATENCION} AS atencion` : ''}
  FROM citas c
  JOIN servicios s ON s.id = c.servicio_id
  JOIN usuarios e  ON e.id = c.estilista_id
  JOIN usuarios u  ON u.id = c.cliente_id
  JOIN sedes se    ON se.id = c.sede_id`;

export class RepositorioCitasPostgres implements RepositorioCitas {
  constructor(private readonly pool: Pool) {}

  async guardar(cita: Cita): Promise<void> {
    try {
      await this.pool.query(
        `INSERT INTO citas (id, sede_id, cliente_id, estilista_id, sillon_id, servicio_id, inicio, fin, estado)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          cita.id,
          cita.sedeId,
          cita.clienteId,
          cita.estilistaId,
          cita.sillonId,
          cita.servicioId,
          cita.rango.inicio,
          cita.rango.fin,
          cita.estadoActual,
        ],
      );
    } catch (e) {
      // 23P01 = la restricción EXCLUDE detectó un cruce de horario (guardia final).
      if ((e as { code?: string }).code === '23P01') {
        throw new HorarioOcupadoError(
          'El horario acaba de ser tomado por otra persona',
        );
      }
      throw e;
    }
  }

  async actualizarEstado(cita: Cita): Promise<void> {
    await this.pool.query('UPDATE citas SET estado = $2 WHERE id = $1', [
      cita.id,
      cita.estadoActual,
    ]);
  }

  async obtener(id: string): Promise<Cita | null> {
    const { rows } = await this.pool.query<FilaCita>(
      'SELECT * FROM citas WHERE id = $1',
      [id],
    );
    return rows[0] ? this.aEntidad(rows[0]) : null;
  }

  async buscarSolapadas(
    recurso: { estilistaId: string; sillonId: string },
    rango: RangoHorario,
  ): Promise<Cita[]> {
    const { rows } = await this.pool.query<FilaCita>(
      `SELECT * FROM citas
       WHERE estado <> 'cancelada'
         AND (estilista_id = $1 OR sillon_id = $2)
         AND tstzrange(inicio, fin) && tstzrange($3, $4)`,
      [recurso.estilistaId, recurso.sillonId, rango.inicio, rango.fin],
    );
    return rows.map((f) => this.aEntidad(f));
  }

  async listarAgenda(f: {
    desde: Date;
    hasta: Date;
    sedeId?: string;
    estilistaId?: string;
  }): Promise<CitaVista[]> {
    const { rows } = await this.pool.query(
      `${selectVista(false)}
       WHERE c.inicio >= $1 AND c.inicio < $2
         AND ($3::uuid IS NULL OR c.sede_id = $3)
         AND ($4::uuid IS NULL OR c.estilista_id = $4)
       ORDER BY c.inicio`,
      [f.desde, f.hasta, f.sedeId ?? null, f.estilistaId ?? null],
    );
    return rows.map(aVista);
  }

  async listarDeCliente(clienteId: string): Promise<CitaVista[]> {
    const { rows } = await this.pool.query(
      `${selectVista(true)} WHERE c.cliente_id = $1 ORDER BY c.inicio DESC`,
      [clienteId],
    );
    return rows.map(aVista);
  }

  private aEntidad(f: FilaCita): Cita {
    return Cita.reconstruir(
      {
        id: f.id,
        sedeId: f.sede_id,
        clienteId: f.cliente_id,
        estilistaId: f.estilista_id,
        sillonId: f.sillon_id,
        servicioId: f.servicio_id,
        rango: RangoHorario.crear(f.inicio, f.fin),
      },
      f.estado,
    );
  }
}

function aVista(f: Record<string, unknown>): CitaVista {
  return {
    id: f.id as string,
    inicio: (f.inicio as Date).toISOString(),
    fin: (f.fin as Date).toISOString(),
    estado: f.estado as EstadoCita,
    servicio: f.servicio as string,
    precio: Number(f.precio),
    estilista: f.estilista as string,
    cliente: f.cliente as string,
    sede: f.sede as string,
    pago: (f.pago as CitaVista['pago']) ?? null,
    ...(f.atencion !== undefined
      ? {
          pagoId: (f.pago_id as string | null) ?? null,
          pagoCodigo: (f.pago_codigo as string | null) ?? null,
          atencion: aAtencion(f.atencion as Record<string, unknown> | null),
        }
      : {}),
  };
}

function aAtencion(a: Record<string, unknown> | null): AtencionVista | null {
  if (!a) return null;
  return {
    ...(a as unknown as AtencionVista),
    fecha: new Date(a.fecha as string).toISOString(),
  };
}
