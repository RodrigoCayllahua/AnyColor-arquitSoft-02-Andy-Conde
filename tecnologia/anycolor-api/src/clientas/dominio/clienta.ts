// =============================================================
// DOMINIO · Clientas (cuentas con rol CLIENTE): contratos y reglas
// =============================================================
import { randomInt } from 'node:crypto';
import type { UsuarioToken } from '../../auth/autorizacion';

export const DIAS_PAPELERA_CLIENTAS = 30;

export interface Clienta {
  id: string;
  nombre: string;
  dni: string | null;
  email: string;
  telefono: string | null;
  puntos: number;
  eliminadoEn?: string | null;
}

export interface DatosClienta {
  nombre: string;
  dni: string | null;
  email: string;
  telefono: string | null;
}

export interface MovimientoPuntos {
  id: string;
  tipo: string;
  puntos: number;
  saldoDespues: number | null;
  detalle: string | null;
  ventaId: string | null;
  fecha: string;
}

/** Ficha que se abre al escanear el QR de la clienta. */
export interface FichaClienta extends Clienta {
  puntosEnSoles: number;
  qrToken: string;
  ultimasCitas: {
    id: string;
    inicio: string;
    estado: string;
    servicio: string;
    estilista: string;
    sede: string;
  }[];
  ultimasCompras: {
    id: string;
    correlativo: string;
    fecha: string;
    total: number;
    estado: string;
    sede: string;
  }[];
}

export interface RepositorioClientas {
  crear(
    datos: DatosClienta & { hashClave: string },
    actor: UsuarioToken,
  ): Promise<Clienta>;
  actualizar(
    id: string,
    cambios: Partial<DatosClienta>,
    actor: UsuarioToken,
  ): Promise<Clienta | null>;
  buscar(id: string): Promise<Clienta | null>;
  ocultar(id: string, actor: UsuarioToken): Promise<boolean>;
  papelera(): Promise<Clienta[]>;
  restaurar(id: string, actor: UsuarioToken): Promise<boolean>;
  restablecerClave(
    id: string,
    hashClave: string,
    actor: UsuarioToken,
  ): Promise<boolean>;
  qrDe(id: string): Promise<string | null>;
  ficha(
    filtro: { id?: string; qrToken?: string },
    sedeId: string | null,
  ): Promise<FichaClienta | null>;
  movimientos(id: string): Promise<MovimientoPuntos[]>;
}

// Sin 0, O, 1, I, l para que la clave temporal se dicte sin confundirse
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
const DIGITOS = '23456789';

/** Clave temporal de 10 caracteres con letras y números (cumple la regla de claves). */
export function generarClaveTemporal(): string {
  const todos = LETRAS + DIGITOS;
  const caracteres: string[] = [
    LETRAS[randomInt(LETRAS.length)],
    DIGITOS[randomInt(DIGITOS.length)],
  ];
  while (caracteres.length < 10)
    caracteres.push(todos[randomInt(todos.length)]);
  // mezcla Fisher-Yates para no dejar letra y número siempre al inicio
  for (let i = caracteres.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
  }
  return caracteres.join('');
}
