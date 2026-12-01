import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import type { Pool } from 'pg';
import { BONO_BIENVENIDA } from '../clientas/dominio/puntos';
import { registrarAuditoria } from '../compartido/auditoria';
import { POOL } from '../compartido/base-datos.module';
import type { CambiarClaveDto, LoginDto, RegistroDto } from './auth.dto';
import type { UsuarioToken } from './autorizacion';
import { IntentosLogin } from './intentos-login';

const COSTO_BCRYPT = 10;
// Hash de relleno: si el correo no existe igual se compara una clave, así el tiempo de
// respuesta es el mismo y un atacante no puede descubrir qué correos están registrados.
const HASH_FALSO = bcrypt.hashSync(
  'clave-inexistente-para-igualar-tiempos',
  COSTO_BCRYPT,
);

@Injectable()
export class AuthService {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    private readonly jwt: JwtService,
    private readonly intentos: IntentosLogin,
    private readonly config: ConfigService,
  ) {}

  async login(dto: LoginDto, ip: string) {
    await this.intentos.verificar(dto.email, ip);

    // Consulta parametrizada ($1): el correo nunca se pega dentro del SQL
    const { rows } = await this.pool.query(
      'SELECT id, nombre, hash_clave, rol, sede_id, debe_cambiar_clave FROM usuarios WHERE email = $1 AND eliminado_en IS NULL',
      [dto.email],
    );
    const u = rows[0];
    const claveCorrecta = await bcrypt.compare(
      dto.clave,
      u?.hash_clave ?? HASH_FALSO,
    );
    // Mismo mensaje si no existe el correo o si la clave falla: no damos pistas a un atacante.
    if (!u || !claveCorrecta) {
      await this.intentos.registrarFallo(dto.email, ip);
      throw new UnauthorizedException('Correo o clave incorrectos');
    }
    await this.intentos.limpiar(dto.email, ip);
    return this.emitirToken(
      { sub: u.id, nombre: u.nombre, rol: u.rol, sedeId: u.sede_id },
      Boolean(u.debe_cambiar_clave),
    );
  }

  /** Cambia la clave del propio usuario (todos los roles) y apaga el aviso de clave inicial. */
  async cambiarClave(usuario: UsuarioToken, dto: CambiarClaveDto) {
    const { rows } = await this.pool.query<{ hash_clave: string }>(
      'SELECT hash_clave FROM usuarios WHERE id = $1 AND eliminado_en IS NULL',
      [usuario.sub],
    );
    if (
      !rows[0] ||
      !(await bcrypt.compare(dto.claveActual, rows[0].hash_clave))
    )
      throw new UnauthorizedException('La clave actual no es correcta');
    if (dto.claveActual === dto.claveNueva)
      throw new BadRequestException(
        'La clave nueva debe ser distinta a la actual',
      );
    const hash = await bcrypt.hash(dto.claveNueva, COSTO_BCRYPT);
    await this.pool.query(
      'UPDATE usuarios SET hash_clave = $2, debe_cambiar_clave = false WHERE id = $1',
      [usuario.sub, hash],
    );
    await registrarAuditoria(this.pool, {
      sedeId: usuario.sedeId,
      usuarioId: usuario.sub,
      accion: 'auth.cambiar_clave',
      entidad: 'usuario',
      entidadId: usuario.sub,
    });
    return { ok: true };
  }

  async registrarCliente(dto: RegistroDto) {
    const hash = await bcrypt.hash(dto.clave, COSTO_BCRYPT);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // El rol se fija en el servidor: nadie puede registrarse como administrador
      const { rows } = await client.query(
        `INSERT INTO usuarios (nombre, email, hash_clave, rol, telefono)
         VALUES ($1, $2, $3, 'CLIENTE', $4) RETURNING id`,
        [dto.nombre, dto.email, hash, dto.telefono ?? null],
      );
      // Bono inicial del Club AnyColor
      await client.query(
        `INSERT INTO puntos_movimientos (cliente_id, tipo, puntos, detalle)
         VALUES ($1, 'bono', $2, 'Bono de bienvenida')`,
        [rows[0].id, BONO_BIENVENIDA],
      );
      await client.query('COMMIT');
      return this.emitirToken({
        sub: rows[0].id,
        nombre: dto.nombre,
        rol: 'CLIENTE',
        sedeId: null,
      });
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      if ((e as { code?: string }).code === '23505')
        throw new ConflictException('Ese correo ya está registrado');
      throw e;
    } finally {
      client.release();
    }
  }

  // El token solo lleva lo necesario para autorizar: nunca la clave, el hash ni datos personales
  // Duración por rol: clientas 4 días, personal 8 horas (se pueden ajustar por entorno)
  private async emitirToken(usuario: UsuarioToken, debeCambiarClave = false) {
    const expiresIn =
      usuario.rol === 'CLIENTE'
        ? this.config.get<string>('JWT_DURACION_CLIENTE', '4d')
        : this.config.get<string>('JWT_DURACION', '8h');
    const token = await this.jwt.signAsync(
      { ...usuario },
      { expiresIn: expiresIn as never },
    );
    return { token, usuario, debeCambiarClave };
  }
}
