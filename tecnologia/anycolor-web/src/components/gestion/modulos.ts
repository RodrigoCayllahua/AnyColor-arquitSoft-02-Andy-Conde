import {
  AlarmClock, BarChart3, BookOpen, Boxes, CalendarDays, CircleUser, History, Images, LayoutDashboard, ScrollText, ShoppingCart, Users, UsersRound, type LucideIcon,
} from 'lucide-react';
import type { Rol } from '@/lib/api';

export interface Modulo { href: string; texto: string; icono: LucideIcon; roles: Rol[] }

const TODOS: Rol[] = ['SUPER_ADMIN', 'ADMIN_SEDE', 'CAJERO', 'ESTILISTA'];

/** Módulos del sistema y quién los ve (según el contrato de la API). */
export const MODULOS: Modulo[] = [
  { href: '/gestion', texto: 'Dashboard', icono: LayoutDashboard, roles: ['SUPER_ADMIN', 'ADMIN_SEDE', 'CAJERO'] },
  { href: '/gestion/agenda', texto: 'Agenda', icono: CalendarDays, roles: TODOS },
  { href: '/gestion/ventas', texto: 'Ventas', icono: ShoppingCart, roles: ['SUPER_ADMIN', 'ADMIN_SEDE', 'CAJERO'] },
  { href: '/gestion/historial', texto: 'Historial', icono: History, roles: ['SUPER_ADMIN', 'ADMIN_SEDE', 'CAJERO'] },
  { href: '/gestion/clientas', texto: 'Clientas', icono: UsersRound, roles: ['SUPER_ADMIN', 'ADMIN_SEDE'] },
  { href: '/gestion/personal', texto: 'Personal', icono: Users, roles: ['SUPER_ADMIN', 'ADMIN_SEDE'] },
  { href: '/gestion/asistencia', texto: 'Control horario', icono: AlarmClock, roles: TODOS },
  { href: '/gestion/reportes', texto: 'Reportes', icono: BarChart3, roles: TODOS },
  { href: '/gestion/catalogo', texto: 'Catálogo', icono: BookOpen, roles: ['SUPER_ADMIN', 'ADMIN_SEDE'] },
  { href: '/gestion/inventario', texto: 'Inventario', icono: Boxes, roles: ['SUPER_ADMIN', 'ADMIN_SEDE', 'CAJERO'] },
  { href: '/gestion/contenido', texto: 'Contenido', icono: Images, roles: ['SUPER_ADMIN'] },
  { href: '/gestion/auditoria', texto: 'Auditoría', icono: ScrollText, roles: ['SUPER_ADMIN', 'ADMIN_SEDE'] },
  { href: '/gestion/cuenta', texto: 'Mi cuenta', icono: CircleUser, roles: TODOS },
];

export const NOMBRE_ROL: Record<Rol, string> = {
  CLIENTE: 'Clienta',
  ESTILISTA: 'Estilista',
  CAJERO: 'Cajero',
  ADMIN_SEDE: 'Administrador de sede',
  SUPER_ADMIN: 'Superadministrador',
};
