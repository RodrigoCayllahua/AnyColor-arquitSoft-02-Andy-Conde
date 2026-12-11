// =============================================================
// Conexión a PostgreSQL compartida por todos los módulos.
// Un "pool" mantiene varias conexiones abiertas y las reutiliza.
// =============================================================
import { Global, Module, OnApplicationShutdown, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';

export const POOL = Symbol('PoolPostgres');
/**
 * Pool de solo lectura (escalabilidad de BD): si existe DATABASE_URL_LECTURA apunta a una
 * réplica de lectura de Neon; si no, es el mismo pool principal. Lo usan las consultas
 * públicas más frecuentes (catálogo) para descargar a la base principal.
 */
export const POOL_LECTURA = Symbol('PoolPostgresLectura');

/** Opciones comunes: tamaño configurable y conexiones ociosas liberadas (Neon escala a cero). */
const opciones = (config: ConfigService, url: string) => ({
  connectionString: url,
  max: Number(config.get('DB_POOL_MAX') ?? 20),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

@Global()
@Module({
  providers: [
    {
      provide: POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Pool(opciones(config, config.getOrThrow<string>('DATABASE_URL'))),
    },
    {
      provide: POOL_LECTURA,
      inject: [ConfigService, POOL],
      useFactory: (config: ConfigService, principal: Pool) => {
        const replica = config.get<string>('DATABASE_URL_LECTURA');
        return replica ? new Pool(opciones(config, replica)) : principal;
      },
    },
  ],
  exports: [POOL, POOL_LECTURA],
})
export class BaseDatosModule implements OnApplicationShutdown {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(POOL_LECTURA) private readonly lectura: Pool,
  ) {}

  async onApplicationShutdown() {
    if (this.lectura !== this.pool) await this.lectura.end();
    await this.pool.end();
  }
}
