// =============================================================
// APLICACIÓN · Casos de uso del personal (CRUD con papelera de 30 días)
// =============================================================
import * as bcrypt from 'bcryptjs';
import type { UsuarioToken } from '../../auth/autorizacion';
import {
  NoEncontradoError,
  ReglaNegocioError,
} from '../../citas/dominio/errores';
import {
  emailDePersonal,
  exigirPermisoSobre,
  normalizarAlias,
  validarHorario,
  validarRolYSede,
  type DatosPersonal,
  type RepositorioPersonal,
} from '../dominio/personal';

export type CrearPersonal = Omit<DatosPersonal, 'sedeId'> & {
  sedeId?: string | null;
};

export class GestionarPersonalCasoUso {
  constructor(private readonly repo: RepositorioPersonal) {}

  async crear(datos: CrearPersonal, actor: UsuarioToken) {
    // El ADMIN_SEDE siempre crea en su sede; el SUPER_ADMIN elige
    const sedeId =
      actor.rol === 'ADMIN_SEDE' ? actor.sedeId : (datos.sedeId ?? null);
    exigirPermisoSobre(actor, { rol: datos.rol, sedeId });
    validarRolYSede(datos.rol, sedeId);
    validarHorario(datos.horaEntrada, datos.horaSalida);
    // Email y clave inicial salen del DNI; debe cambiarla en su primer ingreso
    const hashClave = await bcrypt.hash(datos.dni, 10);
    return this.repo.crear(
      {
        ...datos,
        alias: normalizarAlias(datos.alias),
        sedeId,
        hashClave,
        email: emailDePersonal(datos.dni),
      },
      actor,
    );
  }

  async actualizar(
    id: string,
    cambios: Partial<CrearPersonal>,
    actor: UsuarioToken,
  ) {
    const actual = await this.obtener(id, actor);
    const rol = cambios.rol ?? actual.rol;
    const sedeId =
      actor.rol === 'ADMIN_SEDE'
        ? actor.sedeId
        : cambios.sedeId !== undefined
          ? cambios.sedeId
          : actual.sedeId;
    // se valida sobre el estado final: no se puede subir a nadie a SUPER_ADMIN ni sacarlo de la sede
    exigirPermisoSobre(actor, { rol, sedeId });
    validarRolYSede(rol, sedeId);
    validarHorario(
      cambios.horaEntrada !== undefined
        ? cambios.horaEntrada
        : actual.horaEntrada,
      cambios.horaSalida !== undefined ? cambios.horaSalida : actual.horaSalida,
    );
    return this.repo.actualizar(
      id,
      {
        ...cambios,
        sedeId,
        rol,
        alias: cambios.alias ? normalizarAlias(cambios.alias) : undefined,
      },
      actor,
    );
  }

  async obtener(id: string, actor: UsuarioToken, incluirEliminados = false) {
    const p = await this.repo.buscar(id, incluirEliminados);
    if (!p) throw new NoEncontradoError('El trabajador no existe');
    exigirPermisoSobre(actor, p);
    return p;
  }

  async ocultar(id: string, actor: UsuarioToken) {
    if (id === actor.sub)
      throw new ReglaNegocioError('No puedes eliminar tu propia cuenta');
    await this.obtener(id, actor);
    await this.repo.ocultar(id, actor);
  }

  async restaurar(id: string, actor: UsuarioToken) {
    await this.obtener(id, actor, true);
    const ok = await this.repo.restaurar(id, actor);
    if (!ok)
      throw new NoEncontradoError(
        'El trabajador ya no está en la papelera (pasaron más de 30 días)',
      );
    return this.obtener(id, actor);
  }
}
