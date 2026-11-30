import {
  BookOpen, Boxes, CalendarDays, Images, LayoutDashboard, ScrollText, ShoppingCart, Users, UsersRound, type LucideIcon,
} from 'lucide-react';
import type { Rol } from '@/lib/api';

export interface Modulo { href: string; texto: string; icono: LucideIcon; roles: Rol[] }

/** Módulos del sistema y quién los ve (según el contrato de la API). */
export const MODULOS: Modulo[] = [
  { href: '/gestion', texto: 'Dashboard', icono: LayoutDashboard, roles: ['SUPER_ADMIN', 'ADMIN_SEDE', 'CAJERO'] },
  { href: '/gestion/agenda', texto: 'Agenda', icono: CalendarDays, roles: ['SUPER_ADMIN', 'ADMIN_SEDE', 'CAJERO', 'ESTILISTA'] },
  { href: '/gestion/clientas', texto: 'Clientas', icono: UsersRound, roles: ['SUPER_ADMIN', 'ADMIN_SEDE'] },
  { href: '/gestion/ventas', texto: 'Ventas', icono: ShoppingCart, roles: ['SUPER_ADMIN', 'ADMIN_SEDE', 'CAJERO'] },
  { href: '/gestion/inventario', texto: 'Inventario', icono: Boxes, roles: ['SUPER_ADMIN', 'ADMIN_SEDE', 'CAJERO'] },
  { href: '/gestion/catalogo', texto: 'Catálogo', icono: BookOpen, roles: ['SUPER_ADMIN', 'ADMIN_SEDE'] },
  { href: '/gestion/contenido', texto: 'Contenido', icono: Images, roles: ['SUPER_ADMIN'] },
  { href: '/gestion/personal', texto: 'Personal', icono: Users, roles: ['SUPER_ADMIN', 'ADMIN_SEDE'] },
  { href: '/gestion/auditoria', texto: 'Auditoría', icono: ScrollText, roles: ['SUPER_ADMIN', 'ADMIN_SEDE'] },
];

export const NOMBRE_ROL: Record<Rol, string> = {
  CLIENTE: 'Clienta',
  ESTILISTA: 'Estilista',
  CAJERO: 'Cajero',
  ADMIN_SEDE: 'Administrador de sede',
  SUPER_ADMIN: 'Superadministrador',
};
