// =============================================================
// Sesión en el navegador.
// Se guarda solo el token JWT y datos NO sensibles (nombre, rol, sede): nunca la clave.
// - Clientas: localStorage, siguen conectadas hasta cerrar sesión o hasta que venza el token.
// - Personal del salón: sessionStorage, la sesión se borra al cerrar la pestaña
//   (más seguro en computadoras compartidas del salón).
// El token caduca solo: si ya venció, la sesión se descarta sin esperar al servidor.
// =============================================================
import type { Usuario } from './api';

const CLAVE = 'anycolor.sesion';

export interface Sesion { token: string; usuario: Usuario }

/** Lee la fecha de vencimiento (exp) del token. No valida la firma: eso lo hace el servidor. */
function venceEn(token: string): number {
  try {
    const carga = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(carga)) as { exp?: number };
    return typeof exp === 'number' ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}

/** Acceso seguro al almacenamiento (puede fallar en modo privado o con el almacenamiento bloqueado). */
function almacen(tipo: 'local' | 'sesion'): Storage | null {
  try {
    return tipo === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function leer(tipo: 'local' | 'sesion'): Sesion | null {
  const a = almacen(tipo);
  const texto = a?.getItem(CLAVE);
  if (!a || !texto) return null;
  try {
    const sesion = JSON.parse(texto) as Sesion;
    if (venceEn(sesion.token) > Date.now()) return sesion;
  } catch {
    /* dato dañado: se descarta abajo */
  }
  a.removeItem(CLAVE);                                 // token vencido o dañado
  return null;
}

export function guardarSesion(sesion: Sesion) {
  almacen('local')?.removeItem(CLAVE);
  almacen('sesion')?.removeItem(CLAVE);
  almacen(sesion.usuario.rol === 'CLIENTE' ? 'local' : 'sesion')?.setItem(CLAVE, JSON.stringify(sesion));
  window.dispatchEvent(new Event('sesion'));          // avisa a la barra de navegación
}

export function obtenerSesion(): Sesion | null {
  if (typeof window === 'undefined') return null;      // en el servidor no hay almacenamiento
  return leer('sesion') ?? leer('local');
}

export function cerrarSesion() {
  almacen('sesion')?.removeItem(CLAVE);
  almacen('local')?.removeItem(CLAVE);
  window.dispatchEvent(new Event('sesion'));
}

/** A dónde va cada rol después de ingresar. */
export const inicioSegunRol = (rol: string) => (rol === 'CLIENTE' ? '/reservar' : '/gestion');
