// =============================================================
// APLICACIÓN · Caso de uso: consultar en caja el código de pago de una clienta
// Reglas: formato válido; el personal de sede solo ve citas de su sede.
// =============================================================
import {
  NoEncontradoError,
  PermisoDenegadoError,
  ReglaNegocioError,
} from '../../citas/dominio/errores';
import { FORMATO_CODIGO_PAGO } from '../../pagos/dominio/pago';
import type { RepositorioVentas } from '../dominio/venta';

export class ConsultarAtencionCasoUso {
  constructor(private readonly repo: RepositorioVentas) {}

  async ejecutar(
    codigo: string,
    usuario: { rol: string; sedeId: string | null },
  ) {
    const limpio = codigo.trim().toUpperCase();
    if (!FORMATO_CODIGO_PAGO.test(limpio))
      throw new ReglaNegocioError('El código de pago no es válido');
    const atencion = await this.repo.atencionPorCodigo(limpio);
    if (!atencion) throw new NoEncontradoError('No existe ese código de pago');
    if (
      usuario.rol !== 'SUPER_ADMIN' &&
      atencion.cita.sedeId !== usuario.sedeId
    )
      throw new PermisoDenegadoError('La cita pertenece a otra sede');
    return atencion;
  }
}
