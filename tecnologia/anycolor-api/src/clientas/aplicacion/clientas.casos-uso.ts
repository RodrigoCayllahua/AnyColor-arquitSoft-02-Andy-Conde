// =============================================================
// APLICACIÓN · Casos de uso de clientas (CRUD, papelera, clave temporal y QR)
// =============================================================
import * as bcrypt from 'bcryptjs';
import type { UsuarioToken } from '../../auth/autorizacion';
import { NoEncontradoError } from '../../citas/dominio/errores';
import {
  generarClaveTemporal,
  type DatosClienta,
  type RepositorioClientas,
} from '../dominio/clienta';

export class GestionarClientasCasoUso {
  constructor(private readonly repo: RepositorioClientas) {}

  /**
   * Crea la clienta con bono de bienvenida. Clave inicial: la enviada, o el DNI, o una
   * temporal que se devuelve UNA vez. Siempre debe cambiarla en su primer ingreso.
   */
  async crear(datos: DatosClienta & { clave?: string }, actor: UsuarioToken) {
    let claveTemporal: string | undefined;
    let clave = datos.clave;
    if (!clave) {
      clave = generarClaveTemporal();
      claveTemporal = clave;
    }
    const hashClave = await bcrypt.hash(clave, 10);
    const clienta = await this.repo.crear(
      {
        nombre: datos.nombre,
        dni: datos.dni,
        email: datos.email,
        telefono: datos.telefono,
        hashClave,
      },
      actor,
    );
    return { ...clienta, ...(claveTemporal ? { claveTemporal } : {}) };
  }

  async actualizar(
    id: string,
    cambios: Partial<DatosClienta>,
    actor: UsuarioToken,
  ) {
    const c = await this.repo.actualizar(id, cambios, actor);
    if (!c) throw new NoEncontradoError('La clienta no existe');
    return c;
  }

  async ocultar(id: string, actor: UsuarioToken) {
    if (!(await this.repo.ocultar(id, actor)))
      throw new NoEncontradoError('La clienta no existe');
  }

  async restaurar(id: string, actor: UsuarioToken) {
    if (!(await this.repo.restaurar(id, actor)))
      throw new NoEncontradoError(
        'La clienta no está en la papelera (pasaron más de 30 días)',
      );
    return this.repo.buscar(id);
  }

  /** Genera una clave temporal, la guarda cifrada y la devuelve una sola vez. */
  async restablecerClave(id: string, actor: UsuarioToken) {
    const claveTemporal = generarClaveTemporal();
    const ok = await this.repo.restablecerClave(
      id,
      await bcrypt.hash(claveTemporal, 10),
      actor,
    );
    if (!ok) throw new NoEncontradoError('La clienta no existe');
    return { claveTemporal, debeCambiarClave: true };
  }

  async miQr(clienteId: string) {
    const ficha = await this.repo.ficha({ id: clienteId }, null);
    if (!ficha) throw new NoEncontradoError('La clienta no existe');
    return {
      qrToken: ficha.qrToken,
      nombre: ficha.nombre,
      puntos: ficha.puntos,
      puntosEnSoles: ficha.puntosEnSoles,
    };
  }

  async fichaPorQr(token: string, sedeId: string | null) {
    const f = await this.repo.ficha({ qrToken: token }, sedeId);
    if (!f) throw new NoEncontradoError('Código QR no reconocido');
    return f;
  }

  async fichaPorId(id: string, sedeId: string | null) {
    const f = await this.repo.ficha({ id }, sedeId);
    if (!f) throw new NoEncontradoError('La clienta no existe');
    return f;
  }
}
