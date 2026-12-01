// =============================================================
// DOMINIO · Personal de las sedes: reglas y contratos (sin HTTP ni SQL)
// =============================================================
import type { UsuarioToken } from '../../auth/autorizacion';
import {
  PermisoDenegadoError,
  ReglaNegocioError,
} from '../../citas/dominio/errores';

export type RolPersonal = 'ESTILISTA' | 'CAJERO' | 'ADMIN_SEDE' | 'SUPER_ADMIN';
export const ROLES_PERSONAL: RolPersonal[] = [
  'ESTILISTA',
  'CAJERO',
  'ADMIN_SEDE',
  'SUPER_ADMIN',
];

/** Días que un trabajador ocultado puede restaurarse desde la papelera. */
export const DIAS_PAPELERA = 30;

export interface Personal {
  id: string;
  alias: string | null;
  nombres: string | null;
  apellidos: string | null;
  nombre: string;
  dni: string | null;
  email: string;
  rol: RolPersonal;
  sedeId: string | null;
  sede: string | null;
  porcentajeComision: number;
  porcentajeComisionProductos: number;
  horaEntrada: string | null;
  horaSalida: string | null;
  diaDescanso: number | null;
  telefono: string | null;
  eliminadoEn?: string | null;
}

export interface DatosPersonal {
  alias: string;
  nombres: string;
  apellidos: string;
  dni: string;
  rol: RolPersonal;
  sedeId: string | null;
  porcentajeComision: number;
  porcentajeComisionProductos: number;
  horaEntrada: string | null;
  horaSalida: string | null;
  diaDescanso: number | null;
  telefono: string | null;
}

export interface MiembroEquipo {
  id: string;
  alias: string | null;
  nombre: string;
  rol: RolPersonal;
  sedeId: string | null;
}

export interface RepositorioPersonal {
  listar(filtro: { sedeId: string | null; q?: string }): Promise<Personal[]>;
  equipo(sedeId: string | null): Promise<MiembroEquipo[]>;
  buscar(id: string, incluirEliminados?: boolean): Promise<Personal | null>;
  crear(
    datos: DatosPersonal & { hashClave: string; email: string },
    actor: UsuarioToken,
  ): Promise<Personal>;
  actualizar(
    id: string,
    cambios: Partial<DatosPersonal>,
    actor: UsuarioToken,
  ): Promise<Personal>;
  ocultar(id: string, actor: UsuarioToken): Promise<void>;
  papelera(sedeId: string | null): Promise<Personal[]>;
  /** Restaura si sigue dentro de los 30 días; devuelve false si ya venció o no existe. */
  restaurar(id: string, actor: UsuarioToken): Promise<boolean>;
}

/** El alias va en MAYÚSCULAS, sin tildes ni espacios (ID corto: ANITA). */
export function normalizarAlias(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, '')
    .toUpperCase();
}

export const FORMATO_ALIAS = /^[A-Z0-9]{2,20}$/;
export const FORMATO_DNI = /^\d{8}$/;

export const emailDePersonal = (dni: string) => `${dni}@anycolor.pe`;

/** Quién puede tocar a quién: el SUPER_ADMIN todo; el ADMIN_SEDE solo su sede y nunca a un SUPER_ADMIN. */
export function exigirPermisoSobre(
  actor: UsuarioToken,
  objetivo: { rol: RolPersonal; sedeId: string | null },
): void {
  if (actor.rol === 'SUPER_ADMIN') return;
  if (actor.rol !== 'ADMIN_SEDE')
    throw new PermisoDenegadoError('No tienes permiso para gestionar personal');
  if (objetivo.rol === 'SUPER_ADMIN')
    throw new PermisoDenegadoError(
      'Solo el SUPER_ADMIN gestiona a un SUPER_ADMIN',
    );
  if (!actor.sedeId || objetivo.sedeId !== actor.sedeId)
    throw new PermisoDenegadoError(
      'Solo puedes gestionar al personal de tu sede',
    );
}

/** El SUPER_ADMIN no tiene sede; los demás roles sí. */
export function validarRolYSede(rol: RolPersonal, sedeId: string | null): void {
  if (rol === 'SUPER_ADMIN' && sedeId)
    throw new ReglaNegocioError('El SUPER_ADMIN no pertenece a una sede');
  if (rol !== 'SUPER_ADMIN' && !sedeId)
    throw new ReglaNegocioError('Indica la sede del trabajador');
}

export function validarHorario(
  entrada: string | null,
  salida: string | null,
): void {
  if ((entrada === null) !== (salida === null))
    throw new ReglaNegocioError('Indica la hora de entrada y la de salida');
  if (entrada && salida && salida <= entrada)
    throw new ReglaNegocioError('La salida debe ser posterior a la entrada');
}
