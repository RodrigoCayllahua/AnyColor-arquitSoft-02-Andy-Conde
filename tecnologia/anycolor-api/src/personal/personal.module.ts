// =============================================================
// Módulo Personal: trabajadores de las sedes (sin clientas)
// =============================================================
import { Controller, Get, Inject, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Pool } from 'pg';
import { Roles, UsuarioActual, type UsuarioToken } from '../auth/autorizacion';
import { SedeQuery, sedeParaLeer } from '../compartido/alcance-sede';
import { POOL } from '../compartido/base-datos.module';

@ApiTags('Personal')
@ApiBearerAuth()
@Controller('personal')
export class PersonalController {
  constructor(@Inject(POOL) private readonly pool: Pool) {}

  /** Trabajadores de la sede (el SUPER_ADMIN ve todas las sedes o filtra con sedeId) */
  @Get()
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  async listar(@Query() q: SedeQuery, @UsuarioActual() u: UsuarioToken) {
    const { rows } = await this.pool.query(
      `SELECT u.id, u.nombre, u.rol, u.email, u.telefono, s.nombre AS sede,
              u.porcentaje_comision::float AS "porcentajeComision"
       FROM usuarios u LEFT JOIN sedes s ON s.id = u.sede_id
       WHERE u.rol <> 'CLIENTE' AND ($1::uuid IS NULL OR u.sede_id = $1)
       ORDER BY s.nombre NULLS FIRST, u.rol, u.nombre`,
      [sedeParaLeer(u, q.sedeId)],
    );
    return rows;
  }
}

@Module({ controllers: [PersonalController] })
export class PersonalModule {}
