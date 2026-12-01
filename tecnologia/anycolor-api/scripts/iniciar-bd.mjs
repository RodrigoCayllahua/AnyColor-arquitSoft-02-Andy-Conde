// Crea las tablas y carga los datos de prueba.
// Uso: npm run db:iniciar
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';

try {
  process.loadEnvFile('.env');
} catch {
  // sin archivo .env: se usan las variables del entorno (Docker, CI)
}
const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });

await cliente.connect();
// Ejecuta todos los .sql de db/ en orden (01-esquema, 02-datos, 10-..., 20-...)
const archivos = readdirSync('db').filter((f) => f.endsWith('.sql')).sort().map((f) => `db/${f}`);
for (const archivo of archivos) {
  await cliente.query(readFileSync(archivo, 'utf8'));
  console.log('✔ ejecutado', archivo);
}
await cliente.end();
console.log('Base de datos lista.');
