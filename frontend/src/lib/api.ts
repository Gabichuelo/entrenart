import {
  buildDemoSessionsAndBookings,
  buildDemoTimeEntriesAndRectifications,
  DEMO_ACCOUNTS,
  DEMO_ACTIVITY_GROUPS,
  DEMO_AGREEMENT,
  DEMO_AUTOMATION_RULES,
  DEMO_CLIENTS,
  DEMO_DEMANDS,
  DEMO_EMPLOYEES,
  DEMO_EXPENSES,
  DEMO_FISCAL_LOGS,
  DEMO_FORM_TEMPLATES,
  DEMO_HOLIDAYS_2026,
  DEMO_HR_ALERTS,
  DEMO_HR_DOCUMENTS,
  DEMO_INSPECTION_SUMMARY,
  DEMO_INSTRUCTORS,
  DEMO_INVOICE_SERIES,
  DEMO_INVOICES,
  DEMO_LEAVE_REQUESTS,
  DEMO_MEMBERSHIP_PLANS,
  DEMO_NOTIFICATION_LOGS,
  DEMO_NOTIFICATION_TEMPLATES,
  DEMO_PAYMENTS,
  DEMO_SEPA_REMITTANCES,
  DEMO_SERVICES,
  DEMO_SUPPLIERS,
  DEMO_VARIATIONS,
  DEMO_VENUES,
  deterministicHexHash,
  LEAVE_TYPE_LABELS,
} from '@/data/demoSeed';
import type {
  AccessCheckIn,
  ActivityGroup,
  AuthResponse,
  AutomationRule,
  AutomationRunResult,
  Booking,
  CancelBookingResult,
  ClassSession,
  ClientDocument,
  ClientMembership,
  ClientProfile,
  ClientType,
  CollectiveAgreement,
  CreateBookingPayload,
  CreateGroupPayload,
  CreateServicePayload,
  CreateSessionPayload,
  CreateVenuePayload,
  DemandStatus,
  DemandSubmission,
  DemoTestNotificationPayload,
  DocumentCategory,
  DocumentSource,
  DocumentStatus,
  EmployeeSummary,
  EmploymentVariation,
  ExecutiveAnalytics,
  Expense,
  ExpenseCategory,
  FiscalEventLog,
  FormSchemaJson,
  FormTemplate,
  HolidayScope,
  HRAlert,
  HRAlertSeverity,
  HRAlertType,
  HRDocument,
  InspectionSummary,
  InstructorSummary,
  Invoice,
  InvoiceSeries,
  InvoiceType,
  ItssAuditLogItem,
  ItssInspectionRecords,
  LeaveBalanceItem,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  MembershipPlan,
  MembershipStatus,
  NotificationChannel,
  NotificationIntegrationStatus,
  NotificationLog,
  NotificationSummary,
  NotificationTrigger,
  Payment,
  PaymentMethod,
  PaymentStatus,
  PublicFormResponse,
  PublicHoliday,
  PublicSubmitPayload,
  QuarterlyTaxRow,
  RectificationStatus,
  SepaRemittance,
  Service,
  ServiceNotificationTemplate,
  Supplier,
  TimeEntry,
  TimeEntryMethod,
  TimeEntryRectification,
  TimeEntryType,
  TodayClockStatus,
  UpdateAttendancePayload,
  UpdateServicePayload,
  UpdateVenuePayload,
  User,
  Venue,
  VenueProfitabilityRow,
  WorkDayState,
} from '@/types/erp';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1'
).replace(/\/+$/, '');

const STORAGE_KEYS = {
  accessToken: 'entrenart_access_token',
  refreshToken: 'entrenart_refresh_token',
  user: 'entrenart_user',
  demoMode: 'entrenart_demo_mode',
  demoVenues: 'entrenart_demo_venues',
  demoServices: 'entrenart_demo_services',
  demoTemplates: 'entrenart_demo_form_templates',
  demoDemands: 'entrenart_demo_demands',
  demoNotifTemplates: 'entrenart_demo_notif_templates',
  demoNotifLogs: 'entrenart_demo_notif_logs',
  demoAutomationRules: 'entrenart_demo_automation_rules',
  demoClients: 'entrenart_demo_clients',
  demoPlans: 'entrenart_demo_plans',
  demoGroups: 'entrenart_demo_groups',
  demoSessions: 'entrenart_demo_sessions',
  demoBookings: 'entrenart_demo_bookings',
  demoAgreement: 'entrenart_demo_hr_agreement',
  demoHolidays: 'entrenart_demo_hr_holidays',
  demoEmployees: 'entrenart_demo_hr_employees',
  demoVariations: 'entrenart_demo_hr_variations',
  demoTimeEntries: 'entrenart_demo_hr_entries',
  demoRectifications: 'entrenart_demo_hr_rectifications',
  demoLeaves: 'entrenart_demo_hr_leaves',
  demoHrDocs: 'entrenart_demo_hr_docs',
  demoHrAlerts: 'entrenart_demo_hr_alerts',
  demoInvoiceSeries: 'entrenart_demo_bill_series',
  demoInvoices: 'entrenart_demo_bill_invoices',
  demoFiscalLogs: 'entrenart_demo_bill_fiscal_logs',
  demoPayments: 'entrenart_demo_bill_payments',
  demoSepaRemittances: 'entrenart_demo_bill_sepa',
  demoSuppliers: 'entrenart_demo_bill_suppliers',
  demoExpenses: 'entrenart_demo_bill_expenses',
};

type DemoModeListener = (isDemo: boolean) => void;
const demoListeners = new Set<DemoModeListener>();

export function subscribeDemoMode(listener: DemoModeListener): () => void {
  demoListeners.add(listener);
  return () => {
    demoListeners.delete(listener);
  };
}

export function isDemoModeActive(): boolean {
  return localStorage.getItem(STORAGE_KEYS.demoMode) === 'true';
}

export function setDemoModeActive(active: boolean): void {
  localStorage.setItem(STORAGE_KEYS.demoMode, active ? 'true' : 'false');
  demoListeners.forEach((cb) => cb(active));
}

export function getStoredTokens(): { accessToken: string | null; refreshToken: string | null } {
  return {
    accessToken: localStorage.getItem(STORAGE_KEYS.accessToken),
    refreshToken: localStorage.getItem(STORAGE_KEYS.refreshToken),
  };
}

export function getStoredUser(): User | null {
  const raw = localStorage.getItem(STORAGE_KEYS.user);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function saveSession(auth: AuthResponse, demoMode: boolean): void {
  localStorage.setItem(STORAGE_KEYS.accessToken, auth.accessToken);
  localStorage.setItem(STORAGE_KEYS.refreshToken, auth.refreshToken);
  localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(auth.user));
  setDemoModeActive(demoMode);
}

export function clearSession(): void {
  localStorage.removeItem(STORAGE_KEYS.accessToken);
  localStorage.removeItem(STORAGE_KEYS.refreshToken);
  localStorage.removeItem(STORAGE_KEYS.user);
  setDemoModeActive(false);
}

function readDemoStore<T>(key: string, fallback: T[]): T[] {
  const raw = localStorage.getItem(key);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as T[];
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fallback to seed
    }
  }
  localStorage.setItem(key, JSON.stringify(fallback));
  return [...fallback];
}

function writeDemoStore<T>(key: string, items: T[]): void {
  localStorage.setItem(key, JSON.stringify(items));
}

function resolveDemoClientForUser(user: User | null): ClientProfile | undefined {
  if (!user) return undefined;
  const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
  return clients.find(
    (c) =>
      c.userId === user.id ||
      (Boolean(c.email) && c.email!.toLowerCase() === user.email.toLowerCase()),
  );
}

function getDemoVenuesState(): Venue[] {
  const list = readDemoStore<Venue>(STORAGE_KEYS.demoVenues, DEMO_VENUES);
  return list.length > 0 ? list : [...DEMO_VENUES];
}

function getDemoServicesState(): Service[] {
  const list = readDemoStore<Service>(STORAGE_KEYS.demoServices, DEMO_SERVICES);
  return list.length > 0 ? list : [...DEMO_SERVICES];
}

function enrichVenuesAndServices(
  venues: Venue[],
  services: Service[],
): { venues: Venue[]; services: Service[] } {
  const venueMap = new Map(venues.map((v) => [v.id, v]));
  const enrichedServices = services.map((s) => {
    const v = venueMap.get(s.venueId);
    return {
      ...s,
      basePrice: Number(s.basePrice),
      taxRate: Number(s.taxRate),
      venue:
        s.venue ||
        (v
          ? {
              id: v.id,
              code: v.code,
              name: v.name,
              slug: v.slug,
              colorHex: v.colorHex,
              type: v.type,
            }
          : undefined),
    };
  });

  const enrichedVenues = venues.map((v) => {
    const count = enrichedServices.filter((s) => s.venueId === v.id).length;
    return {
      ...v,
      _count: v._count ?? { services: count },
    };
  });

  return { venues: enrichedVenues, services: enrichedServices };
}

function renderTemplateText(
  template: string,
  vars: Record<string, string | number | null | undefined>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const val = vars[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

export function buildWhatsAppLink(phone: string | null | undefined, message: string): string {
  const cleanPhone = (phone || '').replace(/[^\d]/g, '');
  const encoded = encodeURIComponent(message);
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

const DEMO_INTEGRATIONS: NotificationIntegrationStatus[] = [
  {
    id: 'smtp-resend',
    name: 'SMTP / Resend Email',
    channel: 'EMAIL',
    status: 'DEMO_SANDBOX',
    provider: 'SMTP_SANDBOX',
    description:
      'Entrega simulada en Buzón Demo con cabecera corporativa ENTRENAR-T sin enviar correos externos.',
    envVars: ['NOTIFICATION_MODE=live', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'RESEND_API_KEY'],
  },
  {
    id: 'meta-whatsapp',
    name: 'Meta WhatsApp Cloud API',
    channel: 'WHATSAPP',
    status: 'DEMO_SANDBOX',
    provider: 'WHATSAPP_SANDBOX',
    description:
      'Burbuja WhatsApp simulada + enlace directo wa.me para validar mensajes con teléfono real sin coste por plantilla.',
    envVars: ['NOTIFICATION_MODE=live', 'WHATSAPP_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
  },
  {
    id: 'n8n-make-webhook',
    name: 'Webhook n8n / Make',
    channel: 'WEBHOOK',
    status: 'READY',
    provider: 'WEBHOOK_JSON',
    description:
      'Disparo desacoplado de eventos CRM, reservas, cobros VERI*FACTU y RRHH listo para conectar flujos externos.',
    envVars: ['AUTOMATION_WEBHOOK_URL', 'AUTOMATION_WEBHOOK_SECRET'],
  },
  {
    id: 'cron-scheduler',
    name: 'Cron Automático',
    channel: 'SCHEDULER',
    status: 'DEMO_SANDBOX',
    provider: 'NODE_CRON_INTERNAL',
    description:
      'Motor de 8 reglas horarias y diarias listo para ejecución manual bajo demanda o scheduler en servidor.',
    envVars: ['ENABLE_AUTOMATION_CRON=true', 'AUTOMATION_TZ=Europe/Madrid'],
  },
];

function appendDemoSandboxLog(params: {
  channel: NotificationChannel;
  trigger: NotificationTrigger;
  recipientName?: string | null;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  subject?: string | null;
  bodyRendered: string;
  clientId?: string | null;
  serviceId?: string | null;
  demandId?: string | null;
  automationRuleId?: string | null;
  ruleCode?: string;
}): NotificationLog {
  const nowIso = new Date().toISOString();
  const status =
    params.channel === 'EMAIL'
      ? 'DEMO_EMAIL_DELIVERED'
      : params.channel === 'WHATSAPP'
        ? 'DEMO_WHATSAPP_DELIVERED'
        : 'DEMO_SENT';
  const provider =
    params.channel === 'EMAIL'
      ? 'SMTP_SANDBOX'
      : params.channel === 'WHATSAPP'
        ? 'WHATSAPP_SANDBOX'
        : 'IN_APP_SANDBOX';
  const whatsappUrl =
    params.channel === 'WHATSAPP'
      ? buildWhatsAppLink(params.recipientPhone, params.bodyRendered)
      : undefined;

  const log: NotificationLog = {
    id: `nlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    serviceId: params.serviceId ?? null,
    demandId: params.demandId ?? null,
    clientId: params.clientId ?? null,
    automationRuleId: params.automationRuleId ?? null,
    recipientEmail: params.recipientEmail ?? null,
    recipientPhone: params.recipientPhone ?? null,
    channel: params.channel,
    trigger: params.trigger,
    subject: params.subject ?? null,
    bodyRendered: params.bodyRendered,
    status,
    metadataJson: {
      deliveryMode: 'DEMO_SANDBOX',
      provider,
      recipientName: params.recipientName || null,
      ruleCode: params.ruleCode || null,
    },
    sentAt: nowIso,
    createdAt: nowIso,
    whatsappUrl,
  };

  const existing = readDemoStore<NotificationLog>(STORAGE_KEYS.demoNotifLogs, DEMO_NOTIFICATION_LOGS);
  writeDemoStore(STORAGE_KEYS.demoNotifLogs, [log, ...existing]);
  return log;
}

function dispatchDemoClientEvent(params: {
  client?: ClientProfile | null;
  recipientName?: string;
  trigger: NotificationTrigger;
  subject: string;
  body: string;
  ruleCode: string;
}): void {
  const cli = params.client;
  if (!cli) return;
  const recipientName = params.recipientName || `${cli.firstName} ${cli.lastName}`;
  if (cli.email) {
    appendDemoSandboxLog({
      channel: 'EMAIL',
      trigger: params.trigger,
      recipientName,
      recipientEmail: cli.email,
      subject: params.subject,
      bodyRendered: params.body,
      clientId: cli.id,
      ruleCode: params.ruleCode,
    });
  }
  if (cli.phone) {
    appendDemoSandboxLog({
      channel: 'WHATSAPP',
      trigger: params.trigger,
      recipientName,
      recipientPhone: cli.phone,
      bodyRendered: params.body,
      clientId: cli.id,
      ruleCode: params.ruleCode,
    });
  }
}

export class ApiError extends Error {
  status: number;
  isNetworkOrDbDown: boolean;

  constructor(message: string, status = 0, isNetworkOrDbDown = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.isNetworkOrDbDown = isNetworkOrDbDown;
  }
}

function unwrapPayload<T>(raw: unknown): T {
  if (raw && typeof raw === 'object' && 'data' in raw) {
    return (raw as { data: T }).data;
  }
  return raw as T;
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  const { refreshToken } = getStoredTokens();
  if (!refreshToken || isDemoModeActive()) return null;

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) return null;
      const json = await response.json();
      const data = unwrapPayload<{ accessToken: string; refreshToken?: string; user?: User }>(json);
      if (!data?.accessToken) return null;
      localStorage.setItem(STORAGE_KEYS.accessToken, data.accessToken);
      if (data.refreshToken) {
        localStorage.setItem(STORAGE_KEYS.refreshToken, data.refreshToken);
      }
      if (data.user) {
        localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(data.user));
      }
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function extractErrorMessage(errBody: unknown, fallback: string): string {
  if (!errBody || typeof errBody !== 'object') return fallback;
  const body = errBody as { message?: unknown; error?: unknown };
  if (typeof body.message === 'string' && body.message.trim()) return body.message;
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object') {
    const nested = (body.error as { message?: unknown }).message;
    if (typeof nested === 'string' && nested.trim()) return nested;
  }
  return fallback;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true,
): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);

  const { accessToken } = getStoredTokens();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    if (response.status === 401 && retryOn401) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        headers.set('Authorization', `Bearer ${newToken}`);
        const retryResponse = await fetch(`${API_BASE_URL}${path}`, {
          ...options,
          headers,
        });
        if (!retryResponse.ok) {
          const errBody = await retryResponse.json().catch(() => ({}));
          const msg = extractErrorMessage(errBody, `Error ${retryResponse.status}`);
          throw new ApiError(msg, retryResponse.status, retryResponse.status >= 500);
        }
        const retryJson = await retryResponse.json().catch(() => ({}));
        return unwrapPayload<T>(retryJson);
      }
    }

    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      const msg = extractErrorMessage(errBody, `Error HTTP ${response.status}`);
      const isDbOrServerDown = response.status >= 500;
      throw new ApiError(msg, response.status, isDbOrServerDown);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const json = await response.json();
    return unwrapPayload<T>(json);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError('No se pudo conectar con la API del servidor.', 0, true);
  } finally {
    window.clearTimeout(timeout);
  }
}

function enrichDemandsDemo(demands: DemandSubmission[]): DemandSubmission[] {
  const { venues, services } = enrichVenuesAndServices(getDemoVenuesState(), getDemoServicesState());
  const templates = readDemoStore<FormTemplate>(STORAGE_KEYS.demoTemplates, DEMO_FORM_TEMPLATES);
  const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
  const logs = readDemoStore<NotificationLog>(STORAGE_KEYS.demoNotifLogs, DEMO_NOTIFICATION_LOGS);

  const venueMap = new Map(venues.map((v) => [v.id, v]));
  const svcMap = new Map(services.map((s) => [s.id, s]));
  const tplMap = new Map(templates.map((t) => [t.id, t]));
  const clientMap = new Map(clients.map((c) => [c.id, c]));

  return demands.map((d) => {
    const v = venueMap.get(d.venueId);
    const s = svcMap.get(d.serviceId);
    const t = d.formTemplateId ? tplMap.get(d.formTemplateId) : undefined;
    const c = d.clientProfileId ? clientMap.get(d.clientProfileId) : undefined;
    return {
      ...d,
      venue:
        d.venue ||
        (v ? { id: v.id, code: v.code, name: v.name, colorHex: v.colorHex } : undefined),
      service:
        d.service ||
        (s
          ? {
              id: s.id,
              code: s.code,
              name: s.name,
              publicFormSlug: s.publicFormSlug,
              requiresLegalGuardian: s.requiresLegalGuardian,
              requiresMedicalInfo: s.requiresMedicalInfo,
            }
          : undefined),
      formTemplate:
        d.formTemplate ||
        (t ? { id: t.id, code: t.code, name: t.name, schemaJson: t.schemaJson } : null),
      clientProfile: c
        ? {
            id: c.id,
            firstName: c.firstName,
            lastName: c.lastName,
            qrAccessToken: c.qrAccessToken,
          }
        : d.clientProfile ?? null,
      notificationLogs: logs.filter((l) => l.demandId === d.id),
    };
  });
}

function enrichClientsDemo(clients: ClientProfile[]): ClientProfile[] {
  const map = new Map(clients.map((c) => [c.id, c]));
  const plans = readDemoStore<MembershipPlan>(STORAGE_KEYS.demoPlans, DEMO_MEMBERSHIP_PLANS);
  const planMap = new Map(plans.map((p) => [p.id, p]));
  const venues = getDemoVenuesState();
  const venueMap = new Map(venues.map((v) => [v.id, v]));

  return clients.map((c) => {
    const guardian = c.guardianId ? map.get(c.guardianId) : null;
    const dependents = clients
      .filter((child) => child.guardianId === c.id)
      .map((child) => ({
        id: child.id,
        firstName: child.firstName,
        lastName: child.lastName,
        birthDate: child.birthDate,
        clientType: child.clientType,
      }));
    return {
      ...c,
      guardian: guardian
        ? {
            id: guardian.id,
            firstName: guardian.firstName,
            lastName: guardian.lastName,
            dniNie: guardian.dniNie,
            phone: guardian.phone,
            email: guardian.email,
          }
        : c.guardian ?? null,
      dependents: dependents.length > 0 ? dependents : c.dependents ?? [],
      documents: c.documents ?? [],
      memberships: (c.memberships ?? []).map((m) => ({
        ...m,
        plan: m.plan || planMap.get(m.planId),
        venue:
          m.venue ||
          (m.venueId && venueMap.get(m.venueId)
            ? {
                id: venueMap.get(m.venueId)!.id,
                name: venueMap.get(m.venueId)!.name,
                colorHex: venueMap.get(m.venueId)!.colorHex,
              }
            : null),
      })),
      accessCheckIns: (c.accessCheckIns ?? []).map((chk) => ({
        ...chk,
        venue:
          chk.venue ||
          (venueMap.get(chk.venueId)
            ? {
                id: venueMap.get(chk.venueId)!.id,
                name: venueMap.get(chk.venueId)!.name,
                colorHex: venueMap.get(chk.venueId)!.colorHex,
              }
            : undefined),
      })),
    };
  });
}

function triggerDemoDemandNotification(
  demand: DemandSubmission,
  trigger: NotificationTrigger,
  extraVars: Record<string, string | number | null | undefined> = {},
): NotificationLog[] {
  const { venues, services } = enrichVenuesAndServices(getDemoVenuesState(), getDemoServicesState());
  const service = services.find((s) => s.id === demand.serviceId);
  const venue = venues.find((v) => v.id === demand.venueId);
  const templates = readDemoStore<ServiceNotificationTemplate>(
    STORAGE_KEYS.demoNotifTemplates,
    DEMO_NOTIFICATION_TEMPLATES,
  ).filter((t) => t.serviceId === demand.serviceId && t.trigger === trigger && t.isActive);

  if (templates.length === 0) return [];

  const logs = readDemoStore<NotificationLog>(STORAGE_KEYS.demoNotifLogs, DEMO_NOTIFICATION_LOGS);
  const vars: Record<string, string | number | null | undefined> = {
    applicantFirstName: demand.applicantFirstName,
    applicantLastName: demand.applicantLastName,
    serviceName: service?.name || '',
    venueName: venue?.name || '',
    actionUrl: service ? `${window.location.origin}/f/${service.publicFormSlug}` : window.location.origin,
    missingFields: '',
    ...extraVars,
  };

  const created: NotificationLog[] = templates.map((tpl, idx) => {
    const bodyRendered = renderTemplateText(tpl.bodyTemplate, vars);
    const subject = tpl.subject ? renderTemplateText(tpl.subject, vars) : null;
    const phone = demand.guardianPhone || demand.applicantPhone;
    const log: NotificationLog = {
      id: `nlog-${Date.now()}-${idx}`,
      serviceId: demand.serviceId,
      demandId: demand.id,
      recipientEmail: demand.guardianEmail || demand.applicantEmail,
      recipientPhone: phone || null,
      channel: tpl.channel,
      trigger,
      subject,
      bodyRendered,
      status: tpl.channel === 'EMAIL' ? 'SENT' : 'QUEUED',
      sentAt: tpl.channel === 'EMAIL' ? new Date().toISOString() : null,
      createdAt: new Date().toISOString(),
      whatsappUrl: tpl.channel === 'WHATSAPP' ? buildWhatsAppLink(phone, bodyRendered) : undefined,
      service: service ? { id: service.id, name: service.name, code: service.code } : null,
    };
    return log;
  });

  writeDemoStore(STORAGE_KEYS.demoNotifLogs, [...created, ...logs]);
  return created;
}

export const apiClient = {
  async login(email: string, password: string): Promise<{ auth: AuthResponse; demoMode: boolean }> {
    try {
      const data = await apiFetch<AuthResponse>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        },
        false,
      );
      saveSession(data, false);
      return { auth: data, demoMode: false };
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkOrDbDown) {
        throw err;
      }
      const match = DEMO_ACCOUNTS.find(
        (acc) =>
          acc.user.email.toLowerCase() === email.trim().toLowerCase() &&
          acc.password === password,
      );
      if (!match) {
        throw new ApiError(
          'Backend no disponible y las credenciales no coinciden con las cuentas demo.',
          401,
          true,
        );
      }
      const demoAuth: AuthResponse = {
        user: match.user,
        accessToken: `demo-access-${match.user.role}`,
        refreshToken: `demo-refresh-${match.user.role}`,
      };
      saveSession(demoAuth, true);
      return { auth: demoAuth, demoMode: true };
    }
  },

  async logout(): Promise<void> {
    const { refreshToken } = getStoredTokens();
    if (!isDemoModeActive() && refreshToken) {
      try {
        await apiFetch<void>(
          '/auth/logout',
          {
            method: 'POST',
            body: JSON.stringify({ refreshToken }),
          },
          false,
        );
      } catch {
        // Ignore logout network failures
      }
    }
    clearSession();
  },

  async getMe(): Promise<User | null> {
    if (isDemoModeActive()) {
      return getStoredUser();
    }
    try {
      const res = await apiFetch<User | { user: User }>('/auth/me');
      const user = 'user' in res ? res.user : res;
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
      return user;
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        const fallback = getStoredUser();
        if (fallback) {
          setDemoModeActive(true);
          return fallback;
        }
      }
      return null;
    }
  },

  async getCatalog(): Promise<{ venues: Venue[]; services: Service[]; demoMode: boolean }> {
    if (isDemoModeActive()) {
      return {
        ...enrichVenuesAndServices(getDemoVenuesState(), getDemoServicesState()),
        demoMode: true,
      };
    }

    try {
      const [venuesRaw, servicesRaw] = await Promise.all([
        apiFetch<Venue[] | { items?: Venue[]; venues?: Venue[] }>('/venues'),
        apiFetch<Service[] | { items?: Service[]; services?: Service[] }>('/services'),
      ]);

      const venuesList = Array.isArray(venuesRaw)
        ? venuesRaw
        : venuesRaw.venues || venuesRaw.items || [];
      const servicesList = Array.isArray(servicesRaw)
        ? servicesRaw
        : servicesRaw.services || servicesRaw.items || [];

      setDemoModeActive(false);
      return {
        ...enrichVenuesAndServices(venuesList, servicesList),
        demoMode: false,
      };
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return {
          ...enrichVenuesAndServices(getDemoVenuesState(), getDemoServicesState()),
          demoMode: true,
        };
      }
      throw err;
    }
  },

  async createVenue(payload: CreateVenuePayload): Promise<Venue> {
    if (isDemoModeActive()) {
      const venues = getDemoVenuesState();
      const newVenue: Venue = {
        id: `venue-${Date.now()}`,
        code: payload.code.toUpperCase(),
        name: payload.name,
        slug: payload.slug,
        type: payload.type,
        colorHex: payload.colorHex,
        address: payload.address ?? null,
        city: payload.city ?? null,
        description: payload.description ?? null,
        businessRules: payload.businessRules ?? { requiresPriorBooking: true },
        publicFormSlug: payload.publicFormSlug,
        isActive: payload.isActive ?? true,
        sortOrder: payload.sortOrder ?? venues.length + 1,
      };
      writeDemoStore(STORAGE_KEYS.demoVenues, [...venues, newVenue]);
      return newVenue;
    }
    const res = await apiFetch<Venue | { venue: Venue }>('/venues', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'venue' in res ? res.venue : res;
  },

  async updateVenue(id: string, payload: UpdateVenuePayload): Promise<Venue> {
    if (isDemoModeActive()) {
      const venues = getDemoVenuesState();
      let updatedItem: Venue | null = null;
      const next = venues.map((v) => {
        if (v.id !== id) return v;
        updatedItem = { ...v, ...payload };
        return updatedItem;
      });
      writeDemoStore(STORAGE_KEYS.demoVenues, next);
      if (!updatedItem) throw new ApiError('Sede no encontrada', 404);
      return updatedItem;
    }
    const res = await apiFetch<Venue | { venue: Venue }>(`/venues/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return 'venue' in res ? res.venue : res;
  },

  async createService(payload: CreateServicePayload): Promise<Service> {
    if (isDemoModeActive()) {
      const services = getDemoServicesState();
      const newService: Service = {
        id: `svc-${Date.now()}`,
        venueId: payload.venueId,
        code: payload.code.toUpperCase(),
        name: payload.name,
        slug: payload.slug,
        description: payload.description ?? null,
        targetAudience: payload.targetAudience ?? null,
        defaultCapacity: Number(payload.defaultCapacity),
        durationMinutes: Number(payload.durationMinutes),
        basePrice: Number(payload.basePrice),
        taxRate: Number(payload.taxRate),
        cancellationHours: Number(payload.cancellationHours),
        requiresMedicalInfo: payload.requiresMedicalInfo,
        requiresLegalGuardian: payload.requiresLegalGuardian,
        publicFormSlug: payload.publicFormSlug,
        isActive: payload.isActive ?? true,
        sortOrder: payload.sortOrder ?? services.length + 1,
      };
      writeDemoStore(STORAGE_KEYS.demoServices, [...services, newService]);
      return newService;
    }
    const res = await apiFetch<Service | { service: Service }>('/services', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'service' in res ? res.service : res;
  },

  async updateService(id: string, payload: UpdateServicePayload): Promise<Service> {
    if (isDemoModeActive()) {
      const services = getDemoServicesState();
      let updatedItem: Service | null = null;
      const next = services.map((s) => {
        if (s.id !== id) return s;
        updatedItem = { ...s, ...payload };
        return updatedItem;
      });
      writeDemoStore(STORAGE_KEYS.demoServices, next);
      if (!updatedItem) throw new ApiError('Servicio no encontrado', 404);
      return updatedItem;
    }
    const res = await apiFetch<Service | { service: Service }>(`/services/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return 'service' in res ? res.service : res;
  },

  async getPublicServiceBySlug(slug: string): Promise<Service | null> {
    const publicForm = await this.getPublicFormBySlug(slug);
    return publicForm?.service ?? null;
  },

  async getInspectionSummary(): Promise<{ summary: InspectionSummary; demoMode: boolean }> {
    if (isDemoModeActive()) {
      return { summary: DEMO_INSPECTION_SUMMARY, demoMode: true };
    }
    try {
      const raw = await apiFetch<
        | InspectionSummary
        | {
            generatedAt?: string;
            summary?: {
              activeEmployees?: number;
              immutableTimeEntries?: number;
              rectificationRequests?: number;
              collectiveAgreements?: Array<{ name?: string }>;
            };
          }
      >('/hr/inspection/summary');

      if ('companyName' in raw) {
        return { summary: raw, demoMode: false };
      }

      const mapped: InspectionSummary = {
        ...DEMO_INSPECTION_SUMMARY,
        generatedAt: raw.generatedAt || new Date().toISOString(),
        collectiveAgreement:
          raw.summary?.collectiveAgreements?.[0]?.name ||
          DEMO_INSPECTION_SUMMARY.collectiveAgreement,
        totalEmployees: raw.summary?.activeEmployees ?? DEMO_INSPECTION_SUMMARY.totalEmployees,
        activeTimeEntriesToday:
          raw.summary?.immutableTimeEntries ?? DEMO_INSPECTION_SUMMARY.activeTimeEntriesToday,
        pendingRectifications:
          raw.summary?.rectificationRequests ?? DEMO_INSPECTION_SUMMARY.pendingRectifications,
      };
      return { summary: mapped, demoMode: false };
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return { summary: DEMO_INSPECTION_SUMMARY, demoMode: true };
      }
      return { summary: DEMO_INSPECTION_SUMMARY, demoMode: isDemoModeActive() };
    }
  },

  // ============================================================================
  // FASE 2: FORMULARIOS PÚBLICOS Y CONSTRUCTOR
  // ============================================================================

  async getPublicFormBySlug(slug: string): Promise<PublicFormResponse | null> {
    const resolveDemo = (): PublicFormResponse | null => {
      const { venues, services } = enrichVenuesAndServices(
        getDemoVenuesState(),
        getDemoServicesState(),
      );
      const service = services.find((s) => s.publicFormSlug === slug || s.slug === slug);
      if (!service) return null;
      const venue = venues.find((v) => v.id === service.venueId)!;
      const templates = readDemoStore<FormTemplate>(
        STORAGE_KEYS.demoTemplates,
        DEMO_FORM_TEMPLATES,
      );
      const formTemplate =
        templates.find((t) => t.serviceId === service.id && t.isActive) ?? null;
      return {
        service,
        venue,
        formTemplate,
        publicUrl: `${window.location.origin}/f/${service.publicFormSlug}`,
      };
    };

    if (isDemoModeActive()) {
      return resolveDemo();
    }

    try {
      return await apiFetch<PublicFormResponse>(
        `/forms/public/${encodeURIComponent(slug)}`,
        {},
        false,
      );
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return resolveDemo();
      }
      return null;
    }
  },

  async submitPublicForm(
    slug: string,
    payload: PublicSubmitPayload,
  ): Promise<{ submission: DemandSubmission; notifications: NotificationLog[] }> {
    const submitDemo = () => {
      const formInfo = (() => {
        const { services } = enrichVenuesAndServices(
          getDemoVenuesState(),
          getDemoServicesState(),
        );
        const service = services.find((s) => s.publicFormSlug === slug || s.slug === slug);
        if (!service) throw new ApiError('Formulario o servicio no encontrado', 404);
        const templates = readDemoStore<FormTemplate>(
          STORAGE_KEYS.demoTemplates,
          DEMO_FORM_TEMPLATES,
        );
        const template = templates.find((t) => t.serviceId === service.id && t.isActive);
        return { service, template };
      })();

      const demands = readDemoStore<DemandSubmission>(STORAGE_KEYS.demoDemands, DEMO_DEMANDS);
      const now = new Date().toISOString();
      const newDemand: DemandSubmission = {
        id: `dem-${Date.now()}`,
        venueId: formInfo.service.venueId,
        serviceId: formInfo.service.id,
        formTemplateId: formInfo.template?.id ?? null,
        status: 'CONSULTA',
        applicantFirstName: payload.applicantFirstName,
        applicantLastName: payload.applicantLastName,
        applicantEmail: payload.applicantEmail,
        applicantPhone: payload.applicantPhone ?? null,
        applicantDni: payload.applicantDni ?? null,
        isMinor: Boolean(payload.isMinor || formInfo.service.requiresLegalGuardian),
        guardianName: payload.guardianName ?? null,
        guardianDni: payload.guardianDni ?? null,
        guardianPhone: payload.guardianPhone ?? null,
        guardianEmail: payload.guardianEmail || null,
        institutionName: payload.institutionName ?? null,
        institutionCif: payload.institutionCif ?? null,
        hasMedicalNotes: Boolean(payload.hasMedicalNotes || formInfo.service.requiresMedicalInfo),
        answersJson: payload.answersJson,
        submittedAt: now,
        createdAt: now,
        statusHistory: [
          {
            id: `hist-${Date.now()}`,
            demandId: `dem-${Date.now()}`,
            fromStatus: null,
            toStatus: 'CONSULTA',
            notes: `Solicitud pública recibida (/f/${slug})`,
            createdAt: now,
          },
        ],
      };
      writeDemoStore(STORAGE_KEYS.demoDemands, [newDemand, ...demands]);
      const notifications = triggerDemoDemandNotification(newDemand, 'DEMAND_RECEIVED');
      return {
        submission: enrichDemandsDemo([newDemand])[0],
        notifications,
      };
    };

    if (isDemoModeActive()) {
      return submitDemo();
    }

    try {
      return await apiFetch<{ submission: DemandSubmission; notifications: NotificationLog[] }>(
        `/forms/public/${encodeURIComponent(slug)}/submit`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        false,
      );
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return submitDemo();
      }
      throw err;
    }
  },

  async listFormTemplates(serviceId?: string): Promise<FormTemplate[]> {
    const loadDemo = () => {
      const list = readDemoStore<FormTemplate>(STORAGE_KEYS.demoTemplates, DEMO_FORM_TEMPLATES);
      const { venues, services } = enrichVenuesAndServices(
        getDemoVenuesState(),
        getDemoServicesState(),
      );
      const vMap = new Map(venues.map((v) => [v.id, v]));
      const sMap = new Map(services.map((s) => [s.id, s]));
      return list
        .filter((t) => t.isActive && (!serviceId || t.serviceId === serviceId))
        .map((t) => ({
          ...t,
          venue: t.venueId && vMap.get(t.venueId) ? vMap.get(t.venueId)! : t.venue,
          service: t.serviceId && sMap.get(t.serviceId) ? sMap.get(t.serviceId)! : t.service,
        }));
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const qs = serviceId ? `?serviceId=${encodeURIComponent(serviceId)}` : '';
      const res = await apiFetch<{ templates: FormTemplate[] }>(`/forms/templates${qs}`);
      return res.templates || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async saveFormTemplate(
    input: {
      id?: string;
      venueId?: string | null;
      serviceId: string;
      code: string;
      name: string;
      description?: string | null;
      schemaJson: FormSchemaJson;
    },
  ): Promise<FormTemplate> {
    const normalizedFields = input.schemaJson.fields.map((f, index) => ({
      ...f,
      id: f.id || f.name || `field_${index + 1}`,
      order: index,
    }));
    const payload = {
      ...input,
      schemaJson: {
        ...input.schemaJson,
        fields: normalizedFields,
      },
    };

    if (isDemoModeActive()) {
      const list = readDemoStore<FormTemplate>(STORAGE_KEYS.demoTemplates, DEMO_FORM_TEMPLATES);
      const now = new Date().toISOString();
      if (input.id) {
        let updated: FormTemplate | null = null;
        const next = list.map((t) => {
          if (t.id !== input.id) return t;
          updated = {
            ...t,
            name: payload.name,
            description: payload.description ?? null,
            schemaJson: payload.schemaJson,
            version: t.version + 1,
            updatedAt: now,
          };
          return updated;
        });
        writeDemoStore(STORAGE_KEYS.demoTemplates, next);
        if (!updated) throw new ApiError('Plantilla no encontrada', 404);
        return updated;
      }
      const created: FormTemplate = {
        id: `tpl-${Date.now()}`,
        venueId: payload.venueId ?? null,
        serviceId: payload.serviceId,
        code: payload.code.toUpperCase(),
        name: payload.name,
        description: payload.description ?? null,
        version: 1,
        schemaJson: payload.schemaJson,
        isActive: true,
        createdAt: now,
      };
      writeDemoStore(STORAGE_KEYS.demoTemplates, [...list, created]);
      return created;
    }

    if (input.id) {
      const res = await apiFetch<{ template: FormTemplate }>(`/forms/templates/${input.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: payload.name,
          description: payload.description,
          schemaJson: payload.schemaJson,
        }),
      });
      return res.template;
    }

    const res = await apiFetch<{ template: FormTemplate }>('/forms/templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.template;
  },

  // ============================================================================
  // FASE 2: DEMANDAS & PIPELINE DE 7 ESTADOS
  // ============================================================================

  async listDemands(filters?: {
    venueId?: string;
    serviceId?: string;
    status?: DemandStatus;
    search?: string;
    mineOnly?: boolean;
  }): Promise<DemandSubmission[]> {
    const loadDemo = () => {
      const all = enrichDemandsDemo(
        readDemoStore<DemandSubmission>(STORAGE_KEYS.demoDemands, DEMO_DEMANDS),
      );
      const user = getStoredUser();
      return all.filter((d) => {
        if (filters?.mineOnly && user) {
          if (d.applicantEmail.toLowerCase() !== user.email.toLowerCase()) return false;
        }
        if (filters?.venueId && filters.venueId !== 'ALL' && d.venueId !== filters.venueId) {
          return false;
        }
        if (filters?.serviceId && filters.serviceId !== 'ALL' && d.serviceId !== filters.serviceId) {
          return false;
        }
        if (filters?.status && d.status !== filters.status) return false;
        if (filters?.search?.trim()) {
          const q = filters.search.trim().toLowerCase();
          const haystack = `${d.applicantFirstName} ${d.applicantLastName} ${d.applicantEmail} ${d.applicantPhone || ''} ${d.service?.name || ''} ${d.institutionName || ''}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      if (filters?.mineOnly) {
        const res = await apiFetch<{ submissions: DemandSubmission[] }>('/forms/submissions/mine');
        return res.submissions || [];
      }
      const params = new URLSearchParams();
      if (filters?.venueId && filters.venueId !== 'ALL') params.set('venueId', filters.venueId);
      if (filters?.serviceId && filters.serviceId !== 'ALL') params.set('serviceId', filters.serviceId);
      if (filters?.status) params.set('status', filters.status);
      if (filters?.search?.trim()) params.set('search', filters.search.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiFetch<{ submissions: DemandSubmission[] }>(`/forms/submissions${qs}`);
      return res.submissions || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async updateDemandStatus(
    demandId: string,
    payload: {
      status: DemandStatus;
      notes?: string;
      internalNotes?: string;
      missingFields?: string[];
      notify?: boolean;
      trigger?: NotificationTrigger;
    },
  ): Promise<{ submission: DemandSubmission; notifications?: NotificationLog[] }> {
    if (isDemoModeActive()) {
      const list = readDemoStore<DemandSubmission>(STORAGE_KEYS.demoDemands, DEMO_DEMANDS);
      const user = getStoredUser();
      let updated: DemandSubmission | null = null;
      const now = new Date().toISOString();
      const next = list.map((d) => {
        if (d.id !== demandId) return d;
        const historyItem = {
          id: `hist-${Date.now()}`,
          demandId: d.id,
          fromStatus: d.status,
          toStatus: payload.status,
          changedByUserId: user?.id ?? null,
          notes: payload.notes ?? null,
          createdAt: now,
          changedByUser: user
            ? { id: user.id, firstName: user.firstName, lastName: user.lastName, role: user.role }
            : null,
        };
        updated = {
          ...d,
          status: payload.status,
          internalNotes:
            payload.internalNotes !== undefined ? payload.internalNotes : d.internalNotes,
          updatedAt: now,
          statusHistory: [...(d.statusHistory || []), historyItem],
        };
        return updated;
      });
      writeDemoStore(STORAGE_KEYS.demoDemands, next);
      if (!updated) throw new ApiError('Demanda no encontrada', 404);

      let notifications: NotificationLog[] = [];
      if (payload.notify !== false) {
        const autoTrigger: NotificationTrigger | undefined =
          payload.trigger ||
          (payload.status === 'LISTA_ESPERA'
            ? 'DEMAND_WAITLIST'
            : payload.status === 'PENDIENTE_DOCUMENTACION_PAGO'
              ? payload.missingFields?.length
                ? 'DEMAND_MISSING_DATA'
                : 'DEMAND_DOCS_PENDING'
              : payload.status === 'CONFIRMADO'
                ? 'DEMAND_CONFIRMED'
                : undefined);
        if (autoTrigger) {
          notifications = triggerDemoDemandNotification(updated, autoTrigger, {
            missingFields: payload.missingFields?.join(', ') || 'documentación pendiente',
          });
        }
      }
      return { submission: enrichDemandsDemo([updated])[0], notifications };
    }

    return apiFetch<{ submission: DemandSubmission; notifications?: NotificationLog[] }>(
      `/forms/submissions/${demandId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  async convertDemandToClient(
    demandId: string,
    extra: { clientType?: ClientType; notes?: string } = {},
  ): Promise<{ client: ClientProfile; submission: DemandSubmission }> {
    if (isDemoModeActive()) {
      const demands = readDemoStore<DemandSubmission>(STORAGE_KEYS.demoDemands, DEMO_DEMANDS);
      const demand = demands.find((d) => d.id === demandId);
      if (!demand) throw new ApiError('Demanda no encontrada', 404);

      const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      let createdClientId = demand.clientProfileId;
      let finalClient: ClientProfile | undefined = createdClientId
        ? clients.find((c) => c.id === createdClientId)
        : undefined;

      if (!finalClient) {
        let guardianId: string | null = null;
        const newClients = [...clients];
        if (demand.isMinor && demand.guardianName) {
          const [gFirst, ...gRest] = demand.guardianName.trim().split(/\s+/);
          const guardianProfile: ClientProfile = {
            id: `client-tutor-${Date.now()}`,
            clientType: 'INDIVIDUAL',
            firstName: gFirst || demand.guardianName,
            lastName: gRest.join(' ') || 'Tutor',
            dniNie: demand.guardianDni ?? null,
            email: demand.guardianEmail || demand.applicantEmail,
            phone: demand.guardianPhone || demand.applicantPhone || null,
            qrAccessToken: `QR-ET-TUTOR-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
            isActive: true,
            createdAt: new Date().toISOString(),
          };
          guardianId = guardianProfile.id;
          newClients.unshift(guardianProfile);
        }

        const inferredType: ClientType =
          extra.clientType ||
          (demand.institutionName
            ? 'INSTITUTION'
            : demand.hasMedicalNotes
              ? 'SPECIAL_NEEDS'
              : demand.isMinor
                ? 'MINOR'
                : 'INDIVIDUAL');

        const rawBirth = demand.answersJson?.childBirthDate ?? demand.answersJson?.birthDate;
        const parsedBirth =
          typeof rawBirth === 'string' &&
          rawBirth.trim().length > 0 &&
          !Number.isNaN(Date.parse(rawBirth))
            ? new Date(rawBirth).toISOString().slice(0, 10)
            : null;

        finalClient = {
          id: `client-${Date.now()}`,
          clientType: inferredType,
          firstName: demand.applicantFirstName,
          lastName: demand.applicantLastName,
          dniNie: demand.applicantDni ?? null,
          birthDate: parsedBirth,
          email: demand.applicantEmail,
          phone: demand.applicantPhone ?? null,
          guardianId,
          guardianRelationship: guardianId ? 'Padre / Madre / Tutor Legal' : null,
          institutionName: demand.institutionName ?? null,
          institutionCif: demand.institutionCif ?? null,
          medicalInfoProtected: demand.hasMedicalNotes
            ? String(demand.answersJson?.medicalConditions || 'Valoración médica aportada en solicitud.')
            : null,
          medicalConsentSignedAt: demand.hasMedicalNotes ? new Date().toISOString() : null,
          qrAccessToken: `QR-ET-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
          notes: extra.notes || demand.internalNotes || null,
          isActive: true,
          createdAt: new Date().toISOString(),
          documents: [],
          memberships: [],
          accessCheckIns: [],
        };
        newClients.unshift(finalClient);
        writeDemoStore(STORAGE_KEYS.demoClients, newClients);
      }

      const nextDemands = demands.map((d) =>
        d.id === demandId
          ? {
              ...d,
              clientProfileId: finalClient!.id,
              status: d.status === 'ACTIVO' ? 'ACTIVO' : ('CONFIRMADO' as DemandStatus),
            }
          : d,
      );
      writeDemoStore(STORAGE_KEYS.demoDemands, nextDemands);
      const updatedDemand = enrichDemandsDemo(nextDemands).find((d) => d.id === demandId)!;
      return {
        client: enrichClientsDemo([finalClient])[0],
        submission: updatedDemand,
      };
    }

    return apiFetch<{ client: ClientProfile; submission: DemandSubmission }>(
      `/forms/submissions/${demandId}/convert-to-client`,
      {
        method: 'POST',
        body: JSON.stringify(extra),
      },
    );
  },

  // ============================================================================
  // FASE 2: COMUNICACIONES AUTOMÁTICAS Y LOGS
  // ============================================================================

  async listNotificationTemplates(serviceId?: string): Promise<ServiceNotificationTemplate[]> {
    const loadDemo = () => {
      const list = readDemoStore<ServiceNotificationTemplate>(
        STORAGE_KEYS.demoNotifTemplates,
        DEMO_NOTIFICATION_TEMPLATES,
      );
      const services = getDemoServicesState();
      const sMap = new Map(services.map((s) => [s.id, s]));
      return list
        .filter((t) => !serviceId || t.serviceId === serviceId)
        .map((t) => ({
          ...t,
          service: sMap.get(t.serviceId)
            ? {
                id: sMap.get(t.serviceId)!.id,
                code: sMap.get(t.serviceId)!.code,
                name: sMap.get(t.serviceId)!.name,
                venueId: sMap.get(t.serviceId)!.venueId,
              }
            : t.service,
        }));
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const qs = serviceId ? `?serviceId=${encodeURIComponent(serviceId)}` : '';
      const res = await apiFetch<{ templates: ServiceNotificationTemplate[] }>(
        `/notifications/templates${qs}`,
      );
      return res.templates || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async saveNotificationTemplate(input: {
    id?: string;
    serviceId: string;
    trigger: NotificationTrigger;
    channel: NotificationChannel;
    subject?: string | null;
    bodyTemplate: string;
    isActive?: boolean;
  }): Promise<ServiceNotificationTemplate> {
    if (isDemoModeActive()) {
      const list = readDemoStore<ServiceNotificationTemplate>(
        STORAGE_KEYS.demoNotifTemplates,
        DEMO_NOTIFICATION_TEMPLATES,
      );
      const existing = list.find(
        (t) =>
          t.id === input.id ||
          (t.serviceId === input.serviceId &&
            t.trigger === input.trigger &&
            t.channel === input.channel),
      );
      if (existing) {
        const updated: ServiceNotificationTemplate = {
          ...existing,
          subject: input.subject ?? null,
          bodyTemplate: input.bodyTemplate,
          isActive: input.isActive ?? true,
        };
        writeDemoStore(
          STORAGE_KEYS.demoNotifTemplates,
          list.map((t) => (t.id === existing.id ? updated : t)),
        );
        return updated;
      }
      const created: ServiceNotificationTemplate = {
        id: `ntpl-${Date.now()}`,
        serviceId: input.serviceId,
        trigger: input.trigger,
        channel: input.channel,
        subject: input.subject ?? null,
        bodyTemplate: input.bodyTemplate,
        isActive: input.isActive ?? true,
      };
      writeDemoStore(STORAGE_KEYS.demoNotifTemplates, [created, ...list]);
      return created;
    }

    if (input.id) {
      const res = await apiFetch<{ template: ServiceNotificationTemplate }>(
        `/notifications/templates/${input.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            subject: input.subject,
            bodyTemplate: input.bodyTemplate,
            isActive: input.isActive,
          }),
        },
      );
      return res.template;
    }

    const res = await apiFetch<{ template: ServiceNotificationTemplate }>(
      '/notifications/templates',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
    return res.template;
  },

  async listNotificationLogs(filters?: {
    channel?: NotificationChannel | 'ALL';
    trigger?: NotificationTrigger | 'ALL';
  }): Promise<NotificationLog[]> {
    const loadDemo = () => {
      const logs = readDemoStore<NotificationLog>(
        STORAGE_KEYS.demoNotifLogs,
        DEMO_NOTIFICATION_LOGS,
      );
      const services = getDemoServicesState();
      const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      const rules = readDemoStore<AutomationRule>(
        STORAGE_KEYS.demoAutomationRules,
        DEMO_AUTOMATION_RULES,
      );
      const sMap = new Map(services.map((s) => [s.id, s]));
      const cMap = new Map(clients.map((c) => [c.id, c]));
      const rMap = new Map(rules.map((r) => [r.id, r]));

      return logs
        .map((l) => {
          const svc = l.serviceId ? sMap.get(l.serviceId) : undefined;
          const cli = l.clientId ? cMap.get(l.clientId) : undefined;
          const rule = l.automationRuleId ? rMap.get(l.automationRuleId) : undefined;
          return {
            ...l,
            whatsappUrl:
              l.whatsappUrl ||
              (l.channel === 'WHATSAPP'
                ? buildWhatsAppLink(l.recipientPhone, l.bodyRendered)
                : undefined),
            service:
              l.service ||
              (svc ? { id: svc.id, name: svc.name, code: svc.code } : null),
            client:
              l.client ||
              (cli
                ? {
                    id: cli.id,
                    firstName: cli.firstName,
                    lastName: cli.lastName,
                    email: cli.email,
                    phone: cli.phone,
                    qrAccessToken: cli.qrAccessToken,
                  }
                : null),
            automationRule:
              l.automationRule ||
              (rule
                ? {
                    id: rule.id,
                    code: rule.code,
                    name: rule.name,
                    category: rule.category,
                  }
                : null),
          };
        })
        .filter((l) => {
          if (filters?.channel && filters.channel !== 'ALL' && l.channel !== filters.channel) {
            return false;
          }
          if (filters?.trigger && filters.trigger !== 'ALL' && l.trigger !== filters.trigger) {
            return false;
          }
          return true;
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const qs = new URLSearchParams();
      if (filters?.channel && filters.channel !== 'ALL') qs.set('channel', filters.channel);
      if (filters?.trigger && filters.trigger !== 'ALL') qs.set('trigger', filters.trigger);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await apiFetch<{ logs: NotificationLog[] }>(`/notifications/logs${query}`);
      return res.logs || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async getNotificationSummary(): Promise<NotificationSummary> {
    const loadDemo = async (): Promise<NotificationSummary> => {
      const rules = readDemoStore<AutomationRule>(
        STORAGE_KEYS.demoAutomationRules,
        DEMO_AUTOMATION_RULES,
      );
      const logs = await this.listNotificationLogs();
      const todayKey = new Date().toISOString().slice(0, 10);
      const sentToday = logs.filter((l) => l.createdAt.slice(0, 10) === todayKey).length;
      const byChannel = {
        EMAIL: logs.filter((l) => l.channel === 'EMAIL').length,
        WHATSAPP: logs.filter((l) => l.channel === 'WHATSAPP').length,
        SMS: logs.filter((l) => l.channel === 'SMS').length,
        IN_APP: logs.filter((l) => l.channel === 'IN_APP').length,
      };
      const latestRun = rules
        .map((r) => r.lastRunAt)
        .filter((d): d is string => Boolean(d))
        .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;

      return {
        mode: 'DEMO_SANDBOX',
        activeRules: rules.filter((r) => r.isEnabled).length,
        totalRules: rules.length,
        sentToday,
        totalLogs: logs.length,
        byChannel,
        lastRunAt: latestRun,
        integrations: DEMO_INTEGRATIONS,
      };
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const summary = await apiFetch<NotificationSummary>('/notifications/summary');
      return {
        ...summary,
        integrations: (summary.integrations || []).map((intg) => ({
          ...intg,
          id: intg.id || intg.key || intg.name,
          channel: intg.channel || intg.key || 'INTEGRACIÓN',
          description:
            intg.description ||
            'Conector preparado para el envío automático tras configurar las credenciales.',
          envVars: intg.envVars ?? intg.requiredEnv ?? [],
        })),
      };
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async listAutomationRules(): Promise<AutomationRule[]> {
    const loadDemo = () =>
      readDemoStore<AutomationRule>(STORAGE_KEYS.demoAutomationRules, DEMO_AUTOMATION_RULES);

    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<AutomationRule[] | { rules: AutomationRule[] }>(
        '/notifications/automations',
      );
      return Array.isArray(res) ? res : res.rules || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async updateAutomationRule(
    id: string,
    input: Partial<
      Pick<
        AutomationRule,
        'isEnabled' | 'channels' | 'configJson' | 'subjectTemplate' | 'bodyTemplate' | 'scheduleLabel'
      >
    >,
  ): Promise<AutomationRule> {
    if (isDemoModeActive()) {
      const rules = readDemoStore<AutomationRule>(
        STORAGE_KEYS.demoAutomationRules,
        DEMO_AUTOMATION_RULES,
      );
      let updated: AutomationRule | null = null;
      const next = rules.map((r) => {
        if (r.id !== id) return r;
        updated = {
          ...r,
          ...input,
          updatedAt: new Date().toISOString(),
        };
        return updated;
      });
      if (!updated) throw new ApiError('Regla de automatización no encontrada', 404);
      writeDemoStore(STORAGE_KEYS.demoAutomationRules, next);
      return updated;
    }

    const res = await apiFetch<AutomationRule | { rule: AutomationRule }>(
      `/notifications/automations/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
    return 'rule' in res ? res.rule : res;
  },

  async runAutomations(input?: {
    ruleCode?: string;
    forceDemo?: boolean;
  }): Promise<AutomationRunResult> {
    if (isDemoModeActive()) {
      const rules = readDemoStore<AutomationRule>(
        STORAGE_KEYS.demoAutomationRules,
        DEMO_AUTOMATION_RULES,
      );
      const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      const venues = getDemoVenuesState();
      const services = getDemoServicesState();
      const payments = readDemoStore<Payment>(STORAGE_KEYS.demoPayments, DEMO_PAYMENTS);
      const demands = readDemoStore<DemandSubmission>(STORAGE_KEYS.demoDemands, DEMO_DEMANDS);
      const existingLogs = readDemoStore<NotificationLog>(
        STORAGE_KEYS.demoNotifLogs,
        DEMO_NOTIFICATION_LOGS,
      );
      const todayKey = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();

      const targetRules = rules.filter((r) =>
        input?.ruleCode ? r.code === input.ruleCode : r.isEnabled,
      );
      const generated: NotificationLog[] = [];
      const byChannel: Record<string, number> = { EMAIL: 0, WHATSAPP: 0, SMS: 0, IN_APP: 0 };
      const sampleClient = clients[0];
      const sampleVenue = venues[0];
      const sampleService = services[0];

      const updatedRules = rules.map((rule) => {
        const shouldRun = targetRules.some((tr) => tr.id === rule.id);
        if (!shouldRun) return rule;

        let ruleGenerated = 0;
        const alreadyToday = existingLogs.some(
          (l) => l.automationRuleId === rule.id && l.createdAt.slice(0, 10) === todayKey,
        );
        if (alreadyToday && !input?.forceDemo) {
          return { ...rule, lastRunAt: nowIso, lastRunCount: 0 };
        }

        const pendingPay = payments.find((p) => p.status === 'PENDING' || p.status === 'FAILED');
        const pendingDemand = demands.find(
          (d) =>
            d.status === 'PENDIENTE_REVISION' ||
            d.status === 'PENDIENTE_DOCUMENTACION_PAGO' ||
            d.status === 'CONSULTA',
        );
        const targetClient =
          (pendingPay && clients.find((c) => c.id === pendingPay.clientId)) || sampleClient;

        const vars: Record<string, string | number> = {
          firstName:
            rule.code === 'STALE_DEMAND_FOLLOWUP' && pendingDemand
              ? pendingDemand.applicantFirstName
              : targetClient?.firstName || 'Elena',
          serviceName:
            rule.code === 'HR_CERT_EXPIRING'
              ? 'Certificado Negativo de Delitos Sexuales'
              : sampleService?.name || 'Entrenamientos Grupales',
          venueName: sampleVenue?.name || 'ENTRENAR-T',
          amount: pendingPay ? Number(pendingPay.amount).toFixed(2) : '65.00',
          date: new Date(Date.now() + 86400000).toLocaleDateString('es-ES'),
          qrToken: targetClient?.qrAccessToken || 'QR-ET-CLIENT-001',
        };

        const bodyRendered = renderTemplateText(rule.bodyTemplate, vars);
        const subject = rule.subjectTemplate
          ? renderTemplateText(rule.subjectTemplate, vars)
          : null;

        for (const ch of rule.channels) {
          const recipientEmail =
            ch === 'EMAIL'
              ? (rule.code === 'STALE_DEMAND_FOLLOWUP' && pendingDemand
                  ? pendingDemand.applicantEmail
                  : targetClient?.email || 'cliente@entrenar-t.es')
              : null;
          const recipientPhone =
            ch === 'WHATSAPP'
              ? (rule.code === 'STALE_DEMAND_FOLLOWUP' && pendingDemand
                  ? pendingDemand.applicantPhone
                  : targetClient?.phone || '+34 600 100 004')
              : null;

          const log = appendDemoSandboxLog({
            channel: ch,
            trigger: rule.trigger,
            recipientName: `${vars.firstName}${targetClient ? ` ${targetClient.lastName}` : ''}`,
            recipientEmail,
            recipientPhone,
            subject: ch === 'EMAIL' ? subject : null,
            bodyRendered,
            clientId: targetClient?.id || null,
            serviceId: sampleService?.id || null,
            demandId: rule.code === 'STALE_DEMAND_FOLLOWUP' ? pendingDemand?.id || null : null,
            automationRuleId: rule.id,
            ruleCode: rule.code,
          });
          generated.push(log);
          byChannel[ch] = (byChannel[ch] || 0) + 1;
          ruleGenerated += 1;
        }

        return {
          ...rule,
          lastRunAt: nowIso,
          lastRunCount: ruleGenerated,
          totalSentCount: (rule.totalSentCount || 0) + ruleGenerated,
        };
      });

      writeDemoStore(STORAGE_KEYS.demoAutomationRules, updatedRules);

      return {
        mode: 'DEMO_SANDBOX',
        executedRules: targetRules.length,
        totalGenerated: generated.length,
        byChannel,
        logs: generated,
      };
    }

    const res = await apiFetch<AutomationRunResult>('/notifications/automations/run', {
      method: 'POST',
      body: JSON.stringify(input || {}),
    });
    return {
      ...res,
      executedRules: Array.isArray(res.executedRules)
        ? res.executedRules.length
        : Number(res.executedRules || 0),
    };
  },

  async sendTestNotification(
    input: DemoTestNotificationPayload,
  ): Promise<{ logs: NotificationLog[]; whatsappUrl?: string }> {
    if (isDemoModeActive()) {
      const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      const matchedClient = input.clientId
        ? clients.find((c) => c.id === input.clientId)
        : undefined;
      const recipientName =
        input.recipientName ||
        (matchedClient ? `${matchedClient.firstName} ${matchedClient.lastName}` : 'Socio Prueba');
      const recipientEmail = input.recipientEmail || matchedClient?.email || null;
      const recipientPhone = input.recipientPhone || matchedClient?.phone || null;
      const vars = {
        firstName: matchedClient?.firstName || recipientName.split(/\s+/)[0] || 'Socio',
        qrToken: matchedClient?.qrAccessToken || 'QR-ET-CLIENT-001',
        venueName: 'Centro de Entrenamiento Dirigido ENTRENAR-T',
        serviceName: 'Entrenamientos Grupales',
        amount: '65.00',
        date: new Date(Date.now() + 86400000).toLocaleDateString('es-ES'),
      };
      const renderedBody = renderTemplateText(input.body, vars);
      const renderedSubject = input.subject
        ? renderTemplateText(input.subject, vars)
        : 'Notificación de prueba — ENTRENAR-T';
      const channels: NotificationChannel[] =
        input.channel === 'BOTH' ? ['EMAIL', 'WHATSAPP'] : [input.channel];

      const logs: NotificationLog[] = [];
      let whatsappUrl: string | undefined;

      for (const ch of channels) {
        const log = appendDemoSandboxLog({
          channel: ch,
          trigger: input.trigger || 'ACTIVITY_PRE_INFO',
          recipientName,
          recipientEmail: ch === 'EMAIL' ? recipientEmail || 'demo@entrenar-t.es' : null,
          recipientPhone: ch === 'WHATSAPP' ? recipientPhone || '+34 600 100 004' : null,
          subject: ch === 'EMAIL' ? renderedSubject : null,
          bodyRendered: renderedBody,
          clientId: matchedClient?.id || null,
          ruleCode: 'MANUAL_DEMO_TEST',
        });
        if (log.whatsappUrl) whatsappUrl = log.whatsappUrl;
        logs.push(log);
      }
      return { logs, whatsappUrl };
    }

    return apiFetch<{ logs: NotificationLog[]; whatsappUrl?: string }>('/notifications/test', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async sendManualNotification(input: {
    demandId?: string;
    serviceId?: string;
    templateId?: string;
    trigger?: NotificationTrigger;
    channel: NotificationChannel;
    recipientEmail?: string | null;
    recipientPhone?: string | null;
    subject?: string | null;
    customBody?: string;
    vars?: Record<string, string | number | null>;
  }): Promise<{ log: NotificationLog; whatsappUrl?: string }> {
    if (isDemoModeActive()) {
      const templates = readDemoStore<ServiceNotificationTemplate>(
        STORAGE_KEYS.demoNotifTemplates,
        DEMO_NOTIFICATION_TEMPLATES,
      );
      const tpl = input.templateId
        ? templates.find((t) => t.id === input.templateId)
        : templates.find(
            (t) =>
              t.serviceId === input.serviceId &&
              t.trigger === input.trigger &&
              t.channel === input.channel,
          );
      const bodyRaw = input.customBody || tpl?.bodyTemplate || '';
      const bodyRendered = renderTemplateText(bodyRaw, input.vars || {});
      const subject = input.subject
        ? renderTemplateText(input.subject, input.vars || {})
        : tpl?.subject
          ? renderTemplateText(tpl.subject, input.vars || {})
          : null;
      const whatsappUrl =
        input.channel === 'WHATSAPP'
          ? buildWhatsAppLink(input.recipientPhone, bodyRendered)
          : undefined;
      const log: NotificationLog = {
        id: `nlog-${Date.now()}`,
        serviceId: input.serviceId ?? null,
        demandId: input.demandId ?? null,
        recipientEmail: input.recipientEmail ?? null,
        recipientPhone: input.recipientPhone ?? null,
        channel: input.channel,
        trigger: input.trigger || 'ACTIVITY_PRE_INFO',
        subject,
        bodyRendered,
        status: input.channel === 'EMAIL' ? 'SENT' : 'QUEUED',
        sentAt: input.channel === 'EMAIL' ? new Date().toISOString() : null,
        createdAt: new Date().toISOString(),
        whatsappUrl,
      };
      const logs = readDemoStore<NotificationLog>(
        STORAGE_KEYS.demoNotifLogs,
        DEMO_NOTIFICATION_LOGS,
      );
      writeDemoStore(STORAGE_KEYS.demoNotifLogs, [log, ...logs]);
      return { log, whatsappUrl };
    }

    return apiFetch<{ log: NotificationLog; whatsappUrl?: string }>('/notifications/send', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // ============================================================================
  // FASE 2: CRM DE CLIENTES, DOCUMENTOS, MEMBRESÍAS Y CHECK-IN QR
  // ============================================================================

  async listClients(filters?: {
    search?: string;
    clientType?: ClientType | 'ALL';
    isActive?: boolean;
  }): Promise<ClientProfile[]> {
    const loadDemo = () => {
      const list = enrichClientsDemo(
        readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS),
      );
      return list.filter((c) => {
        if (filters?.clientType && filters.clientType !== 'ALL' && c.clientType !== filters.clientType) {
          return false;
        }
        if (filters?.isActive !== undefined && c.isActive !== filters.isActive) return false;
        if (filters?.search?.trim()) {
          const q = filters.search.trim().toLowerCase();
          const haystack = `${c.firstName} ${c.lastName} ${c.dniNie || ''} ${c.email || ''} ${c.phone || ''} ${c.institutionName || ''} ${c.institutionCif || ''} ${c.qrAccessToken}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const params = new URLSearchParams();
      if (filters?.search?.trim()) params.set('search', filters.search.trim());
      if (filters?.clientType && filters.clientType !== 'ALL') {
        params.set('clientType', filters.clientType);
      }
      if (filters?.isActive !== undefined) params.set('isActive', String(filters.isActive));
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiFetch<ClientProfile[] | { clients: ClientProfile[] }>(`/clients${qs}`);
      return Array.isArray(res) ? res : res.clients || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async getClientById(id: string): Promise<ClientProfile> {
    const loadDemo = () => {
      const all = enrichClientsDemo(
        readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS),
      );
      const found = all.find((c) => c.id === id);
      if (!found) throw new ApiError('Cliente no encontrado', 404);
      return found;
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<ClientProfile | { client: ClientProfile }>(`/clients/${id}`);
      return 'client' in res ? res.client : res;
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async saveClient(
    payload: Partial<ClientProfile> & {
      id?: string;
      firstName: string;
      lastName: string;
      clientType: ClientType;
    },
  ): Promise<ClientProfile> {
    if (isDemoModeActive()) {
      const list = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      if (payload.id) {
        let updated: ClientProfile | null = null;
        const next = list.map((c) => {
          if (c.id !== payload.id) return c;
          updated = { ...c, ...payload };
          return updated;
        });
        writeDemoStore(STORAGE_KEYS.demoClients, next);
        if (!updated) throw new ApiError('Cliente no encontrado', 404);
        return enrichClientsDemo([updated])[0];
      }
      const created: ClientProfile = {
        id: `client-${Date.now()}`,
        clientType: payload.clientType,
        firstName: payload.firstName,
        lastName: payload.lastName,
        dniNie: payload.dniNie ?? null,
        birthDate: payload.birthDate ?? null,
        email: payload.email ?? null,
        phone: payload.phone ?? null,
        address: payload.address ?? null,
        city: payload.city ?? null,
        postalCode: payload.postalCode ?? null,
        guardianId: payload.guardianId || null,
        guardianRelationship: payload.guardianRelationship ?? null,
        institutionName: payload.institutionName ?? null,
        institutionCif: payload.institutionCif ?? null,
        contactPersonName: payload.contactPersonName ?? null,
        medicalInfoProtected: payload.medicalInfoProtected ?? null,
        medicalConsentSignedAt: payload.medicalInfoProtected ? new Date().toISOString() : null,
        emergencyContactName: payload.emergencyContactName ?? null,
        emergencyContactPhone: payload.emergencyContactPhone ?? null,
        qrAccessToken: `QR-ET-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        iban: payload.iban ?? null,
        sepaMandateRef: payload.sepaMandateRef ?? null,
        notes: payload.notes ?? null,
        isActive: payload.isActive ?? true,
        createdAt: new Date().toISOString(),
        documents: [],
        memberships: [],
        accessCheckIns: [],
      };
      writeDemoStore(STORAGE_KEYS.demoClients, [created, ...list]);
      dispatchDemoClientEvent({
        client: created,
        trigger: 'CLIENT_WELCOME',
        subject: `Bienvenido/a a ENTRENAR-T — Tu pase QR ${created.qrAccessToken}`,
        body: `¡Bienvenido/a a ENTRENAR-T, ${created.firstName}! Tu código QR de acceso personal es ${created.qrAccessToken}.`,
        ruleCode: 'CLIENT_WELCOME',
      });

      return enrichClientsDemo([created])[0];
    }

    if (payload.id) {
      const { id, ...rest } = payload;
      const res = await apiFetch<ClientProfile | { client: ClientProfile }>(`/clients/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(rest),
      });
      return 'client' in res ? res.client : res;
    }

    const res = await apiFetch<ClientProfile | { client: ClientProfile }>('/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'client' in res ? res.client : res;
  },

  async addClientDocument(
    clientId: string,
    payload: {
      title: string;
      category: DocumentCategory;
      source: DocumentSource;
      status?: DocumentStatus;
      fileUrl?: string;
      signatureDataUrl?: string;
      signedByName?: string;
      notes?: string;
    },
  ): Promise<ClientDocument> {
    if (isDemoModeActive()) {
      const list = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      const now = new Date().toISOString();
      const doc: ClientDocument = {
        id: `doc-${Date.now()}`,
        clientId,
        title: payload.title,
        category: payload.category,
        source: payload.source,
        status: payload.status || (payload.signatureDataUrl ? 'FIRMADO' : 'PENDIENTE'),
        fileUrl: payload.fileUrl ?? null,
        signatureDataUrl: payload.signatureDataUrl ?? null,
        signedByName: payload.signedByName ?? null,
        signedAt: payload.signatureDataUrl ? now : null,
        notes: payload.notes ?? null,
        createdAt: now,
      };
      const next = list.map((c) =>
        c.id === clientId ? { ...c, documents: [doc, ...(c.documents || [])] } : c,
      );
      writeDemoStore(STORAGE_KEYS.demoClients, next);
      return doc;
    }

    const res = await apiFetch<ClientDocument | { document: ClientDocument }>(
      `/clients/${clientId}/documents`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    return 'document' in res ? res.document : res;
  },

  async verifyClientDocument(
    clientId: string,
    docId: string,
    status: DocumentStatus,
  ): Promise<ClientDocument> {
    if (isDemoModeActive()) {
      const list = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      let updatedDoc: ClientDocument | null = null;
      const next = list.map((c) => {
        if (c.id !== clientId) return c;
        return {
          ...c,
          documents: (c.documents || []).map((d) => {
            if (d.id !== docId) return d;
            updatedDoc = {
              ...d,
              status,
              verifiedAt: status === 'VERIFICADO' ? new Date().toISOString() : d.verifiedAt,
            };
            return updatedDoc;
          }),
        };
      });
      writeDemoStore(STORAGE_KEYS.demoClients, next);
      if (!updatedDoc) throw new ApiError('Documento no encontrado', 404);
      return updatedDoc;
    }

    const res = await apiFetch<ClientDocument | { document: ClientDocument }>(
      `/clients/${clientId}/documents/${docId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    );
    return 'document' in res ? res.document : res;
  },

  async listMembershipPlans(): Promise<MembershipPlan[]> {
    const loadDemo = () =>
      readDemoStore<MembershipPlan>(STORAGE_KEYS.demoPlans, DEMO_MEMBERSHIP_PLANS);
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<MembershipPlan[] | { plans: MembershipPlan[] }>('/clients/plans');
      return Array.isArray(res) ? res : res.plans || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async assignClientMembership(
    clientId: string,
    payload: {
      planId: string;
      venueId?: string;
      startDate?: string;
      autoRenew?: boolean;
      notes?: string;
    },
  ): Promise<ClientMembership> {
    if (isDemoModeActive()) {
      const plans = readDemoStore<MembershipPlan>(STORAGE_KEYS.demoPlans, DEMO_MEMBERSHIP_PLANS);
      const plan = plans.find((p) => p.id === payload.planId);
      if (!plan) throw new ApiError('Plan no encontrado', 404);

      const start = payload.startDate ? new Date(payload.startDate) : new Date();
      const end = plan.durationDays
        ? new Date(start.getTime() + plan.durationDays * 86400000)
        : null;

      const membership: ClientMembership = {
        id: `memb-${Date.now()}`,
        clientId,
        planId: plan.id,
        venueId: payload.venueId || plan.venueId || null,
        status: 'ACTIVA',
        startDate: start.toISOString().slice(0, 10),
        endDate: end ? end.toISOString().slice(0, 10) : null,
        totalSessions: plan.sessionCredits ?? null,
        remainingSessions: plan.sessionCredits ?? null,
        autoRenew: Boolean(payload.autoRenew),
        notes: payload.notes ?? null,
        plan,
      };

      const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      writeDemoStore(
        STORAGE_KEYS.demoClients,
        clients.map((c) =>
          c.id === clientId
            ? { ...c, memberships: [membership, ...(c.memberships || [])] }
            : c,
        ),
      );
      return membership;
    }

    const res = await apiFetch<ClientMembership | { membership: ClientMembership }>(
      `/clients/${clientId}/memberships`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    return 'membership' in res ? res.membership : res;
  },

  async updateClientMembership(
    clientId: string,
    membershipId: string,
    payload: {
      status?: MembershipStatus;
      frozenFrom?: string | null;
      frozenUntil?: string | null;
      freezeReason?: string | null;
      remainingSessions?: number;
      decrementSession?: boolean;
    },
  ): Promise<ClientMembership> {
    if (isDemoModeActive()) {
      const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      let updated: ClientMembership | null = null;
      const next = clients.map((c) => {
        if (c.id !== clientId) return c;
        return {
          ...c,
          memberships: (c.memberships || []).map((m) => {
            if (m.id !== membershipId) return m;
            let nextRemaining =
              payload.remainingSessions !== undefined
                ? payload.remainingSessions
                : m.remainingSessions;
            if (payload.decrementSession && typeof nextRemaining === 'number') {
              nextRemaining = Math.max(0, nextRemaining - 1);
            }
            const nextStatus: MembershipStatus =
              payload.status ||
              (nextRemaining === 0 && m.plan?.type === 'BONO_SESIONES' ? 'AGOTADA' : m.status);
            updated = {
              ...m,
              status: nextStatus,
              frozenFrom:
                payload.frozenFrom !== undefined ? payload.frozenFrom : m.frozenFrom,
              frozenUntil:
                payload.frozenUntil !== undefined ? payload.frozenUntil : m.frozenUntil,
              freezeReason:
                payload.freezeReason !== undefined ? payload.freezeReason : m.freezeReason,
              remainingSessions: nextRemaining,
            };
            return updated;
          }),
        };
      });
      writeDemoStore(STORAGE_KEYS.demoClients, next);
      if (!updated) throw new ApiError('Membresía no encontrada', 404);
      return updated;
    }

    const { decrementSession, ...rest } = payload;
    const backendPayload = {
      ...rest,
      ...(decrementSession
        ? { action: 'CONSUME_SESSION' as const }
        : payload.status === 'CONGELADA'
          ? { action: 'FREEZE' as const }
          : payload.status === 'ACTIVA'
            ? { action: 'UNFREEZE' as const }
            : {}),
    };

    const res = await apiFetch<ClientMembership | { membership: ClientMembership }>(
      `/clients/${clientId}/memberships/${membershipId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(backendPayload),
      },
    );
    return 'membership' in res ? res.membership : res;
  },

  async performCheckIn(payload: {
    qrAccessToken?: string;
    clientId?: string;
    venueId: string;
  }): Promise<{
    checkIn: AccessCheckIn;
    client: ClientProfile;
    granted: boolean;
    message: string;
  }> {
    if (isDemoModeActive()) {
      const clients = enrichClientsDemo(
        readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS),
      );
      const client = clients.find(
        (c) =>
          (payload.clientId && c.id === payload.clientId) ||
          (payload.qrAccessToken &&
            c.qrAccessToken.toLowerCase() === payload.qrAccessToken.trim().toLowerCase()),
      );
      if (!client) {
        throw new ApiError('No existe ningún cliente con ese código QR o identificador.', 404);
      }

      const activeMemb = (client.memberships || []).find(
        (m) =>
          m.status === 'ACTIVA' &&
          (m.remainingSessions === null ||
            m.remainingSessions === undefined ||
            m.remainingSessions > 0),
      );

      const granted = Boolean(activeMemb);
      const denialReason = granted
        ? null
        : 'Sin cuota activa ni sesiones disponibles en bono.';

      let updatedMemberships = client.memberships || [];
      if (activeMemb && typeof activeMemb.remainingSessions === 'number') {
        const nextRem = Math.max(0, activeMemb.remainingSessions - 1);
        updatedMemberships = updatedMemberships.map((m) =>
          m.id === activeMemb.id
            ? {
                ...m,
                remainingSessions: nextRem,
                status: nextRem === 0 ? 'AGOTADA' : m.status,
              }
            : m,
        );
      }

      const checkIn: AccessCheckIn = {
        id: `chk-${Date.now()}`,
        clientId: client.id,
        venueId: payload.venueId,
        membershipId: activeMemb?.id ?? null,
        qrTokenUsed: payload.qrAccessToken || client.qrAccessToken,
        checkedInAt: new Date().toISOString(),
        method: payload.qrAccessToken ? 'QR' : 'MANUAL',
        granted,
        denialReason,
      };

      const rawClients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      const nextClients = rawClients.map((c) =>
        c.id === client.id
          ? {
              ...c,
              memberships: updatedMemberships,
              accessCheckIns: [checkIn, ...(c.accessCheckIns || [])],
            }
          : c,
      );
      writeDemoStore(STORAGE_KEYS.demoClients, nextClients);
      const refreshedClient = enrichClientsDemo(nextClients).find((c) => c.id === client.id)!;

      return {
        checkIn,
        client: refreshedClient,
        granted,
        message: granted
          ? activeMemb?.remainingSessions !== null && activeMemb?.remainingSessions !== undefined
            ? `Acceso concedido. Quedan ${Math.max(0, activeMemb.remainingSessions - 1)} sesiones en el bono.`
            : 'Acceso concedido con cuota activa.'
          : denialReason!,
      };
    }

    const raw = await apiFetch<{
      checkIn: AccessCheckIn;
      client: ClientProfile;
      granted: boolean;
      reason?: string | null;
      message?: string;
      membership?: ClientMembership | null;
    }>('/clients/check-in', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

      return {
      checkIn: raw.checkIn,
      client: raw.client,
      granted: raw.granted,
      message:
        raw.message ||
        (raw.granted
          ? typeof raw.membership?.remainingSessions === 'number'
            ? `Acceso concedido. Quedan ${raw.membership.remainingSessions} sesiones en el bono.`
            : 'Acceso concedido con cuota activa.'
          : raw.reason || 'Acceso denegado.'),
    };
  },

  // ============================================================================
  // FASE 3: CALENDARIO, GRUPOS, SESIONES, RESERVAS Y VISTA MONITOR
  // ============================================================================

  async listInstructors(): Promise<InstructorSummary[]> {
    if (isDemoModeActive()) {
      return [...DEMO_INSTRUCTORS];
    }
    try {
      const res = await apiFetch<InstructorSummary[] | { instructors: InstructorSummary[] }>(
        '/bookings/instructors',
      );
      return Array.isArray(res) ? res : res.instructors || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return [...DEMO_INSTRUCTORS];
      }
      throw err;
    }
  },

  async listActivityGroups(): Promise<ActivityGroup[]> {
    const loadDemo = () => {
      const raw = readDemoStore<ActivityGroup>(STORAGE_KEYS.demoGroups, DEMO_ACTIVITY_GROUPS);
      const { venues, services } = enrichVenuesAndServices(
        getDemoVenuesState(),
        getDemoServicesState(),
      );
      const vMap = new Map(venues.map((v) => [v.id, v]));
      const sMap = new Map(services.map((s) => [s.id, s]));
      const iMap = new Map(DEMO_INSTRUCTORS.map((i) => [i.id, i]));
      return raw
        .filter((g) => g.isActive)
        .map((g) => ({
          ...g,
          venue: vMap.get(g.venueId) || g.venue,
          service: sMap.get(g.serviceId) || g.service,
          instructor: g.instructorId ? iMap.get(g.instructorId) || g.instructor : null,
        }));
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<ActivityGroup[] | { groups: ActivityGroup[] }>(
        '/bookings/groups',
      );
      return Array.isArray(res) ? res : res.groups || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async createActivityGroup(payload: CreateGroupPayload): Promise<ActivityGroup> {
    if (isDemoModeActive()) {
      const raw = readDemoStore<ActivityGroup>(STORAGE_KEYS.demoGroups, DEMO_ACTIVITY_GROUPS);
      const created: ActivityGroup = {
        id: `grp-${Date.now()}`,
        venueId: payload.venueId,
        serviceId: payload.serviceId,
        instructorId: payload.instructorId || null,
        code: payload.code.trim().toUpperCase(),
        name: payload.name.trim(),
        level: payload.level || null,
        maxCapacity: Number(payload.maxCapacity),
        dayOfWeek: Number(payload.dayOfWeek),
        startTime: payload.startTime,
        endTime: payload.endTime,
        validFrom: payload.validFrom,
        validUntil: payload.validUntil || null,
        isActive: true,
      };
      writeDemoStore(STORAGE_KEYS.demoGroups, [...raw, created]);
      return created;
    }
    const res = await apiFetch<ActivityGroup | { group: ActivityGroup }>('/bookings/groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'group' in res ? res.group : res;
  },

  async generateGroupSessions(
    groupId: string,
    options: { weeksAhead?: number; fromDate?: string } = {},
  ): Promise<{ createdCount: number; sessions: ClassSession[] }> {
    if (isDemoModeActive()) {
      const groups = readDemoStore<ActivityGroup>(STORAGE_KEYS.demoGroups, DEMO_ACTIVITY_GROUPS);
      const group = groups.find((g) => g.id === groupId);
      if (!group) throw new ApiError('Grupo no encontrado', 404);

      const seed = buildDemoSessionsAndBookings();
      const existingSessions = readDemoStore<ClassSession>(
        STORAGE_KEYS.demoSessions,
        seed.sessions,
      );
      const weeks = options.weeksAhead ?? 4;
      const startRef = options.fromDate ? new Date(options.fromDate) : new Date();
      startRef.setHours(0, 0, 0, 0);

      const [sh, sm] = group.startTime.split(':').map(Number);
      const [eh, em] = group.endTime.split(':').map(Number);

      const created: ClassSession[] = [];
      for (let d = 0; d < weeks * 7; d++) {
        const cur = new Date(startRef);
        cur.setDate(cur.getDate() + d);
        const isoDay = cur.getDay() === 0 ? 7 : cur.getDay();
        if (isoDay !== group.dayOfWeek) continue;

        const starts = new Date(cur);
        starts.setHours(sh || 10, sm || 0, 0, 0);
        const ends = new Date(cur);
        ends.setHours(eh || 11, em || 0, 0, 0);

        const duplicate = existingSessions.some(
          (s) =>
            s.groupId === group.id &&
            Math.abs(new Date(s.startsAt).getTime() - starts.getTime()) < 60000,
        );
        if (duplicate) continue;

        created.push({
          id: `sess-gen-${group.id}-${starts.getTime()}`,
          venueId: group.venueId,
          serviceId: group.serviceId,
          groupId: group.id,
          instructorId: group.instructorId || null,
          title: group.name,
          startsAt: starts.toISOString(),
          endsAt: ends.toISOString(),
          capacity: group.maxCapacity,
          isCancelled: false,
        });
      }

      if (created.length > 0) {
        writeDemoStore(STORAGE_KEYS.demoSessions, [...existingSessions, ...created]);
      }
      return { createdCount: created.length, sessions: created };
    }

    const res = await apiFetch<{ createdCount?: number; created?: number; sessions?: ClassSession[] }>(
      `/bookings/groups/${groupId}/generate-sessions`,
      {
        method: 'POST',
        body: JSON.stringify(options),
      },
    );
    return {
      createdCount: res.createdCount ?? res.created ?? res.sessions?.length ?? 0,
      sessions: res.sessions || [],
    };
  },

  async listSessions(filters?: {
    from?: string;
    to?: string;
    venueId?: string;
    serviceId?: string;
    instructorId?: string;
    onlyAvailable?: boolean;
  }): Promise<ClassSession[]> {
    const loadDemo = () => {
      const seed = buildDemoSessionsAndBookings();
      const rawSessions = readDemoStore<ClassSession>(STORAGE_KEYS.demoSessions, seed.sessions);
      const rawBookings = readDemoStore<Booking>(STORAGE_KEYS.demoBookings, seed.bookings);
      const { venues, services } = enrichVenuesAndServices(
        getDemoVenuesState(),
        getDemoServicesState(),
      );
      const groups = readDemoStore<ActivityGroup>(STORAGE_KEYS.demoGroups, DEMO_ACTIVITY_GROUPS);
      const clients = enrichClientsDemo(
        readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS),
      );

      const vMap = new Map(venues.map((v) => [v.id, v]));
      const sMap = new Map(services.map((s) => [s.id, s]));
      const gMap = new Map(groups.map((g) => [g.id, g]));
      const iMap = new Map(DEMO_INSTRUCTORS.map((i) => [i.id, i]));
      const cMap = new Map(clients.map((c) => [c.id, c]));

      const enriched = rawSessions.map((sess) => {
        const sessBookings = rawBookings
          .filter((b) => b.sessionId === sess.id)
          .map((b) => ({
            ...b,
            client: cMap.get(b.clientId) || b.client,
          }));
        const confirmedCount = sessBookings.filter(
          (b) => b.status === 'RESERVADA' || b.status === 'ASISTIDA' || b.status === 'NO_SHOW',
        ).length;
        const waitlistCount = sessBookings.filter((b) => b.status === 'LISTA_ESPERA').length;
        const availableSpots = Math.max(0, sess.capacity - confirmedCount);

        return {
          ...sess,
          venue: vMap.get(sess.venueId) || sess.venue,
          service: sMap.get(sess.serviceId) || sess.service,
          group: sess.groupId ? gMap.get(sess.groupId) || null : null,
          instructor: sess.instructorId ? iMap.get(sess.instructorId) || null : null,
          confirmedCount,
          waitlistCount,
          availableSpots,
          bookings: sessBookings,
        };
      });

      return enriched
        .filter((s) => {
          if (filters?.venueId && filters.venueId !== 'ALL' && s.venueId !== filters.venueId) {
            return false;
          }
          if (filters?.serviceId && filters.serviceId !== 'ALL' && s.serviceId !== filters.serviceId) {
            return false;
          }
          if (
            filters?.instructorId &&
            filters.instructorId !== 'ALL' &&
            s.instructorId !== filters.instructorId
          ) {
            return false;
          }
          if (filters?.onlyAvailable && (s.availableSpots ?? 0) <= 0) return false;
          if (filters?.from && new Date(s.startsAt) < new Date(filters.from)) return false;
          if (filters?.to && new Date(s.startsAt) > new Date(filters.to)) return false;
          return true;
        })
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const params = new URLSearchParams();
      if (filters?.from) params.set('from', filters.from);
      if (filters?.to) params.set('to', filters.to);
      if (filters?.venueId && filters.venueId !== 'ALL') params.set('venueId', filters.venueId);
      if (filters?.serviceId && filters.serviceId !== 'ALL') {
        params.set('serviceId', filters.serviceId);
      }
      if (filters?.instructorId && filters.instructorId !== 'ALL') {
        params.set('instructorId', filters.instructorId);
      }
      if (filters?.onlyAvailable) params.set('onlyAvailable', 'true');
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiFetch<ClassSession[] | { sessions: ClassSession[] }>(
        `/bookings/sessions${qs}`,
      );
      return Array.isArray(res) ? res : res.sessions || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async getSessionDetail(sessionId: string): Promise<ClassSession> {
    if (isDemoModeActive()) {
      const all = await this.listSessions();
      const found = all.find((s) => s.id === sessionId);
      if (!found) throw new ApiError('Sesión no encontrada', 404);
      return found;
    }
    try {
      const res = await apiFetch<ClassSession | { session: ClassSession }>(
        `/bookings/sessions/${sessionId}`,
      );
      return 'session' in res ? res.session : res;
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        const all = await this.listSessions();
        const found = all.find((s) => s.id === sessionId);
        if (!found) throw new ApiError('Sesión no encontrada', 404);
        return found;
      }
      throw err;
    }
  },

  async createSession(payload: CreateSessionPayload): Promise<ClassSession> {
    if (isDemoModeActive()) {
      const seed = buildDemoSessionsAndBookings();
      const existing = readDemoStore<ClassSession>(STORAGE_KEYS.demoSessions, seed.sessions);
      const created: ClassSession = {
        id: `sess-${Date.now()}`,
        venueId: payload.venueId,
        serviceId: payload.serviceId,
        groupId: payload.groupId || null,
        instructorId: payload.instructorId || null,
        title: payload.title.trim(),
        startsAt: payload.startsAt,
        endsAt: payload.endsAt,
        capacity: Number(payload.capacity),
        isCancelled: false,
        notes: payload.notes || null,
      };
      writeDemoStore(STORAGE_KEYS.demoSessions, [...existing, created]);
      return this.getSessionDetail(created.id);
    }

    const res = await apiFetch<ClassSession | { session: ClassSession }>('/bookings/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'session' in res ? res.session : res;
  },

  async getMonitorToday(params?: {
    date?: string;
    venueId?: string;
    instructorId?: string;
  }): Promise<ClassSession[]> {
    const loadDemo = async () => {
      const targetDate = params?.date || new Date().toISOString().slice(0, 10);
      const start = `${targetDate}T00:00:00.000`;
      const end = `${targetDate}T23:59:59.999`;
      return this.listSessions({
        from: start,
        to: end,
        venueId: params?.venueId,
        instructorId: params?.instructorId,
      });
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const qs = new URLSearchParams();
      if (params?.date) qs.set('date', params.date);
      if (params?.venueId && params.venueId !== 'ALL') qs.set('venueId', params.venueId);
      if (params?.instructorId && params.instructorId !== 'ALL') {
        qs.set('instructorId', params.instructorId);
      }
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await apiFetch<ClassSession[] | { sessions: ClassSession[] }>(
        `/bookings/monitor/today${query}`,
      );
      return Array.isArray(res) ? res : res.sessions || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async listMyBookings(): Promise<Booking[]> {
    const loadDemo = async () => {
      const sessions = await this.listSessions();
      const user = getStoredUser();
      const myClient = resolveDemoClientForUser(user);
      if (!myClient) return [];
      const result: Booking[] = [];
      for (const s of sessions) {
        for (const b of s.bookings || []) {
          if (b.clientId === myClient.id) {
            result.push({ ...b, session: s });
          }
        }
      }
      return result;
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<Booking[] | { bookings: Booking[] }>('/bookings/mine');
      return Array.isArray(res) ? res : res.bookings || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async createBooking(payload: CreateBookingPayload): Promise<Booking> {
    if (isDemoModeActive()) {
      const seed = buildDemoSessionsAndBookings();
      const sessions = readDemoStore<ClassSession>(STORAGE_KEYS.demoSessions, seed.sessions);
      const bookings = readDemoStore<Booking>(STORAGE_KEYS.demoBookings, seed.bookings);
      const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      const user = getStoredUser();

      const session = sessions.find((s) => s.id === payload.sessionId);
      if (!session) throw new ApiError('Sesión no encontrada', 404);

      const resolvedClientId =
        payload.clientId || resolveDemoClientForUser(user)?.id;
      if (!resolvedClientId) {
        throw new ApiError('No se pudo identificar el perfil de cliente.', 400);
      }

      const activeForSession = bookings.filter((b) => b.sessionId === session.id);
      const confirmedCount = activeForSession.filter(
        (b) => b.status === 'RESERVADA' || b.status === 'ASISTIDA' || b.status === 'NO_SHOW',
      ).length;
      const waitlistItems = activeForSession.filter((b) => b.status === 'LISTA_ESPERA');

      const hasSpot = confirmedCount < session.capacity;
      const nextStatus = hasSpot ? 'RESERVADA' : 'LISTA_ESPERA';
      const waitlistPosition = hasSpot
        ? null
        : waitlistItems.reduce((max, b) => Math.max(max, b.waitlistPosition || 0), 0) + 1;

      const existing = bookings.find(
        (b) => b.sessionId === session.id && b.clientId === resolvedClientId,
      );
      let saved: Booking;
      if (existing) {
        if (existing.status === 'RESERVADA' || existing.status === 'LISTA_ESPERA') {
          throw new ApiError('El cliente ya tiene una reserva activa en esta sesión.', 409);
        }
        saved = {
          ...existing,
          status: nextStatus,
          waitlistPosition,
          cancelledAt: null,
          membershipId: payload.membershipId ?? existing.membershipId ?? null,
        };
        writeDemoStore(
          STORAGE_KEYS.demoBookings,
          bookings.map((b) => (b.id === existing.id ? saved : b)),
        );
      } else {
        saved = {
          id: `bkg-${Date.now()}`,
          sessionId: session.id,
          clientId: resolvedClientId,
          membershipId: payload.membershipId || null,
          status: nextStatus,
          waitlistPosition,
          createdAt: new Date().toISOString(),
        };
        writeDemoStore(STORAGE_KEYS.demoBookings, [...bookings, saved]);
      }

      // Deduct 1 session if BONO_SESIONES and RESERVADA
      if (hasSpot && saved.membershipId) {
        const nextClients = clients.map((c) => {
          if (c.id !== resolvedClientId) return c;
          return {
            ...c,
            memberships: (c.memberships || []).map((m) => {
              if (m.id !== saved.membershipId || typeof m.remainingSessions !== 'number') {
                return m;
              }
              const rem = Math.max(0, m.remainingSessions - 1);
              return {
                ...m,
                remainingSessions: rem,
                status: rem === 0 ? ('AGOTADA' as MembershipStatus) : m.status,
              };
            }),
          };
        });
        writeDemoStore(STORAGE_KEYS.demoClients, nextClients);
      }

      return saved;
    }

    const res = await apiFetch<Booking | { booking: Booking }>('/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'booking' in res ? res.booking : res;
  },

  async cancelBooking(bookingId: string): Promise<CancelBookingResult> {
    if (isDemoModeActive()) {
      const seed = buildDemoSessionsAndBookings();
      const sessions = readDemoStore<ClassSession>(STORAGE_KEYS.demoSessions, seed.sessions);
      const bookings = readDemoStore<Booking>(STORAGE_KEYS.demoBookings, seed.bookings);
      const services = getDemoServicesState();
      const clients = enrichClientsDemo(
        readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS),
      );

      const target = bookings.find((b) => b.id === bookingId);
      if (!target) throw new ApiError('Reserva no encontrada', 404);
      const session = sessions.find((s) => s.id === target.sessionId);
      if (!session) throw new ApiError('Sesión no encontrada', 404);
      const service = services.find((s) => s.id === session.serviceId);

      const cancelHours = service?.cancellationHours ?? 24;
      const diffHours = (new Date(session.startsAt).getTime() - Date.now()) / 3600000;
      const policyStatus = diffHours >= cancelHours ? 'CANCELADA_A_TIEMPO' : 'CANCELADA_TARDIA';
      const wasConfirmed = target.status === 'RESERVADA';

      const nowIso = new Date().toISOString();
      let updatedBookings = bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: policyStatus as Booking['status'],
              waitlistPosition: null,
              cancelledAt: nowIso,
            }
          : b,
      );

      // Refund 1 bono session if CANCELADA_A_TIEMPO
      if (wasConfirmed && policyStatus === 'CANCELADA_A_TIEMPO' && target.membershipId) {
        const rawClients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
        writeDemoStore(
          STORAGE_KEYS.demoClients,
          rawClients.map((c) => {
            if (c.id !== target.clientId) return c;
            return {
              ...c,
              memberships: (c.memberships || []).map((m) =>
                m.id === target.membershipId && typeof m.remainingSessions === 'number'
                  ? { ...m, remainingSessions: m.remainingSessions + 1, status: 'ACTIVA' }
                  : m,
              ),
            };
          }),
        );
      }

      // FIFO Waitlist Promotion if a confirmed spot was freed
      let promotedBooking: Booking | null = null;
      let whatsappUrl: string | null = null;

      if (wasConfirmed) {
        const waitlist = updatedBookings
          .filter((b) => b.sessionId === session.id && b.status === 'LISTA_ESPERA')
          .sort((a, b) => {
            const posDiff = (a.waitlistPosition ?? 999) - (b.waitlistPosition ?? 999);
            if (posDiff !== 0) return posDiff;
            return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          });

        if (waitlist.length > 0) {
          const winner = waitlist[0];
          const remaining = waitlist.slice(1);
          updatedBookings = updatedBookings.map((b) => {
            if (b.id === winner.id) {
              promotedBooking = {
                ...b,
                status: 'RESERVADA',
                waitlistPosition: null,
                client: clients.find((c) => c.id === b.clientId),
              };
              return { ...b, status: 'RESERVADA', waitlistPosition: null };
            }
            const remIdx = remaining.findIndex((r) => r.id === b.id);
            if (remIdx >= 0) {
              return { ...b, waitlistPosition: remIdx + 1 };
            }
            return b;
          });

          const winnerClient = clients.find((c) => c.id === winner.clientId);
          const msg = `¡Buenas noticias ${winnerClient?.firstName || ''}! Se ha liberado una plaza en "${session.title}" y tu reserva ha sido confirmada automáticamente desde la lista de espera. ¡Te esperamos en ENTRENAR-T!`;
          whatsappUrl = buildWhatsAppLink(winnerClient?.phone, msg);

          const logs = readDemoStore<NotificationLog>(
            STORAGE_KEYS.demoNotifLogs,
            DEMO_NOTIFICATION_LOGS,
          );
          const promoLog: NotificationLog = {
            id: `nlog-promo-${Date.now()}`,
            serviceId: session.serviceId,
            recipientPhone: winnerClient?.phone || null,
            recipientEmail: winnerClient?.email || null,
            channel: 'WHATSAPP',
            trigger: 'WAITLIST_PROMOTED',
            bodyRendered: msg,
            status: 'QUEUED',
            createdAt: nowIso,
            whatsappUrl,
          };
          writeDemoStore(STORAGE_KEYS.demoNotifLogs, [promoLog, ...logs]);
        }
      }

      writeDemoStore(STORAGE_KEYS.demoBookings, updatedBookings);
      const finalCancelled = updatedBookings.find((b) => b.id === bookingId)!;
      return {
        booking: {
          ...finalCancelled,
          client: clients.find((c) => c.id === finalCancelled.clientId),
        },
        promotedBooking,
        whatsappUrl,
        policyResult: policyStatus,
      };
    }

    return apiFetch<CancelBookingResult>(`/bookings/${bookingId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async updateBookingAttendance(
    bookingId: string,
    payload: UpdateAttendancePayload,
  ): Promise<Booking> {
    if (isDemoModeActive()) {
      const seed = buildDemoSessionsAndBookings();
      const bookings = readDemoStore<Booking>(STORAGE_KEYS.demoBookings, seed.bookings);
      let updated: Booking | null = null;
      const nowIso = new Date().toISOString();
      const next = bookings.map((b) => {
        if (b.id !== bookingId) return b;
        updated = {
          ...b,
          status: payload.status,
          checkedInAt: payload.status === 'ASISTIDA' ? b.checkedInAt || nowIso : null,
          progressNote:
            payload.progressNote !== undefined ? payload.progressNote : b.progressNote,
          incidentNote:
            payload.incidentNote !== undefined ? payload.incidentNote : b.incidentNote,
        };
        return updated;
      });
      writeDemoStore(STORAGE_KEYS.demoBookings, next);
      if (!updated) throw new ApiError('Reserva no encontrada', 404);
      return updated;
    }

    const res = await apiFetch<Booking | { booking: Booking }>(
      `/bookings/${bookingId}/attendance`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
    return 'booking' in res ? res.booking : res;
  },

  // ============================================================================
  // FASE 4: CONTROL HORARIO INMUTABLE ITSS, CONVENIO, RRHH Y ALERTAS
  // ============================================================================

  async getTodayClockStatus(): Promise<TodayClockStatus> {
    const loadDemo = () => {
      const user = getStoredUser();
      const employees = readDemoStore<EmployeeSummary>(
        STORAGE_KEYS.demoEmployees,
        DEMO_EMPLOYEES,
      );
      const employee =
        employees.find((e) => user && e.userId === user.id) || employees[0];
      const seed = buildDemoTimeEntriesAndRectifications();
      const allEntries = readDemoStore<TimeEntry>(
        STORAGE_KEYS.demoTimeEntries,
        seed.entries,
      );
      const venues = getDemoVenuesState();
      const vMap = new Map(venues.map((v) => [v.id, v]));
      const todayStr = new Date().toISOString().slice(0, 10);
      const todayEntries = allEntries
        .filter((e) => e.employeeId === employee.id && e.workDate === todayStr)
        .sort(
          (a, b) =>
            new Date(a.serverTimestamp).getTime() - new Date(b.serverTimestamp).getTime(),
        )
        .map((e) => ({
          ...e,
          venue: e.venueId ? vMap.get(e.venueId) || null : null,
        }));

      const state = deriveClockState(todayEntries);
      return {
        employee,
        workDate: todayStr,
        state,
        workedMinutes: computeWorkedMinutesFromEntries(todayEntries),
        entries: todayEntries,
        allowedNextTypes: getAllowedNextClockTypes(state),
      };
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const raw = await apiFetch<TodayClockStatus>('/hr/time-entries/today');
      return {
        ...raw,
        allowedNextTypes:
          raw.allowedNextTypes && raw.allowedNextTypes.length > 0
            ? raw.allowedNextTypes
            : getAllowedNextClockTypes(raw.state),
      };
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async listTimeEntries(filters?: {
    employeeId?: string;
    from?: string;
    to?: string;
  }): Promise<TimeEntry[]> {
    const loadDemo = () => {
      const seed = buildDemoTimeEntriesAndRectifications();
      const entries = readDemoStore<TimeEntry>(STORAGE_KEYS.demoTimeEntries, seed.entries);
      const employees = readDemoStore<EmployeeSummary>(
        STORAGE_KEYS.demoEmployees,
        DEMO_EMPLOYEES,
      );
      const venues = getDemoVenuesState();
      const eMap = new Map(employees.map((e) => [e.id, e]));
      const vMap = new Map(venues.map((v) => [v.id, v]));
      return entries
        .filter((e) => {
          if (filters?.employeeId && filters.employeeId !== 'ALL' && e.employeeId !== filters.employeeId) {
            return false;
          }
          if (filters?.from && e.workDate < filters.from) return false;
          if (filters?.to && e.workDate > filters.to) return false;
          return true;
        })
        .map((e) => ({
          ...e,
          employee: eMap.get(e.employeeId),
          venue: e.venueId ? vMap.get(e.venueId) || null : null,
        }))
        .sort(
          (a, b) =>
            new Date(b.serverTimestamp).getTime() - new Date(a.serverTimestamp).getTime(),
        );
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const qs = new URLSearchParams();
      if (filters?.employeeId && filters.employeeId !== 'ALL') {
        qs.set('employeeId', filters.employeeId);
      }
      if (filters?.from) qs.set('from', filters.from);
      if (filters?.to) qs.set('to', filters.to);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await apiFetch<TimeEntry[] | { entries: TimeEntry[]; timeEntries?: TimeEntry[] }>(
        `/hr/time-entries${query}`,
      );
      return Array.isArray(res) ? res : res.entries || res.timeEntries || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async clockTimeEntry(payload: {
    entryType: TimeEntryType;
    method?: TimeEntryMethod;
    venueId?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    notes?: string | null;
  }): Promise<TimeEntry> {
    if (isDemoModeActive()) {
      const status = await this.getTodayClockStatus();
      if (!status.allowedNextTypes.includes(payload.entryType)) {
        throw new ApiError(
          `Transición no permitida desde el estado actual (${status.state}).`,
          400,
        );
      }
      const seed = buildDemoTimeEntriesAndRectifications();
      const all = readDemoStore<TimeEntry>(STORAGE_KEYS.demoTimeEntries, seed.entries);
      const lastEntry = all[all.length - 1];
      const prevHash = lastEntry?.integrityHash || null;
      const nowIso = new Date().toISOString();
      const workDate = nowIso.slice(0, 10);
      const created: TimeEntry = {
        id: `te-${Date.now()}`,
        employeeId: status.employee.id,
        venueId: payload.venueId || status.employee.primaryVenueId || null,
        serverTimestamp: nowIso,
        workDate,
        entryType: payload.entryType,
        method: payload.method || 'WEB_PORTAL',
        ipAddress: '127.0.0.1',
        latitude: payload.latitude ?? null,
        longitude: payload.longitude ?? null,
        notes: payload.notes ?? null,
        prevEntryHash: prevHash,
        integrityHash: deterministicHexHash(
          `${prevHash || 'GENESIS'}|${status.employee.id}|${nowIso}|${payload.entryType}`,
        ),
        createdAt: nowIso,
      };
      writeDemoStore(STORAGE_KEYS.demoTimeEntries, [...all, created]);
      return created;
    }

    const res = await apiFetch<TimeEntry | { entry: TimeEntry }>('/hr/time-entries/clock', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'entry' in res ? res.entry : res;
  },

  async listRectifications(): Promise<TimeEntryRectification[]> {
    const loadDemo = () => {
      const seed = buildDemoTimeEntriesAndRectifications();
      const rects = readDemoStore<TimeEntryRectification>(
        STORAGE_KEYS.demoRectifications,
        seed.rectifications,
      );
      const entries = readDemoStore<TimeEntry>(STORAGE_KEYS.demoTimeEntries, seed.entries);
      const employees = readDemoStore<EmployeeSummary>(
        STORAGE_KEYS.demoEmployees,
        DEMO_EMPLOYEES,
      );
      const entryMap = new Map(entries.map((e) => [e.id, e]));
      const empMap = new Map(employees.map((e) => [e.id, e]));
      return rects.map((r) => ({
        ...r,
        originalEntry: entryMap.get(r.originalEntryId),
        employee: empMap.get(r.employeeId),
      }));
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<
        TimeEntryRectification[] | { rectifications: TimeEntryRectification[] }
      >('/hr/rectifications');
      return Array.isArray(res) ? res : res.rectifications || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async requestRectification(payload: {
    originalEntryId: string;
    requestedTimestamp: string;
    requestedEntryType: TimeEntryType;
    reason: string;
  }): Promise<TimeEntryRectification> {
    if (isDemoModeActive()) {
      const seed = buildDemoTimeEntriesAndRectifications();
      const entries = readDemoStore<TimeEntry>(STORAGE_KEYS.demoTimeEntries, seed.entries);
      const orig = entries.find((e) => e.id === payload.originalEntryId);
      if (!orig) throw new ApiError('Fichaje original no encontrado', 404);
      const user = getStoredUser();
      const rects = readDemoStore<TimeEntryRectification>(
        STORAGE_KEYS.demoRectifications,
        seed.rectifications,
      );
      const nowIso = new Date().toISOString();
      const created: TimeEntryRectification = {
        id: `rect-${Date.now()}`,
        originalEntryId: orig.id,
        employeeId: orig.employeeId,
        requestedTimestamp: payload.requestedTimestamp,
        requestedEntryType: payload.requestedEntryType,
        reason: payload.reason.trim(),
        status: 'PENDING',
        requestedByUserId: user?.id || 'demo-user-trabajador',
        integrityHash: deterministicHexHash(
          `RECT|${orig.id}|${payload.requestedTimestamp}|${payload.reason}|${nowIso}`,
        ),
        createdAt: nowIso,
      };
      writeDemoStore(STORAGE_KEYS.demoRectifications, [created, ...rects]);
      return created;
    }

    const res = await apiFetch<
      TimeEntryRectification | { rectification: TimeEntryRectification }
    >('/hr/rectifications', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'rectification' in res ? res.rectification : res;
  },

  async reviewRectification(
    id: string,
    payload: { status: 'APPROVED' | 'REJECTED'; reviewNotes?: string },
  ): Promise<TimeEntryRectification> {
    if (isDemoModeActive()) {
      const seed = buildDemoTimeEntriesAndRectifications();
      const rects = readDemoStore<TimeEntryRectification>(
        STORAGE_KEYS.demoRectifications,
        seed.rectifications,
      );
      const user = getStoredUser();
      let updated: TimeEntryRectification | null = null;
      const next = rects.map((r) => {
        if (r.id !== id) return r;
        updated = {
          ...r,
          status: payload.status as RectificationStatus,
          reviewedByUserId: user?.id || 'demo-user-super-admin',
          reviewedAt: new Date().toISOString(),
          reviewNotes: payload.reviewNotes || null,
        };
        return updated;
      });
      writeDemoStore(STORAGE_KEYS.demoRectifications, next);
      if (!updated) throw new ApiError('Rectificación no encontrada', 404);
      return updated;
    }

    const res = await apiFetch<
      TimeEntryRectification | { rectification: TimeEntryRectification }
    >(`/hr/rectifications/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return 'rectification' in res ? res.rectification : res;
  },

  async getAgreement(): Promise<CollectiveAgreement> {
    const loadDemo = () => {
      const raw = localStorage.getItem(STORAGE_KEYS.demoAgreement);
      if (raw) {
        try {
          return JSON.parse(raw) as CollectiveAgreement;
        } catch {
          // fallback
        }
      }
      localStorage.setItem(STORAGE_KEYS.demoAgreement, JSON.stringify(DEMO_AGREEMENT));
      return DEMO_AGREEMENT;
    };
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<CollectiveAgreement | { agreement: CollectiveAgreement }>(
        '/hr/agreement',
      );
      return 'agreement' in res ? res.agreement : res;
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async listHolidays(): Promise<PublicHoliday[]> {
    const loadDemo = () =>
      readDemoStore<PublicHoliday>(STORAGE_KEYS.demoHolidays, DEMO_HOLIDAYS_2026);
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<PublicHoliday[] | { holidays: PublicHoliday[] }>(
        '/hr/holidays',
      );
      return Array.isArray(res) ? res : res.holidays || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async createHoliday(payload: {
    date: string;
    name: string;
    scope: HolidayScope;
    city?: string | null;
  }): Promise<PublicHoliday> {
    if (isDemoModeActive()) {
      const list = readDemoStore<PublicHoliday>(
        STORAGE_KEYS.demoHolidays,
        DEMO_HOLIDAYS_2026,
      );
      const created: PublicHoliday = {
        id: `hol-${Date.now()}`,
        agreementId: 'agr-2026',
        date: payload.date,
        name: payload.name.trim(),
        scope: payload.scope,
        city: payload.city || null,
        year: Number(payload.date.slice(0, 4)) || 2026,
      };
      writeDemoStore(STORAGE_KEYS.demoHolidays, [...list, created]);
      return created;
    }
    const res = await apiFetch<PublicHoliday | { holiday: PublicHoliday }>('/hr/holidays', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'holiday' in res ? res.holiday : res;
  },

  async deleteHoliday(id: string): Promise<void> {
    if (isDemoModeActive()) {
      const list = readDemoStore<PublicHoliday>(
        STORAGE_KEYS.demoHolidays,
        DEMO_HOLIDAYS_2026,
      );
      writeDemoStore(
        STORAGE_KEYS.demoHolidays,
        list.filter((h) => h.id !== id),
      );
      return;
    }
    await apiFetch<void>(`/hr/holidays/${id}`, { method: 'DELETE' });
  },

  async listEmployees(): Promise<EmployeeSummary[]> {
    const loadDemo = () => {
      const emps = readDemoStore<EmployeeSummary>(
        STORAGE_KEYS.demoEmployees,
        DEMO_EMPLOYEES,
      );
      const vars = readDemoStore<EmploymentVariation>(
        STORAGE_KEYS.demoVariations,
        DEMO_VARIATIONS,
      );
      const venues = getDemoVenuesState();
      const vMap = new Map(venues.map((v) => [v.id, v]));
      return emps.map((e) => ({
        ...e,
        primaryVenue: e.primaryVenueId ? vMap.get(e.primaryVenueId) || null : null,
        variations: vars.filter((v) => v.employeeId === e.id),
      }));
    };
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<EmployeeSummary[] | { employees: EmployeeSummary[] }>(
        '/hr/employees',
      );
      return Array.isArray(res) ? res : res.employees || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async createEmploymentVariation(
    employeeId: string,
    payload: {
      variationType: string;
      effectiveDate: string;
      weeklyHours?: number;
      contractType?: string;
      reason?: string;
    },
  ): Promise<EmploymentVariation> {
    if (isDemoModeActive()) {
      const emps = readDemoStore<EmployeeSummary>(
        STORAGE_KEYS.demoEmployees,
        DEMO_EMPLOYEES,
      );
      const target = emps.find((e) => e.id === employeeId);
      if (!target) throw new ApiError('Empleado no encontrado', 404);
      const vars = readDemoStore<EmploymentVariation>(
        STORAGE_KEYS.demoVariations,
        DEMO_VARIATIONS,
      );
      const created: EmploymentVariation = {
        id: `var-${Date.now()}`,
        employeeId,
        variationType: payload.variationType,
        effectiveDate: payload.effectiveDate,
        previousValueJson: {
          weeklyHours: target.weeklyHours,
          contractType: target.contractType,
        },
        newValueJson: {
          weeklyHours: payload.weeklyHours ?? target.weeklyHours,
          contractType: payload.contractType || target.contractType,
        },
        reason: payload.reason || null,
        createdAt: new Date().toISOString(),
      };
      writeDemoStore(STORAGE_KEYS.demoVariations, [created, ...vars]);
      writeDemoStore(
        STORAGE_KEYS.demoEmployees,
        emps.map((e) =>
          e.id === employeeId
            ? {
                ...e,
                weeklyHours: payload.weeklyHours ?? e.weeklyHours,
                contractType: payload.contractType || e.contractType,
              }
            : e,
        ),
      );
      return created;
    }

    const res = await apiFetch<EmploymentVariation | { variation: EmploymentVariation }>(
      `/hr/employees/${employeeId}/variations`,
      {
        method: 'POST',
        body: JSON.stringify({
          variationType: payload.variationType,
          effectiveDate: payload.effectiveDate,
          newWeeklyHours: payload.weeklyHours ?? 38.5,
          newContractType: payload.contractType,
          reason: payload.reason,
        }),
      },
    );
    return 'variation' in res ? res.variation : res;
  },

  async listLeaves(): Promise<LeaveRequest[]> {
    const loadDemo = () => {
      const leaves = readDemoStore<LeaveRequest>(
        STORAGE_KEYS.demoLeaves,
        DEMO_LEAVE_REQUESTS,
      );
      const emps = readDemoStore<EmployeeSummary>(
        STORAGE_KEYS.demoEmployees,
        DEMO_EMPLOYEES,
      );
      const eMap = new Map(emps.map((e) => [e.id, e]));
      return leaves.map((l) => ({ ...l, employee: eMap.get(l.employeeId) }));
    };
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<LeaveRequest[] | { leaves: LeaveRequest[] }>('/hr/leaves');
      return Array.isArray(res) ? res : res.leaves || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async getLeaveBalance(): Promise<LeaveBalanceItem[]> {
    const loadDemo = async () => {
      const [agreement, leaves] = await Promise.all([this.getAgreement(), this.listLeaves()]);
      const user = getStoredUser();
      const emps = readDemoStore<EmployeeSummary>(
        STORAGE_KEYS.demoEmployees,
        DEMO_EMPLOYEES,
      );
      const emp = emps.find((e) => user && e.userId === user.id) || emps[0];
      const limits = agreement.rulesJson?.paidLeaveLimits || {
        VACACIONES: agreement.annualVacationDays,
        ASUNTOS_PROPIOS: agreement.personalDays,
        HOSPITALIZACION: 5,
        DEFUNCION: 3,
        CONCILIACION_FAMILIAR: 4,
      };
      const types: LeaveType[] = [
        'VACACIONES',
        'ASUNTOS_PROPIOS',
        'HOSPITALIZACION',
        'DEFUNCION',
        'CONCILIACION_FAMILIAR',
      ];
      return types.map((type) => {
        const maxAllowedDays = limits[type] ?? 0;
        const empLeaves = leaves.filter((l) => l.employeeId === emp.id && l.type === type);
        const usedDays = empLeaves
          .filter((l) => l.status === 'APPROVED')
          .reduce((acc, l) => acc + Number(l.totalDays), 0);
        const pendingDays = empLeaves
          .filter((l) => l.status === 'PENDING')
          .reduce((acc, l) => acc + Number(l.totalDays), 0);
        return {
          type,
          label: LEAVE_TYPE_LABELS[type],
          maxAllowedDays,
          usedDays,
          pendingDays,
          remainingDays: Math.max(0, maxAllowedDays - usedDays),
        };
      });
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<
        LeaveBalanceItem[] | { balance?: LeaveBalanceItem[]; balances?: LeaveBalanceItem[] }
      >('/hr/leaves/balance');
      const arr = Array.isArray(res) ? res : res.balances || res.balance || [];
      return arr.map((b) => ({
        ...b,
        label: b.label || LEAVE_TYPE_LABELS[b.type] || b.type,
      }));
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async createLeaveRequest(payload: {
    type: LeaveType;
    startDate: string;
    endDate: string;
    reason?: string;
    justificationFileUrl?: string | null;
  }): Promise<LeaveRequest> {
    if (isDemoModeActive()) {
      const [agreement, holidays, leaves] = await Promise.all([
        this.getAgreement(),
        this.listHolidays(),
        this.listLeaves(),
      ]);
      const user = getStoredUser();
      const emps = readDemoStore<EmployeeSummary>(
        STORAGE_KEYS.demoEmployees,
        DEMO_EMPLOYEES,
      );
      const emp = emps.find((e) => user && e.userId === user.id) || emps[0];
      const totalDays = countWorkingDaysExcludingHolidays(
        payload.startDate,
        payload.endDate,
        holidays.map((h) => h.date),
      );
      const limits = agreement.rulesJson?.paidLeaveLimits || {};
      const maxAllowed = limits[payload.type] ?? 30;
      const usedBefore = leaves
        .filter((l) => l.employeeId === emp.id && l.type === payload.type && l.status === 'APPROVED')
        .reduce((acc, l) => acc + Number(l.totalDays), 0);
      const remainingAfter = maxAllowed - usedBefore - totalDays;
      const warnings =
        remainingAfter < 0
          ? [`Supera el límite del convenio (${maxAllowed} días) para ${LEAVE_TYPE_LABELS[payload.type]}.`]
          : [];

      const created: LeaveRequest = {
        id: `leave-${Date.now()}`,
        employeeId: emp.id,
        type: payload.type,
        status: 'PENDING',
        startDate: payload.startDate,
        endDate: payload.endDate,
        totalDays,
        reason: payload.reason || null,
        justificationFileUrl: payload.justificationFileUrl || null,
        agreementValidationSnapshot: {
          valid: remainingAfter >= 0,
          maxAllowedDays: maxAllowed,
          usedDaysBefore: usedBefore,
          remainingDaysAfter: remainingAfter,
          warnings,
        },
        createdAt: new Date().toISOString(),
      };
      const raw = readDemoStore<LeaveRequest>(STORAGE_KEYS.demoLeaves, DEMO_LEAVE_REQUESTS);
      writeDemoStore(STORAGE_KEYS.demoLeaves, [created, ...raw]);
      return created;
    }

    const res = await apiFetch<LeaveRequest | { leave: LeaveRequest }>('/hr/leaves', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'leave' in res ? res.leave : res;
  },

  async reviewLeaveRequest(
    id: string,
    payload: { status: LeaveStatus; reviewNotes?: string },
  ): Promise<LeaveRequest> {
    if (isDemoModeActive()) {
      const raw = readDemoStore<LeaveRequest>(STORAGE_KEYS.demoLeaves, DEMO_LEAVE_REQUESTS);
      let updated: LeaveRequest | null = null;
      const next = raw.map((l) => {
        if (l.id !== id) return l;
        updated = {
          ...l,
          status: payload.status,
          reviewedAt: new Date().toISOString(),
          reviewNotes: payload.reviewNotes || null,
        };
        return updated;
      });
      writeDemoStore(STORAGE_KEYS.demoLeaves, next);
      if (!updated) throw new ApiError('Solicitud no encontrada', 404);
      return updated;
    }

    const res = await apiFetch<LeaveRequest | { leave: LeaveRequest }>(
      `/hr/leaves/${id}/review`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
    return 'leave' in res ? res.leave : res;
  },

  async listHrDocuments(): Promise<HRDocument[]> {
    const loadDemo = () => {
      const docs = readDemoStore<HRDocument>(STORAGE_KEYS.demoHrDocs, DEMO_HR_DOCUMENTS);
      const emps = readDemoStore<EmployeeSummary>(
        STORAGE_KEYS.demoEmployees,
        DEMO_EMPLOYEES,
      );
      const eMap = new Map(emps.map((e) => [e.id, e]));
      return docs.map((d) => ({ ...d, employee: eMap.get(d.employeeId) }));
    };
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<HRDocument[] | { documents: HRDocument[] }>('/hr/documents');
      return Array.isArray(res) ? res : res.documents || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async createHrDocument(payload: {
    employeeId: string;
    title: string;
    category: string;
    fileUrl?: string | null;
    expiresAt?: string | null;
    isMandatory?: boolean;
    notes?: string | null;
  }): Promise<HRDocument> {
    if (isDemoModeActive()) {
      const docs = readDemoStore<HRDocument>(STORAGE_KEYS.demoHrDocs, DEMO_HR_DOCUMENTS);
      const created: HRDocument = {
        id: `hrdoc-${Date.now()}`,
        employeeId: payload.employeeId,
        title: payload.title.trim(),
        category: payload.category,
        fileUrl: payload.fileUrl || null,
        expiresAt: payload.expiresAt || null,
        status: 'PENDIENTE',
        isMandatory: Boolean(payload.isMandatory),
        notes: payload.notes || null,
        createdAt: new Date().toISOString(),
      };
      writeDemoStore(STORAGE_KEYS.demoHrDocs, [created, ...docs]);
      return created;
    }

    const res = await apiFetch<HRDocument | { document: HRDocument }>('/hr/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'document' in res ? res.document : res;
  },

  async signHrDocument(
    id: string,
    payload: { signatureDataUrl?: string; status?: DocumentStatus },
  ): Promise<HRDocument> {
    if (isDemoModeActive()) {
      const docs = readDemoStore<HRDocument>(STORAGE_KEYS.demoHrDocs, DEMO_HR_DOCUMENTS);
      let updated: HRDocument | null = null;
      const nowIso = new Date().toISOString();
      const next = docs.map((d) => {
        if (d.id !== id) return d;
        updated = {
          ...d,
          signatureDataUrl: payload.signatureDataUrl ?? d.signatureDataUrl,
          signedAt: payload.signatureDataUrl ? nowIso : d.signedAt,
          status: payload.status || (payload.signatureDataUrl ? 'FIRMADO' : d.status),
          verifiedAt: payload.status === 'VERIFICADO' ? nowIso : d.verifiedAt,
        };
        return updated;
      });
      writeDemoStore(STORAGE_KEYS.demoHrDocs, next);
      if (!updated) throw new ApiError('Documento no encontrado', 404);
      return updated;
    }

    const res = await apiFetch<HRDocument | { document: HRDocument }>(
      `/hr/documents/${id}/sign`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          ...(payload.signatureDataUrl ? { signatureDataUrl: payload.signatureDataUrl } : {}),
          ...(payload.status === 'VERIFICADO' ? { verify: true } : {}),
        }),
      },
    );
    return 'document' in res ? res.document : res;
  },

  async listHrAlerts(): Promise<HRAlert[]> {
    const loadDemo = () => {
      const alerts = readDemoStore<HRAlert>(STORAGE_KEYS.demoHrAlerts, DEMO_HR_ALERTS);
      const emps = readDemoStore<EmployeeSummary>(
        STORAGE_KEYS.demoEmployees,
        DEMO_EMPLOYEES,
      );
      const eMap = new Map(emps.map((e) => [e.id, e]));
      return alerts.map((a) => ({
        ...a,
        employee: a.employeeId ? eMap.get(a.employeeId) || null : null,
      }));
    };
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<HRAlert[] | { alerts: HRAlert[] }>('/hr/alerts');
      return Array.isArray(res) ? res : res.alerts || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async createHrAlert(payload: {
    employeeId?: string | null;
    type: HRAlertType;
    severity: HRAlertSeverity;
    title: string;
    description: string;
  }): Promise<HRAlert> {
    if (isDemoModeActive()) {
      const alerts = readDemoStore<HRAlert>(STORAGE_KEYS.demoHrAlerts, DEMO_HR_ALERTS);
      const created: HRAlert = {
        id: `hralert-${Date.now()}`,
        employeeId: payload.employeeId || null,
        type: payload.type,
        severity: payload.severity,
        title: payload.title.trim(),
        description: payload.description.trim(),
        isResolved: false,
        createdAt: new Date().toISOString(),
      };
      writeDemoStore(STORAGE_KEYS.demoHrAlerts, [created, ...alerts]);
      return created;
    }

    const res = await apiFetch<HRAlert | { alert: HRAlert }>('/hr/alerts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'alert' in res ? res.alert : res;
  },

  async scanHrAlerts(): Promise<{ createdCount: number; alerts: HRAlert[] }> {
    if (isDemoModeActive()) {
      const docs = readDemoStore<HRDocument>(STORAGE_KEYS.demoHrDocs, DEMO_HR_DOCUMENTS);
      const existing = readDemoStore<HRAlert>(STORAGE_KEYS.demoHrAlerts, DEMO_HR_ALERTS);
      const now = Date.now();
      const created: HRAlert[] = [];

      for (const doc of docs) {
        if (!doc.expiresAt) continue;
        const diffDays = (new Date(doc.expiresAt).getTime() - now) / 86400000;
        if (diffDays <= 30) {
          const alertType: HRAlertType =
            doc.category === 'SEX_OFFENDER_CERT'
              ? diffDays < 0
                ? 'SEX_OFFENDER_CERT_EXPIRED'
                : 'SEX_OFFENDER_CERT_EXPIRING'
              : diffDays < 0
                ? 'LIFEGUARD_LICENSE_EXPIRED'
                : 'LIFEGUARD_LICENSE_EXPIRING';

          const already = existing.some(
            (a) => a.employeeId === doc.employeeId && a.type === alertType && !a.isResolved,
          );
          if (!already) {
            created.push({
              id: `hralert-scan-${Date.now()}-${created.length}`,
              employeeId: doc.employeeId,
              type: alertType,
              severity: diffDays <= 15 ? 'CRITICAL' : 'WARNING',
              title: `Revisión automática: ${doc.title}`,
              description: `Caducidad detectada (${doc.expiresAt}).`,
              dueDate: doc.expiresAt,
              isResolved: false,
              createdAt: new Date().toISOString(),
            });
          }
        }
      }

      const next = [...created, ...existing];
      writeDemoStore(STORAGE_KEYS.demoHrAlerts, next);
      return { createdCount: created.length, alerts: next };
    }

    return apiFetch<{ createdCount: number; alerts: HRAlert[] }>('/hr/alerts/scan', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async resolveHrAlert(id: string): Promise<HRAlert> {
    if (isDemoModeActive()) {
      const existing = readDemoStore<HRAlert>(STORAGE_KEYS.demoHrAlerts, DEMO_HR_ALERTS);
      let updated: HRAlert | null = null;
      const next = existing.map((a) => {
        if (a.id !== id) return a;
        updated = { ...a, isResolved: true, resolvedAt: new Date().toISOString() };
        return updated;
      });
      writeDemoStore(STORAGE_KEYS.demoHrAlerts, next);
      if (!updated) throw new ApiError('Alerta no encontrada', 404);
      return updated;
    }

    const res = await apiFetch<HRAlert | { alert: HRAlert }>(`/hr/alerts/${id}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
    return 'alert' in res ? res.alert : res;
  },

  async getInspectionRecords(filters?: {
    employeeId?: string;
    from?: string;
    to?: string;
    venueId?: string;
  }): Promise<ItssInspectionRecords> {
    const loadDemo = async () => {
      const [employees, entries, rectifications] = await Promise.all([
        this.listEmployees(),
        this.listTimeEntries({
          employeeId: filters?.employeeId,
          from: filters?.from,
          to: filters?.to,
        }),
        this.listRectifications(),
      ]);
      const filteredEntries = entries.filter(
        (e) => !filters?.venueId || filters.venueId === 'ALL' || e.venueId === filters.venueId,
      );
      const filteredRects = rectifications.filter(
        (r) =>
          !filters?.employeeId ||
          filters.employeeId === 'ALL' ||
          r.employeeId === filters.employeeId,
      );

      let totalMinutes = 0;
      const byEmpDay = new Map<string, TimeEntry[]>();
      for (const e of filteredEntries) {
        const key = `${e.employeeId}|${e.workDate}`;
        const arr = byEmpDay.get(key) || [];
        arr.push(e);
        byEmpDay.set(key, arr);
      }
      for (const dayEntries of byEmpDay.values()) {
        totalMinutes += computeWorkedMinutesFromEntries(dayEntries);
      }

      const auditLogs: ItssAuditLogItem[] = [
        ...filteredRects.map((r) => ({
          id: `aud-rect-${r.id}`,
          actorUserId: r.requestedByUserId,
          actorRole: 'TRABAJADOR',
          action: 'TIME_ENTRY_RECTIFICATION_REQUEST',
          entityType: 'TimeEntryRectification',
          entityId: r.id,
          afterData: { status: r.status, reason: r.reason },
          ipAddress: '127.0.0.1',
          createdAt: r.createdAt,
        })),
      ];

      return {
        employees,
        timeEntries: filteredEntries,
        rectifications: filteredRects,
        auditLogs,
        chainVerification: {
          valid: true,
          totalChecked: filteredEntries.length,
          brokenIds: [],
        },
        totals: {
          totalEntries: filteredEntries.length,
          totalWorkedHours: totalMinutes / 60,
          pendingRectifications: filteredRects.filter((r) => r.status === 'PENDING').length,
        },
      };
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const qs = new URLSearchParams();
      if (filters?.employeeId && filters.employeeId !== 'ALL') {
        qs.set('employeeId', filters.employeeId);
      }
      if (filters?.from) qs.set('from', filters.from);
      if (filters?.to) qs.set('to', filters.to);
      if (filters?.venueId && filters.venueId !== 'ALL') qs.set('venueId', filters.venueId);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const [records, audit] = await Promise.all([
        apiFetch<ItssInspectionRecords>(`/hr/inspection/records${query}`),
        apiFetch<{ auditLogs?: ItssAuditLogItem[] }>(`/hr/inspection/audit-trail${query}`).catch(
          () => ({ auditLogs: [] }),
        ),
      ]);
      const rawTotals = (records.totals || {}) as {
        totalEntries?: number;
        entriesCount?: number;
        totalWorkedHours?: number;
        totalWorkedMinutes?: number;
        pendingRectifications?: number;
      };
      const timeEntries = records.timeEntries || [];
      const rectifications = records.rectifications || [];
      return {
        ...records,
        employees: records.employees || [],
        timeEntries,
        rectifications,
        chainVerification: records.chainVerification || {
          valid: true,
          totalChecked: timeEntries.length,
          brokenIds: [],
        },
        totals: {
          totalEntries: rawTotals.totalEntries ?? rawTotals.entriesCount ?? timeEntries.length,
          totalWorkedHours:
            rawTotals.totalWorkedHours ?? Number(rawTotals.totalWorkedMinutes ?? 0) / 60,
          pendingRectifications:
            rawTotals.pendingRectifications ??
            rectifications.filter((r) => r.status === 'PENDING').length,
        },
        auditLogs: records.auditLogs || audit.auditLogs || [],
      };
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  // ============================================================================
  // FASE 5: FACTURACIÓN VERI*FACTU, COBROS, SEPA, GASTOS Y ANALÍTICA EJECUTIVA
  // ============================================================================

  async listInvoiceSeries(): Promise<InvoiceSeries[]> {
    const loadDemo = () =>
      readDemoStore<InvoiceSeries>(STORAGE_KEYS.demoInvoiceSeries, DEMO_INVOICE_SERIES);
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<InvoiceSeries[] | { series: InvoiceSeries[] }>('/billing/series');
      return Array.isArray(res) ? res : res.series || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async listInvoices(filters?: {
    venueId?: string;
    invoiceType?: InvoiceType | 'ALL';
    search?: string;
  }): Promise<Invoice[]> {
    const loadDemo = () => {
      const invoices = readDemoStore<Invoice>(STORAGE_KEYS.demoInvoices, DEMO_INVOICES);
      const series = readDemoStore<InvoiceSeries>(
        STORAGE_KEYS.demoInvoiceSeries,
        DEMO_INVOICE_SERIES,
      );
      const venues = getDemoVenuesState();
      const sMap = new Map(series.map((s) => [s.id, s]));
      const vMap = new Map(venues.map((v) => [v.id, v]));
      const user = getStoredUser();
      const myDemoClient = user?.role === 'CLIENTE' ? resolveDemoClientForUser(user) : undefined;

      return invoices
        .map((inv) => ({
          ...inv,
          series: sMap.get(inv.seriesId) || inv.series,
          venue: inv.venueId ? vMap.get(inv.venueId) || inv.venue : null,
        }))
        .filter((inv) => {
          if (user?.role === 'CLIENTE') {
            if (!myDemoClient || inv.clientId !== myDemoClient.id) return false;
          }
          if (filters?.venueId && filters.venueId !== 'ALL' && inv.venueId !== filters.venueId) {
            return false;
          }
          if (
            filters?.invoiceType &&
            filters.invoiceType !== 'ALL' &&
            inv.invoiceType !== filters.invoiceType
          ) {
            return false;
          }
          if (filters?.search?.trim()) {
            const q = filters.search.trim().toLowerCase();
            const hay = `${inv.invoiceNumber} ${inv.recipientName} ${inv.recipientNif || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .sort((a, b) => new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime());
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const qs = new URLSearchParams();
      if (filters?.venueId && filters.venueId !== 'ALL') qs.set('venueId', filters.venueId);
      if (filters?.invoiceType && filters.invoiceType !== 'ALL') {
        qs.set('invoiceType', filters.invoiceType);
      }
      if (filters?.search?.trim()) qs.set('search', filters.search.trim());
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await apiFetch<Invoice[] | { invoices: Invoice[] }>(
        `/billing/invoices${query}`,
      );
      return Array.isArray(res) ? res : res.invoices || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async createInvoice(payload: {
    invoiceType: InvoiceType;
    clientId?: string | null;
    venueId?: string | null;
    recipientName: string;
    recipientNif?: string | null;
    recipientAddress?: string | null;
    dueDate?: string | null;
    notes?: string | null;
    lines: Array<{
      serviceId?: string | null;
      description: string;
      quantity: number;
      unitPrice: number;
      discountPercent?: number;
      taxRate: number;
    }>;
  }): Promise<Invoice> {
    if (isDemoModeActive()) {
      const seriesList = readDemoStore<InvoiceSeries>(
        STORAGE_KEYS.demoInvoiceSeries,
        DEMO_INVOICE_SERIES,
      );
      const invoices = readDemoStore<Invoice>(STORAGE_KEYS.demoInvoices, DEMO_INVOICES);
      const logs = readDemoStore<FiscalEventLog>(
        STORAGE_KEYS.demoFiscalLogs,
        DEMO_FISCAL_LOGS,
      );
      const targetSeries =
        seriesList.find((s) => s.invoiceType === payload.invoiceType) || seriesList[0];
      const seq = targetSeries.nextSequence;
      const invoiceNumber = `${targetSeries.prefix}${String(seq).padStart(4, '0')}`;
      const nowIso = new Date().toISOString();

      let subtotal = 0;
      let taxTotal = 0;
      const computedLines = payload.lines.map((l, idx) => {
        const disc = Number(l.discountPercent || 0);
        const lineSub = Number(
          (Number(l.quantity) * Number(l.unitPrice) * (1 - disc / 100)).toFixed(2),
        );
        const lineTax = Number(((lineSub * Number(l.taxRate)) / 100).toFixed(2));
        const lineTot = Number((lineSub + lineTax).toFixed(2));
        subtotal += lineSub;
        taxTotal += lineTax;
        return {
          id: `invl-${Date.now()}-${idx}`,
          invoiceId: '',
          lineOrder: idx + 1,
          serviceId: l.serviceId || null,
          description: l.description,
          quantity: Number(l.quantity),
          unitPrice: Number(l.unitPrice),
          discountPercent: disc,
          taxRate: Number(l.taxRate),
          subtotal: lineSub,
          taxAmount: lineTax,
          totalAmount: lineTot,
        };
      });

      subtotal = Number(subtotal.toFixed(2));
      taxTotal = Number(taxTotal.toFixed(2));
      const totalAmount = Number((subtotal + taxTotal).toFixed(2));

      const fiscalInvoices = invoices.filter((i) => i.invoiceType !== 'PRESUPUESTO');
      const prevHash =
        payload.invoiceType === 'PRESUPUESTO'
          ? null
          : fiscalInvoices[fiscalInvoices.length - 1]?.verifactuHash || null;
      const hash = deterministicHexHash(`${prevHash || 'GENESIS'}|${invoiceNumber}|${totalAmount}|${nowIso}`);
      const id = `inv-${Date.now()}`;
      const dateEs = nowIso.slice(0, 10).split('-').reverse().join('-');

      const created: Invoice = {
        id,
        seriesId: targetSeries.id,
        sequenceNumber: seq,
        invoiceNumber,
        invoiceType: payload.invoiceType,
        status: payload.invoiceType === 'PRESUPUESTO' ? 'DRAFT' : 'ISSUED',
        clientId: payload.clientId || null,
        venueId: payload.venueId || null,
        issueDate: nowIso,
        dueDate: payload.dueDate || null,
        issuerName: 'ENTRENAR-T Gestión Deportiva S.L.',
        issuerNif: 'B44000000',
        issuerAddress: 'C/ Joaquín Arnau 12, 44001 Teruel',
        recipientName: payload.recipientName,
        recipientNif: payload.recipientNif || null,
        recipientAddress: payload.recipientAddress || null,
        subtotal,
        taxTotal,
        totalAmount,
        currency: 'EUR',
        notes: payload.notes || null,
        verifactuPrevHash: prevHash,
        verifactuHash: hash,
        verifactuTimestamp: nowIso,
        verifactuQrPayload:
          payload.invoiceType === 'PRESUPUESTO'
            ? `PRESUPUESTO-NO-FISCAL:${invoiceNumber}`
            : `https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?nif=B44000000&numserie=${invoiceNumber}&fecha=${dateEs}&importe=${totalAmount.toFixed(2)}`,
        verifactuStatus: payload.invoiceType === 'PRESUPUESTO' ? 'QUOTE_ONLY' : 'PENDING_AEAT',
        lines: computedLines.map((l) => ({ ...l, invoiceId: id })),
      };

      writeDemoStore(
        STORAGE_KEYS.demoInvoiceSeries,
        seriesList.map((s) =>
          s.id === targetSeries.id ? { ...s, nextSequence: s.nextSequence + 1 } : s,
        ),
      );
      writeDemoStore(STORAGE_KEYS.demoInvoices, [...invoices, created]);
      writeDemoStore(STORAGE_KEYS.demoFiscalLogs, [
        ...logs,
        {
          id: `flog-${Date.now()}`,
          invoiceId: id,
          eventType: payload.invoiceType === 'PRESUPUESTO' ? 'QUOTE_CREATED' : 'INVOICE_ISSUED',
          eventPayload: { invoiceNumber, totalAmount },
          prevEventHash: logs[logs.length - 1]?.eventHash || null,
          eventHash: hash,
          createdAt: nowIso,
        },
      ]);

      if (payload.invoiceType !== 'PRESUPUESTO') {
        const matchedClient = created.clientId
          ? readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS).find(
              (c) => c.id === created.clientId,
            )
          : undefined;
        dispatchDemoClientEvent({
          client: matchedClient,
          recipientName: created.recipientName,
          trigger: 'INVOICE_ISSUED',
          subject: `Factura ${invoiceNumber} emitida — ENTRENAR-T`,
          body: `Tu factura ${invoiceNumber} de ENTRENAR-T por importe de ${totalAmount.toFixed(2)} € ya está emitida y sellada con VERI*FACTU.`,
          ruleCode: 'INVOICE_ISSUED',
        });
      }

      return created;
    }

    const res = await apiFetch<Invoice | { invoice: Invoice }>('/billing/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'invoice' in res ? res.invoice : res;
  },

  async rectifyInvoice(invoiceId: string, reason: string): Promise<Invoice> {
    if (isDemoModeActive()) {
      const invoices = readDemoStore<Invoice>(STORAGE_KEYS.demoInvoices, DEMO_INVOICES);
      const orig = invoices.find((i) => i.id === invoiceId);
      if (!orig) throw new ApiError('Factura no encontrada', 404);
      const rect = await this.createInvoice({
        invoiceType: 'RECTIFICATIVA',
        clientId: orig.clientId,
        venueId: orig.venueId,
        recipientName: orig.recipientName,
        recipientNif: orig.recipientNif,
        recipientAddress: orig.recipientAddress,
        notes: `Rectificación de ${orig.invoiceNumber}: ${reason}`,
        lines: (orig.lines || []).map((l) => ({
          serviceId: l.serviceId,
          description: `[RECTIFICA ${orig.invoiceNumber}] ${l.description}`,
          quantity: Number(l.quantity),
          unitPrice: -Math.abs(Number(l.unitPrice)),
          discountPercent: Number(l.discountPercent),
          taxRate: Number(l.taxRate),
        })),
      });
      const updatedInvoices = readDemoStore<Invoice>(STORAGE_KEYS.demoInvoices, DEMO_INVOICES).map(
        (i) => (i.id === orig.id ? { ...i, status: 'RECTIFIED' as const } : i.id === rect.id ? { ...i, rectifiedInvoiceId: orig.id } : i),
      );
      writeDemoStore(STORAGE_KEYS.demoInvoices, updatedInvoices);
      return rect;
    }

    const res = await apiFetch<Invoice | { invoice: Invoice; rectifyingInvoice?: Invoice }>(
      `/billing/invoices/${invoiceId}/rectify`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    );
    if ('rectifyingInvoice' in res && res.rectifyingInvoice) return res.rectifyingInvoice;
    return 'invoice' in res ? res.invoice : res;
  },

  async convertQuoteToInvoice(quoteId: string): Promise<Invoice> {
    if (isDemoModeActive()) {
      const invoices = readDemoStore<Invoice>(STORAGE_KEYS.demoInvoices, DEMO_INVOICES);
      const quote = invoices.find((i) => i.id === quoteId);
      if (!quote) throw new ApiError('Presupuesto no encontrado', 404);
      const issued = await this.createInvoice({
        invoiceType: 'ORDINARIA',
        clientId: quote.clientId,
        venueId: quote.venueId,
        recipientName: quote.recipientName,
        recipientNif: quote.recipientNif,
        recipientAddress: quote.recipientAddress,
        notes: `Convertida desde presupuesto ${quote.invoiceNumber}`,
        lines: (quote.lines || []).map((l) => ({
          serviceId: l.serviceId,
          description: l.description,
          quantity: Number(l.quantity),
          unitPrice: Number(l.unitPrice),
          discountPercent: Number(l.discountPercent),
          taxRate: Number(l.taxRate),
        })),
      });
      const updated = readDemoStore<Invoice>(STORAGE_KEYS.demoInvoices, DEMO_INVOICES).map((i) =>
        i.id === quote.id
          ? { ...i, status: 'ACCEPTED_QUOTE' as const }
          : i.id === issued.id
            ? { ...i, sourceQuoteId: quote.id }
            : i,
      );
      writeDemoStore(STORAGE_KEYS.demoInvoices, updated);
      return issued;
    }

    const res = await apiFetch<Invoice | { invoice: Invoice }>(
      `/billing/invoices/${quoteId}/convert-quote`,
      { method: 'POST', body: JSON.stringify({}) },
    );
    return 'invoice' in res ? res.invoice : res;
  },

  async listFiscalEvents(): Promise<{
    events: FiscalEventLog[];
    chainValid: boolean;
  }> {
    const loadDemo = () => {
      const events = readDemoStore<FiscalEventLog>(
        STORAGE_KEYS.demoFiscalLogs,
        DEMO_FISCAL_LOGS,
      );
      return { events: [...events].reverse(), chainValid: true };
    };
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<{
        events?: FiscalEventLog[];
        logs?: FiscalEventLog[];
        chainVerification?: { valid?: boolean };
        chainValid?: boolean;
      }>('/billing/fiscal-events');
      return {
        events: res.events || res.logs || [],
        chainValid: res.chainVerification?.valid ?? res.chainValid ?? true,
      };
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async listPayments(): Promise<Payment[]> {
    const loadDemo = () => {
      const payments = readDemoStore<Payment>(STORAGE_KEYS.demoPayments, DEMO_PAYMENTS);
      const invoices = readDemoStore<Invoice>(STORAGE_KEYS.demoInvoices, DEMO_INVOICES);
      const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      const iMap = new Map(invoices.map((i) => [i.id, i]));
      const cMap = new Map(clients.map((c) => [c.id, c]));
      return payments.map((p) => ({
        ...p,
        invoice: p.invoiceId ? iMap.get(p.invoiceId) || null : null,
        client: cMap.get(p.clientId) || p.client,
      }));
    };
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<Payment[] | { payments: Payment[] }>('/billing/payments');
      return Array.isArray(res) ? res : res.payments || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async createPayment(payload: {
    clientId: string;
    invoiceId?: string | null;
    amount: number;
    method: PaymentMethod;
    status?: PaymentStatus;
    reference?: string | null;
    notes?: string | null;
  }): Promise<Payment> {
    if (isDemoModeActive()) {
      const list = readDemoStore<Payment>(STORAGE_KEYS.demoPayments, DEMO_PAYMENTS);
      const nowIso = new Date().toISOString();
      const created: Payment = {
        id: `pay-${Date.now()}`,
        clientId: payload.clientId,
        invoiceId: payload.invoiceId || null,
        amount: Number(payload.amount),
        method: payload.method,
        status: payload.status || 'PAID',
        reference: payload.reference || null,
        paidAt: (payload.status || 'PAID') === 'PAID' ? nowIso : null,
        notes: payload.notes || null,
        createdAt: nowIso,
      };
      writeDemoStore(STORAGE_KEYS.demoPayments, [created, ...list]);
      if (created.status === 'PAID') {
        const cli = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS).find(
          (c) => c.id === created.clientId,
        );
        dispatchDemoClientEvent({
          client: cli,
          trigger: 'PAYMENT_RECEIVED',
          subject: `Confirmación de cobro (${Number(created.amount).toFixed(2)} €) | ENTRENAR-T`,
          body: `Confirmamos la recepción de tu cobro de ${Number(created.amount).toFixed(2)} € en ENTRENAR-T. ¡Gracias!`,
          ruleCode: 'PAYMENT_RECEIVED',
        });
      }
      return created;
    }
    const res = await apiFetch<Payment | { payment: Payment }>('/billing/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'payment' in res ? res.payment : res;
  },

  async updatePaymentStatus(paymentId: string, status: PaymentStatus): Promise<Payment> {
    if (isDemoModeActive()) {
      const list = readDemoStore<Payment>(STORAGE_KEYS.demoPayments, DEMO_PAYMENTS);
      let updated: Payment | null = null;
      const next = list.map((p) => {
        if (p.id !== paymentId) return p;
        updated = {
          ...p,
          status,
          paidAt: status === 'PAID' ? new Date().toISOString() : p.paidAt,
        };
        return updated;
      });
      writeDemoStore(STORAGE_KEYS.demoPayments, next);
      if (!updated) throw new ApiError('Pago no encontrado', 404);
      const paidPayment = updated as Payment;
      if (status === 'PAID') {
        const cli = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS).find(
          (c) => c.id === paidPayment.clientId,
        );
        dispatchDemoClientEvent({
          client: cli,
          trigger: 'PAYMENT_RECEIVED',
          subject: `Recibo confirmado (${Number(paidPayment.amount).toFixed(2)} €) | ENTRENAR-T`,
          body: `Confirmamos la liquidación de tu recibo de ${Number(paidPayment.amount).toFixed(2)} € en ENTRENAR-T. ¡Gracias!`,
          ruleCode: 'PAYMENT_RECEIVED',
        });
      }
      return paidPayment;
    }
    const res = await apiFetch<Payment | { payment: Payment }>(
      `/billing/payments/${paymentId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    );
    return 'payment' in res ? res.payment : res;
  },

  async listSepaRemittances(): Promise<SepaRemittance[]> {
    const loadDemo = () => {
      const rems = readDemoStore<SepaRemittance>(
        STORAGE_KEYS.demoSepaRemittances,
        DEMO_SEPA_REMITTANCES,
      );
      const payments = readDemoStore<Payment>(STORAGE_KEYS.demoPayments, DEMO_PAYMENTS);
      const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      const cMap = new Map(clients.map((c) => [c.id, c]));
      return rems.map((r) => ({
        ...r,
        payments: payments
          .filter((p) => p.sepaRemittanceId === r.id)
          .map((p) => ({ ...p, client: cMap.get(p.clientId) })),
      }));
    };
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<SepaRemittance[] | { remittances: SepaRemittance[] }>(
        '/billing/sepa-remittances',
      );
      return Array.isArray(res) ? res : res.remittances || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async createSepaRemittance(payload: {
    paymentIds: string[];
    executionDate: string;
    creditorName?: string;
    creditorIban?: string;
  }): Promise<SepaRemittance> {
    if (isDemoModeActive()) {
      const payments = readDemoStore<Payment>(STORAGE_KEYS.demoPayments, DEMO_PAYMENTS);
      const clients = readDemoStore<ClientProfile>(STORAGE_KEYS.demoClients, DEMO_CLIENTS);
      const cMap = new Map(clients.map((c) => [c.id, c]));
      const selected = payments
        .filter((p) => payload.paymentIds.includes(p.id))
        .map((p) => ({ ...p, client: cMap.get(p.clientId) }));
      const totalAmount = Number(
        selected.reduce((acc, p) => acc + Number(p.amount), 0).toFixed(2),
      );
      const code = `SEPA-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
      const remId = `sepa-${Date.now()}`;
      const rem: SepaRemittance = {
        id: remId,
        remittanceCode: code,
        creditorName: payload.creditorName || 'ENTRENAR-T Gestión Deportiva S.L.',
        creditorIban: payload.creditorIban || 'ES9121000418450200051332',
        executionDate: payload.executionDate,
        totalAmount,
        totalTransactions: selected.length,
        status: 'GENERATED',
        createdAt: new Date().toISOString(),
        payments: selected,
      };
      const existing = readDemoStore<SepaRemittance>(
        STORAGE_KEYS.demoSepaRemittances,
        DEMO_SEPA_REMITTANCES,
      );
      writeDemoStore(STORAGE_KEYS.demoSepaRemittances, [rem, ...existing]);
      writeDemoStore(
        STORAGE_KEYS.demoPayments,
        payments.map((p) =>
          payload.paymentIds.includes(p.id)
            ? { ...p, sepaRemittanceId: remId, status: 'PAID' as const, paidAt: new Date().toISOString() }
            : p,
        ),
      );
      return rem;
    }

    const res = await apiFetch<SepaRemittance | { remittance: SepaRemittance }>(
      '/billing/sepa-remittances',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    return 'remittance' in res ? res.remittance : res;
  },

  async listSuppliers(): Promise<Supplier[]> {
    const loadDemo = () => readDemoStore<Supplier>(STORAGE_KEYS.demoSuppliers, DEMO_SUPPLIERS);
    if (isDemoModeActive()) return loadDemo();
    try {
      const res = await apiFetch<Supplier[] | { suppliers: Supplier[] }>('/billing/suppliers');
      return Array.isArray(res) ? res : res.suppliers || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async saveSupplier(payload: Partial<Supplier> & { id?: string; name: string; nif: string }): Promise<Supplier> {
    if (isDemoModeActive()) {
      const list = readDemoStore<Supplier>(STORAGE_KEYS.demoSuppliers, DEMO_SUPPLIERS);
      if (payload.id) {
        let updated: Supplier | null = null;
        const next = list.map((s) => {
          if (s.id !== payload.id) return s;
          updated = { ...s, ...payload };
          return updated;
        });
        writeDemoStore(STORAGE_KEYS.demoSuppliers, next);
        if (!updated) throw new ApiError('Proveedor no encontrado', 404);
        return updated;
      }
      const created: Supplier = {
        id: `sup-${Date.now()}`,
        name: payload.name,
        nif: payload.nif.toUpperCase(),
        email: payload.email || null,
        phone: payload.phone || null,
        address: payload.address || null,
        iban: payload.iban || null,
        defaultCategory: payload.defaultCategory || 'OTROS',
        isActive: true,
      };
      writeDemoStore(STORAGE_KEYS.demoSuppliers, [created, ...list]);
      return created;
    }
    if (payload.id) {
      const { id, ...rest } = payload;
      const res = await apiFetch<Supplier | { supplier: Supplier }>(`/billing/suppliers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(rest),
      });
      return 'supplier' in res ? res.supplier : res;
    }
    const res = await apiFetch<Supplier | { supplier: Supplier }>('/billing/suppliers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return 'supplier' in res ? res.supplier : res;
  },

  async listExpenses(filters?: { venueId?: string; category?: ExpenseCategory | 'ALL' }): Promise<Expense[]> {
    const loadDemo = () => {
      const expenses = readDemoStore<Expense>(STORAGE_KEYS.demoExpenses, DEMO_EXPENSES);
      const venues = getDemoVenuesState();
      const services = getDemoServicesState();
      const suppliers = readDemoStore<Supplier>(STORAGE_KEYS.demoSuppliers, DEMO_SUPPLIERS);
      const vMap = new Map(venues.map((v) => [v.id, v]));
      const sMap = new Map(services.map((s) => [s.id, s]));
      const supMap = new Map(suppliers.map((sup) => [sup.id, sup]));

      return expenses
        .filter((e) => {
          if (filters?.venueId && filters.venueId !== 'ALL' && e.venueId !== filters.venueId) {
            return false;
          }
          if (filters?.category && filters.category !== 'ALL' && e.category !== filters.category) {
            return false;
          }
          return true;
        })
        .map((e) => ({
          ...e,
          venue: e.venueId ? vMap.get(e.venueId) || null : null,
          service: e.serviceId ? sMap.get(e.serviceId) || null : null,
          supplier: e.supplierId ? supMap.get(e.supplierId) || null : null,
        }))
        .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const qs = new URLSearchParams();
      if (filters?.venueId && filters.venueId !== 'ALL') qs.set('venueId', filters.venueId);
      if (filters?.category && filters.category !== 'ALL') qs.set('category', filters.category);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await apiFetch<Expense[] | { expenses: Expense[] }>(`/billing/expenses${query}`);
      return Array.isArray(res) ? res : res.expenses || [];
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },

  async createExpense(payload: {
    venueId?: string | null;
    serviceId?: string | null;
    supplierId?: string | null;
    category: ExpenseCategory;
    invoiceReference?: string | null;
    description: string;
    expenseDate: string;
    subtotal: number;
    taxRate: number;
    irpfRate?: number;
    isPaid?: boolean;
    receiptUrl?: string | null;
  }): Promise<Expense> {
    const subtotal = Number(payload.subtotal);
    const taxRate = Number(payload.taxRate);
    const irpfRate = Number(payload.irpfRate || 0);
    const taxAmount = Number(((subtotal * taxRate) / 100).toFixed(2));
    const irpfAmount = Number(((subtotal * irpfRate) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount - irpfAmount).toFixed(2));

    if (isDemoModeActive()) {
      const list = readDemoStore<Expense>(STORAGE_KEYS.demoExpenses, DEMO_EXPENSES);
      const created: Expense = {
        id: `exp-${Date.now()}`,
        venueId: payload.venueId || null,
        serviceId: payload.serviceId || null,
        supplierId: payload.supplierId || null,
        category: payload.category,
        invoiceReference: payload.invoiceReference || null,
        description: payload.description,
        expenseDate: payload.expenseDate,
        subtotal,
        taxRate,
        taxAmount,
        irpfRate,
        irpfAmount,
        totalAmount,
        isPaid: Boolean(payload.isPaid),
        paidAt: payload.isPaid ? new Date().toISOString() : null,
        receiptUrl: payload.receiptUrl || null,
      };
      writeDemoStore(STORAGE_KEYS.demoExpenses, [created, ...list]);
      return created;
    }

    const res = await apiFetch<Expense | { expense: Expense }>('/billing/expenses', {
      method: 'POST',
      body: JSON.stringify({ ...payload, taxAmount, irpfAmount, totalAmount }),
    });
    return 'expense' in res ? res.expense : res;
  },

  async getExecutiveAnalytics(filters?: {
    venueId?: string;
    serviceId?: string;
    year?: number;
  }): Promise<ExecutiveAnalytics> {
    const loadDemo = async (): Promise<ExecutiveAnalytics> => {
      const year = filters?.year || 2026;
      const [venues, invoices, expenses, payments, clients, sessions, entries] = await Promise.all([
        Promise.resolve(getDemoVenuesState()),
        this.listInvoices(),
        this.listExpenses(),
        this.listPayments(),
        this.listClients(),
        this.listSessions(),
        this.listTimeEntries(),
      ]);

      const filteredInvoices = invoices.filter((inv) => {
        if (inv.invoiceType === 'PRESUPUESTO' || inv.status === 'CANCELLED') return false;
        if (filters?.venueId && filters.venueId !== 'ALL' && inv.venueId !== filters.venueId) {
          return false;
        }
        if (
          filters?.serviceId &&
          filters.serviceId !== 'ALL' &&
          !(inv.lines || []).some((l) => l.serviceId === filters.serviceId)
        ) {
          return false;
        }
        return true;
      });

      const filteredExpenses = expenses.filter((exp) => {
        if (filters?.venueId && filters.venueId !== 'ALL' && exp.venueId !== filters.venueId) {
          return false;
        }
        if (filters?.serviceId && filters.serviceId !== 'ALL' && exp.serviceId !== filters.serviceId) {
          return false;
        }
        return true;
      });

      const totalRevenue = Number(
        filteredInvoices.reduce((acc, i) => acc + Number(i.subtotal), 0).toFixed(2),
      );
      const totalExpenses = Number(
        filteredExpenses.reduce((acc, e) => acc + Number(e.subtotal), 0).toFixed(2),
      );
      const netMargin = Number((totalRevenue - totalExpenses).toFixed(2));

      const overduePayments = payments.filter(
        (p) => p.status === 'PENDING' || p.status === 'FAILED',
      );
      const pendingOverdueAmount = Number(
        overduePayments.reduce((acc, p) => acc + Number(p.amount), 0).toFixed(2),
      );

      const activeClients = clients.filter((c) => c.isActive).length;
      const totalCap = sessions.reduce((acc, s) => acc + s.capacity, 0);
      const totalConf = sessions.reduce((acc, s) => acc + (s.confirmedCount ?? 0), 0);
      const averageOccupancyPercent =
        totalCap > 0 ? Math.round((totalConf / totalCap) * 100) : 0;

      const byEmpDay = new Map<string, TimeEntry[]>();
      for (const e of entries) {
        const k = `${e.employeeId}|${e.workDate}`;
        const arr = byEmpDay.get(k) || [];
        arr.push(e);
        byEmpDay.set(k, arr);
      }
      let workedMins = 0;
      for (const list of byEmpDay.values()) {
        workedMins += computeWorkedMinutesFromEntries(list);
      }

      const venueProfitability: VenueProfitabilityRow[] = venues
        .filter((v) => !filters?.venueId || filters.venueId === 'ALL' || v.id === filters.venueId)
        .map((v) => {
          const rev = filteredInvoices
            .filter((i) => i.venueId === v.id)
            .reduce((acc, i) => acc + Number(i.subtotal), 0);
          const exp = filteredExpenses
            .filter((e) => e.venueId === v.id)
            .reduce((acc, e) => acc + Number(e.subtotal), 0);
          const margin = Number((rev - exp).toFixed(2));
          return {
            venueId: v.id,
            venueCode: v.code,
            venueName: v.name,
            colorHex: v.colorHex,
            revenue: Number(rev.toFixed(2)),
            expenses: Number(exp.toFixed(2)),
            netMargin: margin,
            marginPercent: rev > 0 ? Math.round((margin / rev) * 100) : 0,
          };
        });

      const quarters: Array<{ q: 'T1' | 'T2' | 'T3' | 'T4'; months: number[] }> = [
        { q: 'T1', months: [0, 1, 2] },
        { q: 'T2', months: [3, 4, 5] },
        { q: 'T3', months: [6, 7, 8] },
        { q: 'T4', months: [9, 10, 11] },
      ];

      const quarterlyTaxes: QuarterlyTaxRow[] = quarters.map(({ q, months }) => {
        const qInv = filteredInvoices.filter((i) =>
          months.includes(new Date(i.issueDate).getMonth()),
        );
        const qExp = filteredExpenses.filter((e) =>
          months.includes(new Date(e.expenseDate).getMonth()),
        );
        const invoicedSubtotal = Number(
          qInv.reduce((acc, i) => acc + Number(i.subtotal), 0).toFixed(2),
        );
        const outputVat = Number(
          qInv.reduce((acc, i) => acc + Number(i.taxTotal), 0).toFixed(2),
        );
        const deductibleExpensesSubtotal = Number(
          qExp.reduce((acc, e) => acc + Number(e.subtotal), 0).toFixed(2),
        );
        const inputVat = Number(
          qExp.reduce((acc, e) => acc + Number(e.taxAmount), 0).toFixed(2),
        );
        const irpfWithheld = Number(
          qExp.reduce((acc, e) => acc + Number(e.irpfAmount || 0), 0).toFixed(2),
        );
        return {
          quarter: q,
          invoicedSubtotal,
          outputVat,
          deductibleExpensesSubtotal,
          inputVat,
          netVatResult: Number((outputVat - inputVat).toFixed(2)),
          irpfWithheld,
        };
      });

      return {
        year,
        kpis: {
          totalRevenue,
          totalExpenses,
          netMargin,
          pendingOverdueAmount,
          overdueCount: overduePayments.length,
          activeClients,
          retentionRatePercent: 92,
          averageOccupancyPercent,
          staffWorkedHours: Number((workedMins / 60).toFixed(1)),
        },
        venueProfitability,
        quarterlyTaxes,
      };
    };

    if (isDemoModeActive()) return loadDemo();
    try {
      const qs = new URLSearchParams();
      if (filters?.venueId && filters.venueId !== 'ALL') qs.set('venueId', filters.venueId);
      if (filters?.serviceId && filters.serviceId !== 'ALL') {
        qs.set('serviceId', filters.serviceId);
      }
      if (filters?.year) qs.set('year', String(filters.year));
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const raw = await apiFetch<{
        year: number;
        kpis: {
          totalRevenue: number;
          totalExpenses: number;
          netMargin: number;
          pendingOverdueAmount?: number;
          unpaidAmount?: number;
          overdueCount?: number;
          overduePaymentsCount?: number;
          activeClients: number;
          retentionRatePercent: number;
          averageOccupancyPercent?: number;
          avgSessionOccupancyPercent?: number;
          staffWorkedHours: number;
        };
        venueProfitability: VenueProfitabilityRow[];
        quarterlyTaxes: Array<{
          quarter: 'T1' | 'T2' | 'T3' | 'T4' | 1 | 2 | 3 | 4;
          label?: 'T1' | 'T2' | 'T3' | 'T4';
          invoicedSubtotal?: number;
          salesSubtotal?: number;
          outputVat?: number;
          vatOutput?: number;
          deductibleExpensesSubtotal?: number;
          expensesSubtotal?: number;
          inputVat?: number;
          vatInput?: number;
          netVatResult?: number;
          vatNetResult?: number;
          irpfWithheld: number;
        }>;
      }>(`/billing/analytics/executive${query}`);

      return {
        year: raw.year,
        kpis: {
          totalRevenue: raw.kpis.totalRevenue,
          totalExpenses: raw.kpis.totalExpenses,
          netMargin: raw.kpis.netMargin,
          pendingOverdueAmount: raw.kpis.pendingOverdueAmount ?? raw.kpis.unpaidAmount ?? 0,
          overdueCount: raw.kpis.overdueCount ?? raw.kpis.overduePaymentsCount ?? 0,
          activeClients: raw.kpis.activeClients,
          retentionRatePercent: raw.kpis.retentionRatePercent,
          averageOccupancyPercent:
            raw.kpis.averageOccupancyPercent ?? raw.kpis.avgSessionOccupancyPercent ?? 0,
          staffWorkedHours: raw.kpis.staffWorkedHours,
        },
        venueProfitability: raw.venueProfitability,
        quarterlyTaxes: raw.quarterlyTaxes.map((q) => ({
          quarter: (q.label || (typeof q.quarter === 'number' ? `T${q.quarter}` : q.quarter)) as
            | 'T1'
            | 'T2'
            | 'T3'
            | 'T4',
          invoicedSubtotal: q.invoicedSubtotal ?? q.salesSubtotal ?? 0,
          outputVat: q.outputVat ?? q.vatOutput ?? 0,
          deductibleExpensesSubtotal: q.deductibleExpensesSubtotal ?? q.expensesSubtotal ?? 0,
          inputVat: q.inputVat ?? q.vatInput ?? 0,
          netVatResult: q.netVatResult ?? q.vatNetResult ?? 0,
          irpfWithheld: q.irpfWithheld ?? 0,
        })),
      };
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrDbDown) {
        setDemoModeActive(true);
        return loadDemo();
      }
      throw err;
    }
  },
};

export function deriveClockState(todayEntries: TimeEntry[]): WorkDayState {
  if (todayEntries.length === 0) return 'NOT_STARTED';
  const sorted = [...todayEntries].sort(
    (a, b) => new Date(a.serverTimestamp).getTime() - new Date(b.serverTimestamp).getTime(),
  );
  const last = sorted[sorted.length - 1];
  if (last.entryType === 'CLOCK_IN' || last.entryType === 'PAUSE_END') return 'WORKING';
  if (last.entryType === 'PAUSE_START') return 'PAUSED';
  return 'FINISHED';
}

export function getAllowedNextClockTypes(state: WorkDayState): TimeEntryType[] {
  if (state === 'NOT_STARTED') return ['CLOCK_IN'];
  if (state === 'WORKING') return ['PAUSE_START', 'CLOCK_OUT'];
  if (state === 'PAUSED') return ['PAUSE_END'];
  return [];
}

export function computeWorkedMinutesFromEntries(
  entries: TimeEntry[],
  now = new Date(),
): number {
  const sorted = [...entries].sort(
    (a, b) => new Date(a.serverTimestamp).getTime() - new Date(b.serverTimestamp).getTime(),
  );
  let totalMs = 0;
  let activeStart: number | null = null;

  for (const entry of sorted) {
    const ts = new Date(entry.serverTimestamp).getTime();
    if (entry.entryType === 'CLOCK_IN' || entry.entryType === 'PAUSE_END') {
      if (activeStart === null) activeStart = ts;
    } else if (entry.entryType === 'PAUSE_START' || entry.entryType === 'CLOCK_OUT') {
      if (activeStart !== null) {
        totalMs += Math.max(0, ts - activeStart);
        activeStart = null;
      }
    }
  }

  if (activeStart !== null) {
    totalMs += Math.max(0, now.getTime() - activeStart);
  }

  return Math.round(totalMs / 60000);
}

export function countWorkingDaysExcludingHolidays(
  startDateIso: string,
  endDateIso: string,
  holidayDatesIso: string[],
): number {
  if (!startDateIso || !endDateIso) return 0;
  const start = new Date(`${startDateIso}T00:00:00`);
  const end = new Date(`${endDateIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0;

  const holidaySet = new Set(holidayDatesIso.map((d) => d.slice(0, 10)));
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    if (day !== 0 && day !== 6 && !holidaySet.has(key)) {
      count += 1;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}
