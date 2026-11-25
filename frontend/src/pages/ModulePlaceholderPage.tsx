import * as React from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Inbox,
  Lock,
  Receipt,
  ShieldCheck,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiClient } from '@/lib/api';
import type { InspectionSummary } from '@/types/erp';

export type ModuleKey =
  | 'demandas'
  | 'crm'
  | 'calendario'
  | 'fichaje'
  | 'rrhh'
  | 'inspeccion-itss'
  | 'facturacion'
  | 'gastos';

interface ModuleMeta {
  title: string;
  phase: string;
  subtitle: string;
  icon: LucideIcon;
  highlights: string[];
  databaseModels: string[];
}

const MODULE_INFO: Record<ModuleKey, ModuleMeta> = {
  demandas: {
    title: 'Bandeja de Demandas e Inscripciones',
    phase: 'Fase 2',
    subtitle:
      'Gestión de solicitudes entrantes desde los formularios públicos /f/:slug, lista de espera y validación documental.',
    icon: Inbox,
    highlights: [
      'Flujo de estados: CONSULTA → PENDIENTE_REVISION → LISTA_ESPERA → CONFIRMADO → ACTIVO',
      'Notificaciones automáticas por correo y WhatsApp según sede y servicio',
      'Conversión directa de demanda confirmada a ficha de cliente y alta de cuota',
    ],
    databaseModels: ['FormTemplate', 'DemandSubmission', 'DemandStatusHistory', 'NotificationLog'],
  },
  crm: {
    title: 'CRM de Clientes, Menores y Cuotas',
    phase: 'Fase 2',
    subtitle:
      'Expediente completo de socios, vinculación recursiva de tutores legales para menores, datos médicos RGPD y control de acceso QR.',
    icon: Users,
    highlights: [
      'Relación padre/madre/tutor legal obligatoria en natación infantil y bebés (18-36 meses)',
      'Campo médico protegido con auditoría RGPD para estimulación acuática en poblaciones especiales',
      'Cuotas recurrentes, bonos por sesiones restantes, congelación temporal y firma digital',
    ],
    databaseModels: ['ClientProfile', 'ClientDocument', 'MembershipPlan', 'ClientMembership', 'AccessCheckIn'],
  },
  calendario: {
    title: 'Calendario, Grupos y Control de Asistencia',
    phase: 'Fase 3',
    subtitle:
      'Planificación semanal de grupos por sede, reservas de alumnos, lista de espera automática y registro de asistencia por monitor.',
    icon: CalendarDays,
    highlights: [
      'Calendario codificado por color de las 5 sedes de ENTRENAR-T',
      'Respeto automático de ventana de cancelación (12h, 24h o 72h según servicio)',
      'Notas de progreso técnico e incidencias por sesión para el equipo docente',
    ],
    databaseModels: ['ActivityGroup', 'ClassSession', 'Booking'],
  },
  fichaje: {
    title: 'Fichaje Laboral Inmutable (RDL 8/2019)',
    phase: 'Fase 4',
    subtitle:
      'Registro diario de jornada con sello temporal de servidor, hash de integridad y solicitud trazada de rectificaciones.',
    icon: Clock,
    highlights: [
      'Tabla TimeEntry estrictamente inmutable (sin borrado ni edición directa)',
      'Rectificaciones append-only vinculadas al fichaje original con motivo y revisión',
      'Geolocalización opcional para servicios en Lugar Variable y eventos externos',
    ],
    databaseModels: ['TimeEntry', 'TimeEntryRectification'],
  },
  rrhh: {
    title: 'Portal RRHH y Convenio Estatal 2026',
    phase: 'Fase 4',
    subtitle:
      'Gestión de contratos, variaciones de jornada, festivos nacionales/autonómicos/locales, permisos y alertas documentales.',
    icon: UserCheck,
    highlights: [
      'Validación automática de permisos contra el Convenio Estatal de Instalaciones Deportivas',
      'Alertas de caducidad de Certificados de Delitos de Naturaleza Sexual y Socorrismo',
      'Control de jornada anual, vacaciones pendientes y bajas médicas',
    ],
    databaseModels: ['CollectiveAgreement', 'PublicHoliday', 'EmployeeProfile', 'LeaveRequest', 'HRDocument', 'HRAlert'],
  },
  'inspeccion-itss': {
    title: 'Portal de Inspección Laboral (ITSS)',
    phase: 'Fase 4 · Operativo en Solo Lectura',
    subtitle:
      'Vista auditada y de acceso exclusivo de solo lectura para la Inspección de Trabajo y Seguridad Social.',
    icon: ShieldCheck,
    highlights: [
      'Bloqueo estricto en middleware RBAC: solo GET/HEAD/OPTIONS en rutas de inspección',
      'Conservación legal garantizada de registros horarios durante 4 años',
      'Trazabilidad íntegra de rectificaciones y sellos de servidor sin alteración posible',
    ],
    databaseModels: ['TimeEntry', 'TimeEntryRectification', 'AuditLog', 'EmployeeProfile'],
  },
  facturacion: {
    title: 'Facturación VERI*FACTU (RD 1007/2023) y Remesas SEPA',
    phase: 'Fase 5',
    subtitle:
      'Emisión de facturas ordinarias, simplificadas, rectificativas y presupuestos con encadenamiento criptográfico SHA-256.',
    icon: FileSpreadsheet,
    highlights: [
      'Encadenamiento inmutable verifactuPrevHash → verifactuHash y payload QR AEAT',
      'Prohibición estructural de borrado físico o lógico en facturas emitidas',
      'Generación de remesas SEPA XML (ISO 20022) y conciliación de cobros',
    ],
    databaseModels: ['InvoiceSeries', 'Invoice', 'InvoiceLine', 'FiscalEventLog', 'Payment', 'SepaRemittance'],
  },
  gastos: {
    title: 'Proveedores, Gastos y Rentabilidad Multi-Sede',
    phase: 'Fase 5',
    subtitle:
      'Control de facturas recibidas, alquileres municipales, material deportivo y cuenta de resultados por cada una de las 5 sedes.',
    icon: Receipt,
    highlights: [
      'Imputación directa de gastos por sede y categoría contable',
      'Gestión documental de proveedores y vencimientos de pago',
      'Comparativa de margen operativo entre sedes propias, piscina, centro cultural y eventos',
    ],
    databaseModels: ['Supplier', 'Expense'],
  },
};

export function ModulePlaceholderPage({ moduleKey }: { moduleKey: ModuleKey }) {
  const info = MODULE_INFO[moduleKey];
  const Icon = info.icon;
  const [inspection, setInspection] = React.useState<InspectionSummary | null>(null);

  React.useEffect(() => {
    if (moduleKey !== 'inspeccion-itss') return;
    let active = true;
    apiClient.getInspectionSummary().then((res) => {
      if (active) setInspection(res.summary);
    });
    return () => {
      active = false;
    };
  }, [moduleKey]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
            <Icon className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">{info.title}</h1>
              <Badge variant={moduleKey === 'inspeccion-itss' ? 'warning' : 'secondary'}>
                {info.phase}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{info.subtitle}</p>
          </div>
        </div>
      </div>

      {moduleKey === 'inspeccion-itss' && inspection && (
        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Lock className="h-4 w-4 text-amber-700" />
                Resumen Ejecutivo de Inspección Laboral (Solo Lectura)
              </CardTitle>
              <Badge variant="warning">RDL 8/2019 · Conservación {inspection.retentionYears} años</Badge>
            </div>
            <CardDescription>{inspection.readOnlyNotice}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border bg-white p-3">
                <p className="text-xs text-muted-foreground">Razón social / CIF</p>
                <p className="mt-1 text-sm font-semibold text-foreground">{inspection.companyName}</p>
                <p className="text-xs text-muted-foreground">{inspection.cif}</p>
              </div>
              <div className="rounded-xl border bg-white p-3">
                <p className="text-xs text-muted-foreground">Plantilla en alta</p>
                <p className="mt-1 text-2xl font-bold text-foreground">
                  {inspection.totalEmployees}
                </p>
                <p className="text-xs text-muted-foreground">Trabajadores registrados</p>
              </div>
              <div className="rounded-xl border bg-white p-3">
                <p className="text-xs text-muted-foreground">Fichajes hoy</p>
                <p className="mt-1 text-2xl font-bold text-foreground">
                  {inspection.activeTimeEntriesToday}
                </p>
                <p className="text-xs text-muted-foreground">Registros inmutables</p>
              </div>
              <div className="rounded-xl border bg-white p-3">
                <p className="text-xs text-muted-foreground">Rectificaciones pendientes</p>
                <p className="mt-1 text-2xl font-bold text-foreground">
                  {inspection.pendingRectifications}
                </p>
                <p className="text-xs text-muted-foreground">Trazabilidad append-only</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Convenio aplicable: <strong className="text-foreground">{inspection.collectiveAgreement}</strong>
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Capacidades incluidas en este módulo</CardTitle>
            <CardDescription>
              Diseño funcional preparado sobre el esquema Prisma de PostgreSQL.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {info.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-foreground">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Modelos de datos y endpoints preparados</CardTitle>
            <CardDescription>
              Entidades ya modeladas en base de datos para despliegue sin migraciones disruptivas.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {info.databaseModels.map((model) => (
                <Badge key={model} variant="outline" className="font-mono text-xs">
                  {model}
                </Badge>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              La arquitectura modular de ENTRENAR-T permite activar este módulo progresivamente en{' '}
              <strong>{info.phase}</strong> manteniendo intacta la seguridad RBAC y el historial de
              auditoría.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
