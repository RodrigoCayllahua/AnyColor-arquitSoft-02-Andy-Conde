// =============================================================
// PRESENTACIÓN · Rutas HTTP de ventas (caja)
// =============================================================
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  Publico,
  Roles,
  UsuarioActual,
  type UsuarioToken,
} from '../../auth/autorizacion';
import {
  FechaSedeQuery,
  hoyEnLima,
  sedeParaEscribir,
  sedeParaLeer,
} from '../../compartido/alcance-sede';
import { ConsultarAtencionCasoUso } from '../aplicacion/consultar-atencion.caso-uso';
import { GestionarVentasCasoUso } from '../aplicacion/gestion-ventas.casos-uso';
import { RegistrarVentaCasoUso } from '../aplicacion/registrar-venta.caso-uso';
import type { ItemPedido } from '../dominio/venta';
import {
  AnularVentaDto,
  CobroQuery,
  ListarVentasQuery,
  PagarVentaDto,
  SimularCobroDto,
  VentaDto,
} from './ventas.dto';

const ID = new ParseUUIDPipe({ version: '4' });

@ApiTags('Ventas')
@ApiBearerAuth()
@Controller('ventas')
export class VentasController {
  constructor(
    private readonly registrar: RegistrarVentaCasoUso,
    private readonly atencion: ConsultarAtencionCasoUso,
    private readonly gestion: GestionarVentasCasoUso,
  ) {}

  /**
   * Consultar el código de pago (AC-XXXXXX) de una clienta: devuelve la cita, el adelanto
   * y si ya fue atendida. El personal de sede solo ve citas de su sede.
   */
  @Get('atencion/:codigo')
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  consultarAtencion(
    @Param('codigo') codigo: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.atencion.ejecutar(codigo, { rol: u.rol, sedeId: u.sedeId });
  }

  /**
   * Registrar una venta de caja con correlativo por sede (A-000001): ítems con su estilista,
   * descuento, propinas, pagos múltiples con vuelto, vale a un trabajador y notas.
   * Con citaId carga los servicios de la cita (cita_servicios), resta el adelanto y los marca
   * cobrados; responde 409 si la cita ya fue atendida. Con `pendiente: true` queda por cobrar.
   */
  @Post()
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  vender(@Body() dto: VentaDto, @UsuarioActual() u: UsuarioToken) {
    return this.registrar.ejecutar({
      sedeId: sedeParaEscribir(u, dto.sedeId),
      cajeroId: u.sub,
      metodoPago: dto.metodoPago,
      pagos: dto.pagos,
      citaId: dto.citaId,
      clienteId: dto.clienteId,
      personalClienteId: dto.personalClienteId,
      descuento: dto.descuento,
      propinas: dto.propinas,
      vale: dto.vale,
      notas: dto.notas,
      pendiente: dto.pendiente,
      items: (dto.items ?? []).map((i): ItemPedido =>
        i.tipo === 'producto'
          ? {
              tipo: 'producto',
              productoId: i.productoId!,
              cantidad: i.cantidad,
              estilistaId: i.estilistaId,
            }
          : {
              tipo: 'servicio',
              servicioId: i.servicioId!,
              cantidad: i.cantidad,
              estilistaId: i.estilistaId,
            },
      ),
    });
  }

  /**
   * Listar ventas con filtros (desde, hasta, sedeId, cajeroId, metodo, estado, q).
   * Sin `pagina` devuelve un arreglo (hoy por defecto); con `pagina` y `limite`, un objeto paginado.
   */
  @Get()
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  async listar(
    @Query() q: ListarVentasQuery,
    @UsuarioActual() u: UsuarioToken,
  ) {
    const hoy = hoyEnLima();
    const desde = q.desde ?? q.fecha ?? hoy;
    const hasta = q.hasta ?? q.fecha ?? desde;
    const paginado = q.pagina !== undefined;
    const limite = q.limite ?? (paginado ? 50 : 500);
    const pagina = q.pagina ?? 1;
    const r = await this.gestion.listar({
      sedeId: sedeParaLeer(u, q.sedeId),
      desde,
      hasta: hasta < desde ? desde : hasta,
      cajeroId: q.cajeroId,
      metodo: q.metodo,
      estado: q.estado,
      q: q.q,
      pagina,
      limite,
    });
    if (!paginado) return r.filas;
    return {
      items: r.filas,
      total: r.total,
      pagina,
      limite,
      paginas: Math.max(1, Math.ceil(r.total / limite)),
      totalMonto: r.totalMonto,
    };
  }

  /** Estado de un cobro por pasarela (con Mercado Pago consulta y, si se aprobó, paga la venta) */
  // Público: la clienta abre el enlace/QR en su celular; el id del cobro es un UUID no adivinable
  @Publico()
  @Get('cobros/:cobroId')
  estadoCobro(
    @Param('cobroId', ID) cobroId: string,
    @Query() q: CobroQuery,
    @UsuarioActual() u: UsuarioToken | undefined,
  ) {
    return this.gestion.estadoCobro(
      cobroId,
      u ? sedeParaLeer(u) : null,
      u?.sub ?? null,
      q.idPago,
    );
  }

  /** Solo con la pasarela simulada: aprueba o rechaza el cobro (lo usa la página de prueba) */
  @Publico()
  @Post('cobros/:cobroId/simular')
  simularCobro(
    @Param('cobroId', ID) cobroId: string,
    @Body() dto: SimularCobroDto,
    @UsuarioActual() u: UsuarioToken | undefined,
  ) {
    return this.gestion.simularCobro(
      cobroId,
      u ? sedeParaLeer(u) : null,
      dto.resultado === 'aprobado',
      u?.sub ?? null,
    );
  }

  /** Detalle de una venta: ítems, pagos, propinas, vale, puntos y anulación */
  @Get(':id')
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  detalle(@Param('id', ID) id: string, @UsuarioActual() u: UsuarioToken) {
    return this.gestion.detalle(id, sedeParaLeer(u));
  }

  /** Registrar pagos sobre una venta pendiente; al cubrir el total queda finalizada */
  @Post(':id/pagos')
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  pagar(
    @Param('id', ID) id: string,
    @Body() dto: PagarVentaDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.gestion.pagar(id, sedeParaLeer(u), dto.pagos, u.sub);
  }

  /** Anular con motivo (solo ADMIN_SEDE y SUPER_ADMIN): devuelve stock y puntos, libera la cita */
  @Post(':id/anular')
  @Roles('ADMIN_SEDE', 'SUPER_ADMIN')
  anular(
    @Param('id', ID) id: string,
    @Body() dto: AnularVentaDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.gestion.anular(id, sedeParaLeer(u), dto.motivo, u);
  }

  /**
   * Cobro con pasarela (simulada o Mercado Pago) por lo que falta de una venta pendiente.
   * Devuelve urlPago para mostrar el enlace o el QR; al aprobarse se registra el pago.
   */
  @Post(':id/cobro-pasarela')
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  cobroPasarela(@Param('id', ID) id: string, @UsuarioActual() u: UsuarioToken) {
    return this.gestion.crearCobro(id, sedeParaLeer(u), u.sub);
  }
}

@ApiTags('Caja')
@ApiBearerAuth()
@Controller('caja')
export class CajaController {
  constructor(private readonly gestion: GestionarVentasCasoUso) {}

  /** Caja diaria: totales por método, vales, propinas, descuentos y efectivo neto */
  @Get('resumen')
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  resumen(@Query() q: FechaSedeQuery, @UsuarioActual() u: UsuarioToken) {
    return this.gestion.resumenCaja(
      sedeParaLeer(u, q.sedeId),
      q.fecha ?? hoyEnLima(),
    );
  }
}
