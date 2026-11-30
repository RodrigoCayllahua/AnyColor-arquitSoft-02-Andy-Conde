// =============================================================
// PRESENTACIÓN · Rutas HTTP de pagos
// =============================================================
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  ValidateNested,
} from 'class-validator';
import {
  Publico,
  Roles,
  UsuarioActual,
  type UsuarioToken,
} from '../../auth/autorizacion';
import {
  IniciarPagoCasoUso,
  ObtenerReciboCasoUso,
  SimularPagoCasoUso,
  VerificarPagoCasoUso,
} from '../aplicacion/pagos.casos-uso';

export class IniciarPagoDto {
  @IsUUID('4', { message: 'citaId no es válido' })
  citaId!: string;
}

export class VerificarPagoDto {
  @IsUUID('4')
  pagoId!: string;

  // id del pago en Mercado Pago (llega en la URL de regreso como payment_id)
  @IsOptional()
  @Matches(/^\d{1,20}$/, { message: 'idPagoProveedor no es válido' })
  idPagoProveedor?: string;
}

export class SimularPagoDto {
  @IsIn(['aprobado', 'rechazado'])
  resultado!: 'aprobado' | 'rechazado';
}

class DatosAviso {
  @IsOptional()
  @IsString()
  id?: string;
}

/** Aviso (webhook) de Mercado Pago. Solo se usa el id: el estado se consulta a Mercado Pago. */
export class AvisoPagoDto {
  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  action?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => DatosAviso)
  data?: DatosAviso;
}

@ApiTags('Pagos')
@ApiBearerAuth()
@Controller('pagos')
export class PagosController {
  constructor(
    private readonly iniciar: IniciarPagoCasoUso,
    private readonly verificar: VerificarPagoCasoUso,
    private readonly simular: SimularPagoCasoUso,
    private readonly recibo: ObtenerReciboCasoUso,
  ) {}

  /** Iniciar el pago de una cita: devuelve la URL de la pasarela (simulada o Mercado Pago de prueba) */
  @Post()
  @Roles('CLIENTE')
  iniciarPago(@Body() dto: IniciarPagoDto, @UsuarioActual() u: UsuarioToken) {
    return this.iniciar.ejecutar(dto.citaId, u.sub);
  }

  /** Consultar el estado real del pago en la pasarela (al volver de Mercado Pago) */
  @Post('verificar')
  @HttpCode(200)
  @Roles('CLIENTE')
  verificarPago(
    @Body() dto: VerificarPagoDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.verificar.ejecutar(dto.pagoId, u.sub, dto.idPagoProveedor);
  }

  /** Recibo del pago de la clienta: código para caja, monto y datos de la cita */
  @Get(':id/recibo')
  @Roles('CLIENTE')
  verRecibo(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.recibo.ejecutar(id, u.sub);
  }

  /** Solo en modo simulado: aprobar o rechazar el pago desde la página de prueba */
  @Post('simulado/:pagoId')
  @HttpCode(200)
  @Roles('CLIENTE')
  simularPago(
    @Param('pagoId', ParseUUIDPipe) pagoId: string,
    @Body() dto: SimularPagoDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.simular.ejecutar(pagoId, u.sub, dto.resultado);
  }

  /** Aviso de Mercado Pago (webhook). Público, pero nunca se confía en su contenido */
  @Publico()
  @Post('webhook')
  @HttpCode(200)
  async aviso(@Body() dto: AvisoPagoDto) {
    const id = dto.data?.id;
    if (
      (dto.type === 'payment' || dto.action?.startsWith('payment')) &&
      id &&
      /^\d{1,20}$/.test(id)
    ) {
      await this.verificar.desdeAviso(id);
    }
    return { recibido: true };
  }
}
