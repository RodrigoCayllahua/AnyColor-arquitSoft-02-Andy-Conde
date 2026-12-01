// =============================================================
// PRESENTACIÓN · Rutas HTTP del personal
// =============================================================
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  Roles,
  UsuarioActual,
  type UsuarioToken,
} from '../../auth/autorizacion';
import { SedeQuery, sedeParaLeer } from '../../compartido/alcance-sede';
import { GestionarPersonalCasoUso } from '../aplicacion/personal.casos-uso';
import type { RepositorioPersonal } from '../dominio/personal';
import { REPOSITORIO_PERSONAL } from '../personal.tokens';
import {
  ActualizarPersonalDto,
  CrearPersonalDto,
  PersonalQuery,
} from './personal.dto';

@ApiTags('Personal')
@ApiBearerAuth()
@Controller('personal')
export class PersonalController {
  constructor(
    private readonly casos: GestionarPersonalCasoUso,
    @Inject(REPOSITORIO_PERSONAL) private readonly repo: RepositorioPersonal,
  ) {}

  /** Trabajadores de la sede (el SUPER_ADMIN ve todas las sedes o filtra con sedeId) */
  @Get()
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  listar(@Query() q: PersonalQuery, @UsuarioActual() u: UsuarioToken) {
    return this.repo.listar({ sedeId: sedeParaLeer(u, q.sedeId), q: q.q });
  }

  /** Lista corta (id, alias, nombre, rol) para elegir estilista, propina o personal solicitante en caja */
  @Get('equipo')
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  equipo(@Query() q: SedeQuery, @UsuarioActual() u: UsuarioToken) {
    return this.repo.equipo(sedeParaLeer(u, q.sedeId));
  }

  /** Trabajadores eliminados en los últimos 30 días (se pueden restaurar) */
  @Get('papelera')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  papelera(@Query() q: SedeQuery, @UsuarioActual() u: UsuarioToken) {
    return this.repo.papelera(sedeParaLeer(u, q.sedeId));
  }

  /** Datos de un trabajador */
  @Get(':id')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  obtener(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.casos.obtener(id, u);
  }

  /**
   * Crear trabajador. Email = DNI@anycolor.pe y clave inicial = DNI (debe cambiarla al ingresar).
   * El ADMIN_SEDE solo crea en su sede y no puede crear SUPER_ADMIN.
   */
  @Post()
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  crear(@Body() dto: CrearPersonalDto, @UsuarioActual() u: UsuarioToken) {
    return this.casos.crear(
      {
        ...dto,
        porcentajeComision: dto.porcentajeComision ?? 0,
        porcentajeComisionProductos: dto.porcentajeComisionProductos ?? 10,
        horaEntrada: dto.horaEntrada ?? null,
        horaSalida: dto.horaSalida ?? null,
        diaDescanso: dto.diaDescanso ?? null,
        telefono: dto.telefono ?? null,
      },
      u,
    );
  }

  /** Editar trabajador */
  @Patch(':id')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  editar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ActualizarPersonalDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.casos.actualizar(id, dto, u);
  }

  /** Eliminar = ocultar: queda 30 días en la papelera y su historial no se borra */
  @Delete(':id')
  @HttpCode(204)
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  async eliminar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    await this.casos.ocultar(id, u);
  }

  /** Restaurar desde la papelera (solo dentro de los 30 días) */
  @Post(':id/restaurar')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  restaurar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.casos.restaurar(id, u);
  }
}
