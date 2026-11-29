// =============================================================
// Módulo Auditoría: consulta de la bitácora (EQ-06). Se escribe con registrarAuditoria().
// =============================================================
import { Controller, Get, Inject, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Pool } from 'pg';
import { Roles, UsuarioActual, type UsuarioToken } from '../auth/autorizacion';
import { SedeQuery, sedeParaLeer } from '../compartido/alcance-sede';
import { POOL } from '../compartido/base-datos.module';

@ApiTags('Auditoría')
@ApiBearerAuth()
@Controller('auditoria')
export class AuditoriaController {
  constructor(@Inject(POOL) private readonly pool: Pool) {}

  /** Últimos 100 registros de la bitácora de la sede */
  @Get()
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  async listar(@Query() q: SedeQuery, @UsuarioActual() u: UsuarioToken) {
    const { rows } = await this.pool.query(
      `SELECT a.id, a.creado_en AS fecha, us.nombre AS usuario, us.rol,
              a.accion, a.entidad, a.entidad_id AS "entidadId", a.detalle
       FROM auditoria a LEFT JOIN usuarios us ON us.id = a.usuario_id
       WHERE ($1::uuid IS NULL OR a.sede_id = $1)
       ORDER BY a.creado_en DESC, a.id LIMIT 100`,
      [sedeParaLeer(u, q.sedeId)],
    );
    return rows;
  }
}

@Module({ controllers: [AuditoriaController] })
export class AuditoriaModule {}
