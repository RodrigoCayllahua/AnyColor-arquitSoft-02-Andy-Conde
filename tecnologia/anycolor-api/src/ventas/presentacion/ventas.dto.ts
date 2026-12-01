// DTOs de ventas: forma y validación de lo que llega por HTTP
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { SedeQuery } from '../../compartido/alcance-sede';
import {
  METODOS_PAGO,
  type EstadoVenta,
  type MetodoPago,
} from '../dominio/venta';

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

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

  /** Quién atendió el servicio (producción y comisión) o vendió el producto. */
  @IsOptional()
  @IsUUID('4', { message: 'estilistaId no es válido' })
  estilistaId?: string;
}

export class PagoDto {
  @IsIn(METODOS_PAGO)
  metodo!: MetodoPago;

  /** Soles. Para el efectivo puede ser mayor a lo que falta: la diferencia es el vuelto. */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  monto!: number;

  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(60)
  referencia?: string;
}

export class DescuentoDto {
  @IsIn(['monto', 'porcentaje'])
  tipo!: 'monto' | 'porcentaje';

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  valor!: number;
}

export class PropinaDto {
  @IsUUID('4', { message: 'personalId no es válido' })
  personalId!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10000)
  monto!: number;
}

export class ValeDto {
  /** Trabajador que solicita el efectivo de la caja. */
  @IsUUID('4', { message: 'personalId no es válido' })
  personalId!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10000)
  monto!: number;
}

export class VentaDto {
  /** Puede ir vacío o faltar si se envía citaId: se cargan los servicios de la cita. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ItemVentaDto)
  items?: ItemVentaDto[];

  /** Atajo: un solo método que paga todo lo que falta cobrar. */
  @IsOptional()
  @IsIn(METODOS_PAGO)
  metodoPago?: MetodoPago;

  /** Pagos múltiples. Deben cubrir el total (propinas incluidas) menos el adelanto. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PagoDto)
  pagos?: PagoDto[];

  @IsOptional()
  @IsUUID('4', { message: 'citaId no es válido' })
  citaId?: string;

  /** Clienta registrada (acumula y canjea puntos). */
  @IsOptional()
  @IsUUID('4', { message: 'clienteId no es válido' })
  clienteId?: string;

  /** Venta a un trabajador (no acumula puntos). */
  @IsOptional()
  @IsUUID('4', { message: 'personalClienteId no es válido' })
  personalClienteId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => DescuentoDto)
  descuento?: DescuentoDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PropinaDto)
  propinas?: PropinaDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ValeDto)
  vale?: ValeDto;

  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(500)
  notas?: string;

  /** Registrar sin cobrar (se paga después con /pagos o la pasarela). */
  @IsOptional()
  @IsBoolean()
  pendiente?: boolean;

  /** Solo el SUPER_ADMIN la envía (obligatoria para él); los demás usan su sede. */
  @IsOptional()
  @IsUUID('4', { message: 'sedeId no es válido' })
  sedeId?: string;
}

export class PagarVentaDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PagoDto)
  pagos!: PagoDto[];
}

export class AnularVentaDto {
  @Transform(recortar)
  @IsString()
  @MinLength(5, { message: 'Escribe el motivo de la anulación' })
  @MaxLength(300)
  motivo!: string;
}

export class SimularCobroDto {
  @IsIn(['aprobado', 'rechazado'])
  resultado!: 'aprobado' | 'rechazado';
}

export class ListarVentasQuery extends SedeQuery {
  /** Compatibilidad: un solo día (desde = hasta). */
  @IsOptional()
  @Matches(FECHA, { message: 'fecha debe tener el formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  fecha?: string;

  @IsOptional()
  @Matches(FECHA, { message: 'desde debe tener el formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  desde?: string;

  @IsOptional()
  @Matches(FECHA, { message: 'hasta debe tener el formato AAAA-MM-DD' })
  @IsISO8601({ strict: true })
  hasta?: string;

  @IsOptional()
  @IsUUID('4', { message: 'cajeroId no es válido' })
  cajeroId?: string;

  @IsOptional()
  @IsIn(METODOS_PAGO)
  metodo?: MetodoPago;

  @IsOptional()
  @IsIn(['pendiente', 'finalizada', 'anulada'])
  estado?: EstadoVenta;

  /** Busca por correlativo (A-000012) o nombre de la clienta/trabajador. */
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(60)
  q?: string;

  /** Con pagina la respuesta es un objeto paginado; sin ella, un arreglo (compatibilidad). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite?: number;
}

export class CobroQuery {
  /** Id del pago en Mercado Pago (payment_id de la vuelta), opcional. */
  @IsOptional()
  @Matches(/^\d{1,20}$/, { message: 'idPago no es válido' })
  idPago?: string;
}
