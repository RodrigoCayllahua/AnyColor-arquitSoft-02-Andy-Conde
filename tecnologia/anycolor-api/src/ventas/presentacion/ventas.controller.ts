// =============================================================
// PRESENTACIÓN · Rutas HTTP de ventas (caja)
// =============================================================
import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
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
import { RegistrarVentaCasoUso } from '../aplicacion/registrar-venta.caso-uso';
import type { MetodoPago, RepositorioVentas } from '../dominio/venta';
import { REPOSITORIO_VENTAS } from '../ventas.tokens';

export class ItemVentaDto {
  @IsIn(['producto', 'servicio'])
  tipo!: 'producto' | 'servicio';

  @ValidateIf((o: ItemVentaDto) => o.tipo === 'producto')
  @IsUUID('4', { message: 'productoId no es válido' })
  productoId?: string;

  @ValidateIf((o: ItemVentaDto) => o.tipo === 'servicio')
  @IsUUID('4', { message: 'servicioId no es válido' })
  servicioId?: string;

  @IsInt()
  @Min(1)
  @Max(100)
  cantidad!: number;
}

export class VentaDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ItemVentaDto)
  items!: ItemVentaDto[];

  @IsIn(['efectivo', 'tarjeta', 'yape'])
  metodoPago!: MetodoPago;

  @IsOptional()
  @IsUUID('4', { message: 'citaId no es válido' })
  citaId?: string;

  /** Solo el SUPER_ADMIN la envía (obligatoria para él); los demás usan su sede. */
  @IsOptional()
  @IsUUID('4', { message: 'sedeId no es válido' })
  sedeId?: string;
}

@ApiTags('Ventas')
@ApiBearerAuth()
@Controller('ventas')
export class VentasController {
  constructor(
    private readonly registrar: RegistrarVentaCasoUso,
    private readonly atencion: ConsultarAtencionCasoUso,
    @Inject(REPOSITORIO_VENTAS) private readonly ventas: RepositorioVentas,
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
   * Registrar una venta de caja: descuenta el stock de la sede y devuelve el comprobante.
   * Con citaId atiende la cita: aplica el adelanto pagado (saldo = total - adelanto),
   * la deja finalizada y responde 409 si ya fue atendida.
   */
  @Post()
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  vender(@Body() dto: VentaDto, @UsuarioActual() u: UsuarioToken) {
    return this.registrar.ejecutar({
      sedeId: sedeParaEscribir(u, dto.sedeId),
      cajeroId: u.sub,
      metodoPago: dto.metodoPago,
      citaId: dto.citaId,
      items: dto.items.map((i) =>
        i.tipo === 'producto'
          ? {
              tipo: 'producto' as const,
              productoId: i.productoId!,
              cantidad: i.cantidad,
            }
          : {
              tipo: 'servicio' as const,
              servicioId: i.servicioId!,
              cantidad: i.cantidad,
            },
      ),
    });
  }

  /** Ventas de un día (por defecto hoy) de la sede */
  @Get()
  @Roles('CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN')
  listar(@Query() q: FechaSedeQuery, @UsuarioActual() u: UsuarioToken) {
    return this.ventas.listar({
      sedeId: sedeParaLeer(u, q.sedeId),
      fecha: q.fecha ?? hoyEnLima(),
    });
  }
}
