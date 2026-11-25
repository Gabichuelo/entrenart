import {
  Building2,
  CalendarDays,
  Clock,
  FileSpreadsheet,
  Inbox,
  LayoutDashboard,
  Receipt,
  ShieldCheck,
  UserCheck,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '@/types/erp';

export interface NavItemConfig {
  id: string;
  label: string;
  shortLabel: string;
  path: string;
  icon: LucideIcon;
  roles: Role[];
  phase: 'Fase 1' | 'Fase 2' | 'Fase 3' | 'Fase 4' | 'Fase 5' | 'Fase 6';
  description: string;
  keywords: string[];
  mobilePrimary?: boolean;
}

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Inicio',
    shortLabel: 'Inicio',
    path: '/',
    icon: LayoutDashboard,
    roles: ['SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR', 'CLIENTE'],
    phase: 'Fase 1',
    description: 'Panel ejecutivo, métricas y estado de fases',
    keywords: ['dashboard', 'inicio', 'resumen', 'kpi', 'panel'],
    mobilePrimary: true,
  },
  {
    id: 'venues-services',
    label: 'Sedes y Servicios',
    shortLabel: 'Sedes',
    path: '/sedes-servicios',
    icon: Building2,
    roles: ['SUPER_ADMIN', 'ADMIN_RECEPCION'],
    phase: 'Fase 1',
    description: 'Catálogo multi-sede, reglas de servicio y formularios públicos',
    keywords: ['sedes', 'servicios', 'catalogo', 'precios', 'iva', 'aforo'],
    mobilePrimary: true,
  },
  {
    id: 'demandas',
    label: 'Demandas',
    shortLabel: 'Demandas',
    path: '/demandas',
    icon: Inbox,
    roles: ['SUPER_ADMIN', 'ADMIN_RECEPCION', 'CLIENTE'],
    phase: 'Fase 2',
    description: 'Bandeja de solicitudes públicas, lista de espera e inscripciones',
    keywords: ['demandas', 'inscripciones', 'formularios', 'lista espera'],
    mobilePrimary: true,
  },
  {
    id: 'crm',
    label: 'CRM Clientes',
    shortLabel: 'CRM',
    path: '/crm',
    icon: Users,
    roles: ['SUPER_ADMIN', 'ADMIN_RECEPCION'],
    phase: 'Fase 2',
    description: 'Fichas de clientes, menores/tutores, cuotas, bonos y acceso QR',
    keywords: ['crm', 'clientes', 'menores', 'tutores', 'cuotas', 'bonos', 'rgpd'],
  },
  {
    id: 'calendario',
    label: 'Calendario',
    shortLabel: 'Agenda',
    path: '/calendario',
    icon: CalendarDays,
    roles: ['SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR', 'CLIENTE'],
    phase: 'Fase 3',
    description: 'Reservas, sesiones grupales/individuales y control de asistencia',
    keywords: ['calendario', 'clases', 'reservas', 'asistencia', 'agenda'],
    mobilePrimary: true,
  },
  {
    id: 'fichaje',
    label: 'Fichaje ITSS',
    shortLabel: 'Fichaje',
    path: '/fichaje',
    icon: Clock,
    roles: ['SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'],
    phase: 'Fase 4',
    description: 'Registro horario inmutable de entradas, salidas y pausas',
    keywords: ['fichaje', 'jornada', 'horas', 'entrada', 'salida', 'itss'],
    mobilePrimary: true,
  },
  {
    id: 'rrhh',
    label: 'Portal RRHH',
    shortLabel: 'RRHH',
    path: '/rrhh',
    icon: UserCheck,
    roles: ['SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'],
    phase: 'Fase 4',
    description: 'Convenio 2026, permisos, vacaciones y alertas documentales',
    keywords: ['rrhh', 'vacaciones', 'convenio', 'permisos', 'certificados'],
    mobilePrimary: true,
  },
  {
    id: 'inspeccion-itss',
    label: 'Inspección Laboral ITSS',
    shortLabel: 'ITSS',
    path: '/inspeccion-itss',
    icon: ShieldCheck,
    roles: ['SUPER_ADMIN', 'INSPECTOR_LABORAL'],
    phase: 'Fase 4',
    description: 'Portal de solo lectura para auditoría e Inspección de Trabajo',
    keywords: ['inspeccion', 'itss', 'auditoria', 'inmutable', 'laboral'],
    mobilePrimary: true,
  },
  {
    id: 'facturacion',
    label: 'Facturación VERI*FACTU',
    shortLabel: 'Facturas',
    path: '/facturacion',
    icon: FileSpreadsheet,
    roles: ['SUPER_ADMIN', 'ADMIN_RECEPCION', 'CLIENTE'],
    phase: 'Fase 5',
    description: 'Facturas encadenadas SHA-256, remesas SEPA y cobros',
    keywords: ['facturacion', 'facturas', 'verifactu', 'sepa', 'cobros'],
    mobilePrimary: true,
  },
  {
    id: 'gastos',
    label: 'Gastos y Proveedores',
    shortLabel: 'Gastos',
    path: '/gastos',
    icon: Receipt,
    roles: ['SUPER_ADMIN', 'ADMIN_RECEPCION'],
    phase: 'Fase 5',
    description: 'Proveedores, gastos por sede y rentabilidad multi-centro',
    keywords: ['gastos', 'proveedores', 'compras', 'rentabilidad'],
  },
  {
    id: 'automatizaciones',
    label: 'Automatizaciones',
    shortLabel: 'Piloto',
    path: '/automatizaciones',
    icon: Zap,
    roles: ['SUPER_ADMIN', 'ADMIN_RECEPCION'],
    phase: 'Fase 6',
    description: 'Piloto automático y centro de notificaciones demo (Email/WhatsApp)',
    keywords: ['automatizaciones', 'email', 'whatsapp', 'notificaciones', 'piloto'],
  },
];

export function getNavItemsForRole(role: Role): NavItemConfig[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role)).map((item) => {
    if (role === 'TRABAJADOR' && item.id === 'calendario') {
      return { ...item, label: 'Mis Clases / Asistencia', shortLabel: 'Mis Clases' };
    }
    if (role === 'CLIENTE') {
      if (item.id === 'calendario') return { ...item, label: 'Mis Reservas', shortLabel: 'Reservas' };
      if (item.id === 'demandas') return { ...item, label: 'Mis Inscripciones', shortLabel: 'Inscripciones' };
      if (item.id === 'facturacion') return { ...item, label: 'Mis Facturas', shortLabel: 'Facturas' };
    }
    return item;
  });
}

export function getDefaultRouteForRole(role: Role): string {
  if (role === 'INSPECTOR_LABORAL') return '/inspeccion-itss';
  return '/';
}

export function canRoleAccessPath(role: Role, pathname: string): boolean {
  if (pathname.startsWith('/f/')) return true;
  const items = getNavItemsForRole(role);
  return items.some((item) => item.path === pathname);
}
