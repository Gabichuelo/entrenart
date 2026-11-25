import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  Clock,
  Euro,
  Inbox,
  Layers,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { ExportButtons } from '@/components/shared/ExportButtons';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/context/AuthContext';
import { ROLE_META, VENUE_TYPE_LABELS } from '@/data/demoSeed';
import { apiClient } from '@/lib/api';
import { cn, formatCurrency } from '@/lib/utils';
import type { ExecutiveAnalytics, NotificationSummary, Service, Venue } from '@/types/erp';

const ROADMAP_PHASES = [
  {
    phase: 'Fase 1',
    title: 'Núcleo, Auth RBAC y Multi-Sede',
    status: 'Operativa',
    detail: '5 Sedes, 11 Servicios, Auth JWT + Refresh, RBAC 5 roles e Inspector ITSS.',
    active: true,
  },
  {
    phase: 'Fase 2',
    title: 'Formularios Públicos, Demandas y CRM',
    status: 'Operativa',
    detail: 'Inscripciones /f/:slug + QR, pipeline 7 estados, CRM, firma digital, PDF y bonos.',
    active: true,
  },
  {
    phase: 'Fase 3',
    title: 'Calendario, Grupos y Reservas',
    status: 'Operativa',
    detail: 'Agenda multi-sede, lista de espera FIFO automática y vista móvil de monitor.',
    active: true,
  },
  {
    phase: 'Fase 4',
    title: 'Control Horario ITSS y Portal RRHH',
    status: 'Operativa',
    detail: 'Fichaje inmutable SHA-256, convenio 2026, documentos firmables y exportación ITSS.',
    active: true,
  },
  {
    phase: 'Fase 5',
    title: 'Facturación VERI*FACTU, SEPA y Gastos',
    status: 'Operativa',
    detail: 'Encadenamiento SHA-256 RD 1007/2023, remesas SEPA pain.008 y Dashboard Ejecutivo.',
    active: true,
  },
];

export function DashboardPage() {
  const { user } = useAuth();
  const [venues, setVenues] = React.useState<Venue[]>([]);
  const [services, setServices] = React.useState<Service[]>([]);
  const [analytics, setAnalytics] = React.useState<ExecutiveAnalytics | null>(null);
  const [filterVenueId, setFilterVenueId] = React.useState<string>('ALL');
  const [filterServiceId, setFilterServiceId] = React.useState<string>('ALL');

  const [demandsCount, setDemandsCount] = React.useState<number>(0);
  const [clientsCount, setClientsCount] = React.useState<number>(0);
  const [todaySessionsCount, setTodaySessionsCount] = React.useState<number>(0);
  const [openAlertsCount, setOpenAlertsCount] = React.useState<number>(0);
  const [clockStateLabel, setClockStateLabel] = React.useState<string>('Listo');
  const [notifSummary, setNotifSummary] = React.useState<NotificationSummary | null>(null);
  const [loading, setLoading] = React.useState(true);

  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN_RECEPCION';

  React.useEffect(() => {
    let active = true;
    const isWorker = user?.role === 'TRABAJADOR';
    const canReadClients = isAdmin || isWorker;
    const todayKey = new Date().toISOString().slice(0, 10);

    Promise.all([
      apiClient.getCatalog(),
      isAdmin
        ? apiClient.listDemands().catch(() => [])
        : user?.role === 'CLIENTE'
          ? apiClient.listDemands({ mineOnly: true }).catch(() => [])
          : Promise.resolve([]),
      canReadClients ? apiClient.listClients().catch(() => []) : Promise.resolve([]),
      apiClient
        .listSessions({ from: `${todayKey}T00:00:00`, to: `${todayKey}T23:59:59` })
        .catch(() => []),
      isAdmin || isWorker ? apiClient.listHrAlerts().catch(() => []) : Promise.resolve([]),
      isAdmin || isWorker ? apiClient.getTodayClockStatus().catch(() => null) : Promise.resolve(null),
      isAdmin ? apiClient.getNotificationSummary().catch(() => null) : Promise.resolve(null),
    ])
      .then(([catalog, demandsList, clientsList, todaySessions, hrAlerts, clockStatus, autoSum]) => {
        if (!active) return;
        setVenues(catalog.venues);
        setServices(catalog.services);
        setDemandsCount(demandsList.length);
        setClientsCount(clientsList.length);
        setTodaySessionsCount(todaySessions.length);
        setOpenAlertsCount(hrAlerts.filter((a) => !a.isResolved).length);
        if (autoSum) setNotifSummary(autoSum);
        if (clockStatus) {
          setClockStateLabel(
            clockStatus.state === 'WORKING'
              ? 'Trabajando'
              : clockStatus.state === 'PAUSED'
                ? 'En pausa'
                : clockStatus.state === 'FINISHED'
                  ? 'Finalizada'
                  : 'Sin iniciar',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.role, isAdmin]);

  React.useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    apiClient
      .getExecutiveAnalytics({
        venueId: filterVenueId,
        serviceId: filterServiceId,
        year: 2026,
      })
      .then((res) => {
        if (active) setAnalytics(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAdmin, filterVenueId, filterServiceId]);

  if (!user) return null;

  const roleMeta = ROLE_META[user.role];
  const filteredServicesOptions = services.filter(
    (s) => filterVenueId === 'ALL' || s.venueId === filterVenueId,
  );

  const roleKpis =
    user.role === 'TRABAJADOR'
      ? [
          {
            label: 'Sedes activas asignables',
            value: String(venues.length),
            sub: 'ENTRENAR-T, Los Planos, San Julián y más',
            icon: Building2,
          },
          {
            label: 'Clientes / Alumnos',
            value: String(clientsCount),
            sub: 'Fichas activas disponibles',
            icon: Users,
          },
          {
            label: 'Fichaje RDL 8/2019',
            value: clockStateLabel,
            sub: `${openAlertsCount} alertas RRHH abiertas`,
            icon: Clock,
          },
          {
            label: 'Sesiones hoy',
            value: String(todaySessionsCount),
            sub: 'Agenda del monitor y asistencia',
            icon: CalendarDays,
          },
        ]
      : user.role === 'CLIENTE'
        ? [
            {
              label: 'Sedes disponibles',
              value: String(venues.length),
              sub: 'Centros e instalaciones activas',
              icon: Building2,
            },
            {
              label: 'Programas deportivos',
              value: String(services.length),
              sub: 'Grupales, individuales, piscina y más',
              icon: Sparkles,
            },
            {
              label: 'Mis inscripciones',
              value: String(demandsCount),
              sub: 'Solicitudes registradas',
              icon: Inbox,
            },
            {
              label: 'Área personal',
              value: 'Cliente',
              sub: 'Reservas, inscripciones y facturas',
              icon: ShieldCheck,
            },
          ]
        : [
            {
              label: 'Ingresos Facturados (Base)',
              value: analytics ? formatCurrency(analytics.kpis.totalRevenue) : '...',
              sub: `Gastos: ${analytics ? formatCurrency(analytics.kpis.totalExpenses) : '...'}`,
              icon: Euro,
            },
            {
              label: 'Margen Neto Multi-Sede',
              value: analytics ? formatCurrency(analytics.kpis.netMargin) : '...',
              sub: `Impagos / Pendiente: ${analytics ? formatCurrency(analytics.kpis.pendingOverdueAmount) : '...'}`,
              icon: TrendingUp,
            },
            {
              label: 'Clientes Activos / Retención',
              value: analytics
                ? `${analytics.kpis.activeClients} (${analytics.kpis.retentionRatePercent}%)`
                : String(clientsCount),
              sub: `Demandas en bandeja: ${demandsCount}`,
              icon: Users,
            },
            {
              label: 'Ocupación / Horas Personal',
              value: analytics
                ? `${analytics.kpis.averageOccupancyPercent}% · ${analytics.kpis.staffWorkedHours}h`
                : `${todaySessionsCount} ses.`,
              sub: `Alertas RRHH abiertas: ${openAlertsCount}`,
              icon: CalendarDays,
            },
          ];

  const maxAbsValue = Math.max(
    1,
    ...(analytics?.venueProfitability.flatMap((v) => [v.revenue, v.expenses]) || [1]),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Hola, {user.firstName} {user.lastName}
            </h1>
            <Badge variant="outline" className={roleMeta.badgeClass}>
              {roleMeta.label}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{roleMeta.description}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <>
              <Link
                to="/facturacion"
                className={cn(buttonVariants({ variant: 'outline' }), 'gap-2')}
              >
                <Euro className="h-4 w-4" />
                Facturación VERI*FACTU
              </Link>
              <Link
                to="/demandas"
                className={cn(buttonVariants({ variant: 'outline' }), 'gap-2')}
              >
                <Inbox className="h-4 w-4" />
                Demandas
              </Link>
              <Link
                to="/sedes-servicios"
                className={cn(buttonVariants({ variant: 'default' }), 'gap-2')}
              >
                Sedes y Servicios
                <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          )}
          {user.role === 'TRABAJADOR' && (
            <>
              <Link
                to="/calendario?tab=monitor"
                className={cn(buttonVariants({ variant: 'outline' }), 'gap-2')}
              >
                <CalendarDays className="h-4 w-4" />
                Vista Monitor (Hoy)
              </Link>
              <Link
                to="/fichaje"
                className={cn(buttonVariants({ variant: 'default' }), 'gap-2')}
              >
                Ir a Fichaje ITSS
                <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          )}
          {user.role === 'CLIENTE' && (
            <Link
              to="/facturacion"
              className={cn(buttonVariants({ variant: 'default' }), 'gap-2')}
            >
              Ver Mis Facturas
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>

      {/* Executive Filters Bar (Admins) */}
      {isAdmin && (
        <Card>
          <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:max-w-xl">
              <Select
                value={filterVenueId}
                onChange={(e) => {
                  setFilterVenueId(e.target.value);
                  setFilterServiceId('ALL');
                }}
              >
                <option value="ALL">Todas las sedes (Global)</option>
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>

              <Select
                value={filterServiceId}
                onChange={(e) => setFilterServiceId(e.target.value)}
              >
                <option value="ALL">Todos los servicios</option>
                {filteredServicesOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>

            {analytics && (
              <ExportButtons
                filename="informe-ejecutivo-entrenar-t"
                sheetName="Rentabilidad_Sedes"
                title="Informe Ejecutivo Multi-Sede ENTRENAR-T"
                columns={[
                  { header: 'Código Sede', accessor: (r) => r.venueCode },
                  { header: 'Sede', accessor: (r) => r.venueName },
                  { header: 'Ingresos Base', accessor: (r) => r.revenue },
                  { header: 'Gastos Base', accessor: (r) => r.expenses },
                  { header: 'Margen Neto', accessor: (r) => r.netMargin },
                  { header: 'Margen %', accessor: (r) => `${r.marginPercent}%` },
                ]}
                rows={analytics.venueProfitability}
              />
            )}
          </CardContent>
        </Card>
      )}

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {roleKpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {kpi.label}
                </CardTitle>
                <Icon className="h-4 w-4 text-orange-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground">
                  {loading ? '...' : kpi.value}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{kpi.sub}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Rentabilidad por Sede Chart (Admins) */}
      {isAdmin && analytics && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                Rentabilidad por Sede (Ingresos vs Gastos)
              </CardTitle>
              <CardDescription>
                Comparativa multi-sede en tiempo real filtrada por sede y servicio.
              </CardDescription>
            </div>
            {analytics.kpis.overdueCount > 0 && (
              <Badge variant="warning" className="gap-1">
                <AlertTriangle className="h-3.5 w-3.5" />
                {analytics.kpis.overdueCount} cobros pendientes (
                {formatCurrency(analytics.kpis.pendingOverdueAmount)})
              </Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {analytics.venueProfitability.map((row) => {
              const revPct = Math.round((row.revenue / maxAbsValue) * 100);
              const expPct = Math.round((row.expenses / maxAbsValue) * 100);
              return (
                <div key={row.venueId} className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold text-foreground">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: row.colorHex }}
                      />
                      {row.venueName}
                    </span>
                    <span className="font-mono font-semibold text-foreground">
                      Ingresos {formatCurrency(row.revenue)} · Gastos {formatCurrency(row.expenses)} ·
                      Margen {formatCurrency(row.netMargin)} ({row.marginPercent}%)
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.max(revPct, 2)}%`, backgroundColor: row.colorHex }}
                      />
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/60">
                      <div
                        className="h-full rounded-full bg-slate-400 transition-all"
                        style={{ width: `${Math.max(expPct, 1)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* 5 Venues Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Mapa Multi-Sede ENTRENAR-T ({venues.length} Sedes)
            </h2>
            <p className="text-xs text-muted-foreground">
              Cada sede mantiene identidad cromática, reglas de negocio y catálogo de servicios propio.
            </p>
          </div>
          {isAdmin && (
            <Link to="/sedes-servicios" className="text-xs font-semibold text-orange-600 hover:underline">
              Ver catálogo completo
            </Link>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {venues.map((venue) => {
            const venueServices = services.filter((s) => s.venueId === venue.id);
            return (
              <Card key={venue.id} className="min-w-0 overflow-hidden transition-shadow hover:shadow-md">
                <div className="h-1.5 w-full" style={{ backgroundColor: venue.colorHex }} />
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white shadow"
                        style={{ backgroundColor: venue.colorHex }}
                        aria-hidden="true"
                      />
                      <CardTitle className="text-base leading-snug">{venue.name}</CardTitle>
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {venue._count?.services ?? venueServices.length} servicios
                    </Badge>
                  </div>
                  <CardDescription className="flex items-center gap-2 pt-1 text-xs">
                    <span>{VENUE_TYPE_LABELS[venue.type]}</span>
                    {venue.city && <span>· {venue.city}</span>}
                  </CardDescription>
                </CardHeader>
                <CardContent className="min-w-0 space-y-3">
                  <p className="line-clamp-2 text-xs text-muted-foreground">{venue.description}</p>
                  <div className="flex min-w-0 flex-wrap gap-1.5">
                    {venueServices.slice(0, 3).map((svc) => (
                      <Badge
                        key={svc.id}
                        variant="outline"
                        className="max-w-full min-w-0 text-[11px]"
                        title={svc.name}
                      >
                        <span className="inline-block max-w-full truncate">{svc.name}</span>
                      </Badge>
                    ))}
                    {venueServices.length > 3 && (
                      <Badge variant="outline" className="text-[11px]">
                        +{venueServices.length - 3} más
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Piloto Automático (Admins) */}
      {isAdmin && (
        <Card className="border-orange-200/80 bg-gradient-to-r from-orange-50/70 via-card to-emerald-50/40">
          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500 text-white">
                  <Zap className="h-4 w-4" />
                </span>
                <h2 className="text-base font-semibold text-foreground">
                  Piloto Automático (Email &amp; WhatsApp Demo)
                </h2>
                <Badge variant="warning" className="text-[11px]">
                  Modo Demo / Sandbox
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {notifSummary
                  ? `${notifSummary.activeRules}/${notifSummary.totalRules} reglas activas · ${notifSummary.byChannel.EMAIL} Emails y ${notifSummary.byChannel.WHATSAPP} WhatsApps simulados en Buzón Demo.`
                  : 'Automatizaciones de recordatorios 24h, impagos, retención, cumpleaños y alertas RRHH.'}
              </p>
            </div>
            <Link
              to="/automatizaciones"
              className={cn(buttonVariants({ variant: 'default', size: 'sm' }), 'shrink-0 gap-1.5')}
            >
              <Zap className="h-3.5 w-3.5" />
              Abrir Piloto Automático
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Roadmap Fases 1-5 */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Layers className="h-4 w-4 text-orange-500" />
            Estado del Roadmap ERP (Fases 1–5 Operativas)
          </CardTitle>
          <CardDescription>
            ERP Deportivo Integral desplegado al 100% sobre arquitectura modular PostgreSQL.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-5">
            {ROADMAP_PHASES.map((item) => (
              <div
                key={item.phase}
                className="rounded-xl border border-orange-200 bg-orange-50/70 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-foreground">{item.phase}</span>
                  <Badge variant="default" className="text-[10px]">
                    {item.status}
                  </Badge>
                </div>
                <p className="mt-2 text-xs font-semibold text-foreground">{item.title}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
