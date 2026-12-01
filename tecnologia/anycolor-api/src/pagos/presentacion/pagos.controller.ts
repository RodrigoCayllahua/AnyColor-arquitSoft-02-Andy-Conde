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
import { Transform, Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  Publico,
  Roles,
  UsuarioActual,
  type UsuarioToken,
} from '../../auth/autorizacion';
import {
  DatosTarjetaCasoUso,
  IniciarPagoCasoUso,
  ObtenerReciboCasoUso,
  PagarConTarjetaCasoUso,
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

class DocumentoDto {
  @IsString()
  @Matches(/^[A-Za-z]{1,10}$/, { message: 'Tipo de documento no válido' })
  type!: string;

  @IsString()
  @Matches(/^[0-9A-Za-z]{5,20}$/, { message: 'Número de documento no válido' })
  number!: string;
}

/**
 * Lo que envía el Card Payment Brick. Se respetan los nombres de Mercado Pago.
 * No hay monto ni correo: el monto sale de la base de datos y el correo, de la sesión.
 */
export class PagoTarjetaDto {
  // Token de un solo uso de la tarjeta (nunca se guarda ni se registra)
  @IsString()
  @Matches(/^[A-Za-z0-9-]{8,100}$/, { message: 'token no es válido' })
  token!: string;

  @IsString()
  @Matches(/^[a-z_]{2,30}$/, { message: 'payment_method_id no es válido' })
  payment_method_id!: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'number' ? String(value) : value,
  )
  @IsString()
  @Matches(/^\d{1,12}$/, { message: 'issuer_id no es válido' })
  issuer_id?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(36)
  installments!: number;

  @IsDefined({ message: 'Falta el documento de identidad' })
  @ValidateNested()
  @Type(() => DocumentoDto)
  identification!: DocumentoDto;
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
    private readonly datosTarjeta: DatosTarjetaCasoUso,
    private readonly tarjeta: PagarConTarjetaCasoUso,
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

  /** Checkout API: monto y correo para mostrar el formulario de tarjeta */
  @Get(':pagoId/tarjeta')
  @Roles('CLIENTE')
  verDatosTarjeta(
    @Param('pagoId', ParseUUIDPipe) pagoId: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.datosTarjeta.ejecutar(pagoId, u.sub);
  }

  /** Checkout API: cobrar con el token del Card Payment Brick */
  @Post(':pagoId/tarjeta')
  @HttpCode(200)
  @Roles('CLIENTE')
  pagarConTarjeta(
    @Param('pagoId', ParseUUIDPipe) pagoId: string,
    @Body() dto: PagoTarjetaDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.tarjeta.ejecutar(pagoId, u.sub, {
      token: dto.token,
      metodoPago: dto.payment_method_id,
      emisorId: dto.issuer_id,
      cuotas: dto.installments,
      documento: {
        tipo: dto.identification.type,
        numero: dto.identification.number,
      },
    });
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
