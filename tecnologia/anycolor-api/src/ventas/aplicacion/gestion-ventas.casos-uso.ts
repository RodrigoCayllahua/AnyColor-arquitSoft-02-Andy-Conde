// =============================================================
// APLICACIÓN · Casos de uso de gestión de ventas: consultar, pagar, anular, caja y pasarela
// =============================================================
import {
  NoEncontradoError,
  PermisoDenegadoError,
  ReglaNegocioError,
} from '../../citas/dominio/errores';
import type { PasarelaPagos } from '../../pagos/dominio/pago';
import type {
  FiltroVentas,
  PagoPedido,
  RepositorioVentas,
} from '../dominio/venta';

export class GestionarVentasCasoUso {
  constructor(
    private readonly repo: RepositorioVentas,
    private readonly pasarela: PasarelaPagos,
  ) {}

  listar(filtro: FiltroVentas) {
    return this.repo.listar(filtro);
  }

  async detalle(id: string, sedeId: string | null) {
    const v = await this.repo.detalle(id, sedeId);
    if (!v) throw new NoEncontradoError('La venta no existe');
    return v;
  }

  /** Registra pagos sobre una venta pendiente; al cubrir el total queda finalizada. */
  pagar(
    id: string,
    sedeId: string | null,
    pagos: PagoPedido[],
    usuarioId: string,
  ) {
    if (!pagos.length) throw new ReglaNegocioError('Indica al menos un pago');
    return this.repo.pagar(id, sedeId, pagos, usuarioId);
  }

  /** Solo ADMIN_SEDE o SUPER_ADMIN anulan; el motivo es obligatorio. */
  anular(
    id: string,
    sedeId: string | null,
    motivo: string,
    usuario: { sub: string; rol: string },
  ) {
    if (usuario.rol !== 'ADMIN_SEDE' && usuario.rol !== 'SUPER_ADMIN')
      throw new PermisoDenegadoError(
        'Solo un administrador puede anular ventas',
      );
    const m = motivo.trim();
    if (m.length < 5)
      throw new ReglaNegocioError('Escribe el motivo de la anulación');
    return this.repo.anular(id, sedeId, m, usuario.sub);
  }

  resumenCaja(sedeId: string | null, fecha: string) {
    return this.repo.resumenCaja(sedeId, fecha);
  }

  /** Crea el cobro en la pasarela (simulada o Mercado Pago) por lo que falta cobrar. */
  crearCobro(id: string, sedeId: string | null, usuarioId: string) {
    return this.repo.crearCobro(
      id,
      sedeId,
      usuarioId,
      (datos) => this.pasarela.crearCobro(datos),
      this.pasarela.nombre,
    );
  }

  /** Consulta el cobro; con Mercado Pago pregunta a la pasarela y, si se aprobó, paga la venta. */
  async estadoCobro(
    cobroId: string,
    sedeId: string | null,
    usuarioId: string | null,
    idPagoProveedor?: string,
  ) {
    const cobro = await this.repo.buscarCobro(cobroId, sedeId);
    if (!cobro) throw new NoEncontradoError('El cobro no existe');
    if (cobro.estado !== 'pendiente' || this.pasarela.nombre === 'simulado')
      return cobro;
    const r = await this.pasarela.consultar({
      pagoId: cobroId,
      idPagoProveedor,
    });
    if (!r || r.pagoId !== cobroId || r.estado === 'pendiente') return cobro;
    return this.repo.resolverCobro(
      cobroId,
      sedeId,
      { estado: r.estado, idProveedor: r.idProveedor },
      usuarioId,
    );
  }

  /** Solo con la pasarela simulada: la página de prueba aprueba o rechaza el cobro. */
  simularCobro(
    cobroId: string,
    sedeId: string | null,
    aprobar: boolean,
    usuarioId: string | null,
  ) {
    if (this.pasarela.nombre !== 'simulado')
      throw new ReglaNegocioError(
        'La simulación solo está disponible con la pasarela simulada',
      );
    return this.repo.resolverCobro(
      cobroId,
      sedeId,
      { estado: aprobar ? 'aprobado' : 'rechazado', idProveedor: 'SIM' },
      usuarioId,
    );
  }
}
