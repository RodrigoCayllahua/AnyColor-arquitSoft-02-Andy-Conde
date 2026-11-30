// =============================================================
// PRESENTACIÓN · CRM de clientas: visitas, gasto y servicio favorito (todo en SQL)
// =============================================================
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import type { Pool } from 'pg';
import { Roles, UsuarioActual, type UsuarioToken } from '../auth/autorizacion';
import { sedeParaLeer } from '../compartido/alcance-sede';
import { POOL } from '../compartido/base-datos.module';

export class ClientasQuery {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;
}

// Filtro de sede para las subconsultas: $2 es null cuando el SUPER_ADMIN ve todas las sedes
const EN_SEDE = `($2::uuid IS NULL OR c.sede_id = $2)`;

@ApiTags('Clientas')
@ApiBearerAuth()
@Controller('clientas')
export class ClientasController {
  constructor(@Inject(POOL) private readonly pool: Pool) {}

  /** Clientas con su resumen. ADMIN_SEDE solo ve a quienes tienen citas en su sede */
  @Get()
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  async listar(@Query() q: ClientasQuery, @UsuarioActual() u: UsuarioToken) {
    const sedeId = sedeParaLeer(u);
    // se escapan \, % y _ para que la búsqueda sea literal; el valor va parametrizado
    const texto = q.q?.trim();
    const patron = texto ? `%${texto.replace(/[\\%_]/g, '\\$&')}%` : null;
    const { rows } = await this.pool.query(
      `SELECT u.id, u.nombre, u.email, u.telefono,
         (SELECT count(*)::int FROM citas c
           WHERE c.cliente_id = u.id AND c.estado <> 'cancelada' AND ${EN_SEDE}) AS "totalCitas",
         (SELECT max(c.inicio) FROM citas c
           WHERE c.cliente_id = u.id AND c.estado = 'finalizada' AND ${EN_SEDE}) AS "ultimaVisita",
         (SELECT COALESCE(sum(p.monto), 0)::float FROM pagos p JOIN citas c ON c.id = p.cita_id
           WHERE p.cliente_id = u.id AND p.estado = 'aprobado' AND ${EN_SEDE}) AS "totalPagado",
         (SELECT s.nombre FROM citas c JOIN servicios s ON s.id = c.servicio_id
           WHERE c.cliente_id = u.id AND c.estado <> 'cancelada' AND ${EN_SEDE}
           GROUP BY s.nombre ORDER BY count(*) DESC, s.nombre LIMIT 1) AS "servicioFavorito"
       FROM usuarios u
       WHERE u.rol = 'CLIENTE'
         AND ($1::text IS NULL OR u.nombre ILIKE $1 OR u.email ILIKE $1 OR u.telefono ILIKE $1)
         AND ($2::uuid IS NULL OR EXISTS
              (SELECT 1 FROM citas c WHERE c.cliente_id = u.id AND c.sede_id = $2))
       ORDER BY "ultimaVisita" DESC NULLS LAST, u.nombre
       LIMIT 100`,
      [patron, sedeId],
    );
    return rows;
  }
}
