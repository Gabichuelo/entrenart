import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Baby,
  CheckCircle2,
  ExternalLink,
  FileEdit,
  HeartPulse,
  Inbox,
  Kanban,
  Mail,
  MessageCircle,
  Plus,
  QrCode,
  Search,
  Send,
  Table2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { ExportButtons } from '@/components/shared/ExportButtons';
import { QrCodeModal } from '@/components/shared/QrCodeModal';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/context/AuthContext';
import {
  DEMAND_STATUS_META,
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_TRIGGER_LABELS,
} from '@/data/demoSeed';
import { apiClient, buildWhatsAppLink } from '@/lib/api';
import { cn, formatLocalDateTime } from '@/lib/utils';
import type {
  DemandStatus,
  DemandSubmission,
  FormFieldDefinition,
  FormFieldType,
  FormTemplate,
  NotificationChannel,
  NotificationLog,
  NotificationTrigger,
  Service,
  ServiceNotificationTemplate,
  Venue,
} from '@/types/erp';

type DemandsTab = 'bandeja' | 'constructor' | 'comunicaciones';

const PIPELINE_ORDER: DemandStatus[] = [
  'CONSULTA',
  'PENDIENTE_REVISION',
  'LISTA_ESPERA',
  'PENDIENTE_DOCUMENTACION_PAGO',
  'CONFIRMADO',
  'ACTIVO',
  'BAJA',
];

const TEMPLATE_VARIABLES = [
  '{{applicantFirstName}}',
  '{{applicantLastName}}',
  '{{serviceName}}',
  '{{venueName}}',
  '{{missingFields}}',
  '{{actionUrl}}',
];

const DEMAND_ANSWER_LABELS: Record<string, string> = {
  childBirthDate: 'Fecha nacimiento menor',
  birthDate: 'Fecha de nacimiento',
  swimmingLevel: 'Nivel acuático',
  preferredSchedule: 'Franja horaria preferida',
  guardianName: 'Tutor legal',
  guardianDni: 'DNI tutor',
  guardianPhone: 'Teléfono tutor',
  guardianEmail: 'Email tutor',
  guardianConsent: 'Consentimiento tutor',
  medicalConditions: 'Información médica RGPD',
  medicalNotes: 'Información médica RGPD',
  targetExam: 'Oposición objetivo',
  fitnessLevel: 'Nivel físico',
  experience: 'Experiencia previa',
  goals: 'Objetivos deportivos',
  injuries: 'Lesiones o patologías',
  participantsCount: 'Nº participantes',
  eventDate: 'Fecha prevista del evento',
  eventLocation: 'Ubicación del evento',
  entityType: 'Tipo de entidad',
  gdprConsent: 'Consentimiento RGPD',
};

function formatDemandAnswerKey(
  key: string,
  templates: FormTemplate[],
  serviceId?: string | null,
): string {
  const tpl = serviceId ? templates.find((t) => t.serviceId === serviceId) : undefined;
  const fieldMatch = tpl?.schemaJson?.fields?.find(
    (f) => f.name === key || f.id === key,
  );
  if (fieldMatch?.label) return fieldMatch.label;
  if (DEMAND_ANSWER_LABELS[key]) return DEMAND_ANSWER_LABELS[key];
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_-]+/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase())
    .trim();
}

export function DemandsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const isClient = user?.role === 'CLIENTE';
  const initialTab = (searchParams.get('tab') as DemandsTab) || 'bandeja';

  const [activeTab, setActiveTab] = React.useState<DemandsTab>(
    isClient ? 'bandeja' : initialTab,
  );
  const [venues, setVenues] = React.useState<Venue[]>([]);
  const [services, setServices] = React.useState<Service[]>([]);
  const [demands, setDemands] = React.useState<DemandSubmission[]>([]);
  const [templates, setTemplates] = React.useState<FormTemplate[]>([]);
  const [notifTemplates, setNotifTemplates] = React.useState<ServiceNotificationTemplate[]>([]);
  const [notifLogs, setNotifLogs] = React.useState<NotificationLog[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  // Filters
  const [viewMode, setViewMode] = React.useState<'kanban' | 'table'>('kanban');
  const [filterVenueId, setFilterVenueId] = React.useState<string>('ALL');
  const [filterServiceId, setFilterServiceId] = React.useState<string>(
    () => searchParams.get('serviceId') || 'ALL',
  );
  const [filterStatus, setFilterStatus] = React.useState<string>('ALL');
  const [searchQuery, setSearchQuery] = React.useState('');

  // Detail modal
  const [selectedDemand, setSelectedDemand] = React.useState<DemandSubmission | null>(null);
  const [nextStatus, setNextStatus] = React.useState<DemandStatus>('CONSULTA');
  const [statusNotes, setStatusNotes] = React.useState('');
  const [missingFieldsText, setMissingFieldsText] = React.useState('');
  const [autoNotify, setAutoNotify] = React.useState(true);
  const [updatingStatus, setUpdatingStatus] = React.useState(false);
  const [converting, setConverting] = React.useState(false);

  // Form Builder state
  const [builderServiceId, setBuilderServiceId] = React.useState<string>(
    () => searchParams.get('serviceId') || '',
  );
  const [builderTemplateId, setBuilderTemplateId] = React.useState<string | undefined>(undefined);
  const [builderName, setBuilderName] = React.useState('');
  const [builderDesc, setBuilderDesc] = React.useState('');
  const [builderInstitution, setBuilderInstitution] = React.useState(false);
  const [builderFields, setBuilderFields] = React.useState<FormFieldDefinition[]>([]);
  const [savingBuilder, setSavingBuilder] = React.useState(false);
  const [qrOpen, setQrOpen] = React.useState(false);

  // Communications state
  const [commServiceId, setCommServiceId] = React.useState<string>('');
  const [commTrigger, setCommTrigger] = React.useState<NotificationTrigger>('DEMAND_RECEIVED');
  const [commChannel, setCommChannel] = React.useState<NotificationChannel>('WHATSAPP');
  const [commSubject, setCommSubject] = React.useState('');
  const [commBody, setCommBody] = React.useState('');
  const [savingComm, setSavingComm] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const catalog = await apiClient.getCatalog();
      setVenues(catalog.venues);
      setServices(catalog.services);

      if (isClient) {
        const myDemands = await apiClient.listDemands({ mineOnly: true });
        setDemands(myDemands);
      } else {
        const [demandsRes, formTpls, nTpls, nLogs] = await Promise.all([
          apiClient.listDemands(),
          apiClient.listFormTemplates(),
          apiClient.listNotificationTemplates(),
          apiClient.listNotificationLogs(),
        ]);
        setDemands(demandsRes);
        setTemplates(formTpls);
        setNotifTemplates(nTpls);
        setNotifLogs(nLogs);
      }
    } finally {
      setLoading(false);
    }
  }, [isClient]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  React.useEffect(() => {
    const tab = searchParams.get('tab') as DemandsTab | null;
    const svcId = searchParams.get('serviceId');
    if (tab && !isClient) setActiveTab(tab);
    if (svcId) {
      setBuilderServiceId(svcId);
      setCommServiceId(svcId);
      if (tab !== 'constructor') {
        setFilterServiceId(svcId);
      }
    }
  }, [searchParams, isClient]);

  React.useEffect(() => {
    if (!builderServiceId && services.length > 0) {
      setBuilderServiceId(services[0].id);
    }
    if (!commServiceId && services.length > 0) {
      setCommServiceId(services[0].id);
    }
  }, [services, builderServiceId, commServiceId]);

  // Sync builder state when service changes
  React.useEffect(() => {
    if (!builderServiceId || services.length === 0) return;
    const svc = services.find((s) => s.id === builderServiceId);
    const tpl = templates.find((t) => t.serviceId === builderServiceId);
    if (tpl) {
      setBuilderTemplateId(tpl.id);
      setBuilderName(tpl.name);
      setBuilderDesc(tpl.description || '');
      setBuilderInstitution(Boolean(tpl.schemaJson?.requiresInstitutionData));
      setBuilderFields(tpl.schemaJson?.fields || []);
    } else if (svc) {
      setBuilderTemplateId(undefined);
      setBuilderName(`Formulario de Inscripción — ${svc.name}`);
      setBuilderDesc(svc.description || '');
      setBuilderInstitution(svc.venue?.type === 'INSTITUTIONAL_EXTERNAL');
      setBuilderFields([
        {
          id: 'preferredSchedule',
          name: 'preferredSchedule',
          label: 'Franja horaria preferida',
          type: 'text',
          required: false,
        },
      ]);
    }
  }, [builderServiceId, services, templates]);

  // Sync communication editor
  React.useEffect(() => {
    if (!commServiceId) return;
    const found = notifTemplates.find(
      (t) =>
        t.serviceId === commServiceId &&
        t.trigger === commTrigger &&
        t.channel === commChannel,
    );
    if (found) {
      setCommSubject(found.subject || '');
      setCommBody(found.bodyTemplate);
    } else {
      setCommSubject(
        commChannel === 'EMAIL' ? 'Información sobre {{serviceName}} | ENTRENAR-T' : '',
      );
      setCommBody(
        'Hola {{applicantFirstName}}, te escribimos desde ENTRENAR-T respecto a {{serviceName}} en {{venueName}}.',
      );
    }
  }, [commServiceId, commTrigger, commChannel, notifTemplates]);

  const openDemandDetail = (demand: DemandSubmission) => {
    setSelectedDemand(demand);
    setNextStatus(demand.status);
    setStatusNotes(demand.internalNotes || '');
    setMissingFieldsText('');
    setAutoNotify(true);
  };

  const handleUpdateDemandStatus = async () => {
    if (!selectedDemand) return;
    setUpdatingStatus(true);
    try {
      const missingFields = missingFieldsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await apiClient.updateDemandStatus(selectedDemand.id, {
        status: nextStatus,
        notes: statusNotes || undefined,
        internalNotes: statusNotes || undefined,
        missingFields: missingFields.length > 0 ? missingFields : undefined,
        notify: autoNotify,
      });

      setSelectedDemand(res.submission);
      setFeedback(
        res.notifications && res.notifications.length > 0
          ? `Estado actualizado a ${DEMAND_STATUS_META[nextStatus].label} y disparadas ${res.notifications.length} notificaciones.`
          : `Estado actualizado a ${DEMAND_STATUS_META[nextStatus].label}.`,
      );
      await loadAll();
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleConvertToClient = async () => {
    if (!selectedDemand) return;
    setConverting(true);
    try {
      const res = await apiClient.convertDemandToClient(selectedDemand.id);
      setSelectedDemand(res.submission);
      setFeedback(
        `Cliente CRM creado (${res.client.firstName} ${res.client.lastName}) con QR ${res.client.qrAccessToken}.`,
      );
      await loadAll();
    } finally {
      setConverting(false);
    }
  };

  const handleSaveBuilder = async () => {
    const svc = services.find((s) => s.id === builderServiceId);
    if (!svc) return;
    setSavingBuilder(true);
    try {
      await apiClient.saveFormTemplate({
        id: builderTemplateId,
        venueId: svc.venueId,
        serviceId: svc.id,
        code: `FORM_${svc.code.replace(/[^A-Z0-9_]/gi, '_')}`,
        name: builderName.trim() || `Formulario ${svc.name}`,
        description: builderDesc.trim() || null,
        schemaJson: {
          requiresInstitutionData: builderInstitution,
          fields: builderFields,
        },
      });
      setFeedback(`Plantilla de formulario guardada para ${svc.name}.`);
      await loadAll();
    } finally {
      setSavingBuilder(false);
    }
  };

  const handleAddField = () => {
    const idx = builderFields.length + 1;
    setBuilderFields((prev) => [
      ...prev,
      {
        id: `campo_${Date.now()}`,
        name: `campo_${idx}`,
        label: `Nuevo campo ${idx}`,
        type: 'text',
        required: false,
      },
    ]);
  };

  const handleMoveField = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= builderFields.length) return;
    const copy = [...builderFields];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setBuilderFields(copy);
  };

  const handleSaveCommTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commServiceId) return;
    setSavingComm(true);
    try {
      const existing = notifTemplates.find(
        (t) =>
          t.serviceId === commServiceId &&
          t.trigger === commTrigger &&
          t.channel === commChannel,
      );
      await apiClient.saveNotificationTemplate({
        id: existing?.id,
        serviceId: commServiceId,
        trigger: commTrigger,
        channel: commChannel,
        subject: commChannel === 'EMAIL' ? commSubject : null,
        bodyTemplate: commBody,
        isActive: true,
      });
      setFeedback('Plantilla de comunicación guardada.');
      await loadAll();
    } finally {
      setSavingComm(false);
    }
  };

  const filteredDemands = demands.filter((d) => {
    if (filterVenueId !== 'ALL' && d.venueId !== filterVenueId) return false;
    if (filterServiceId !== 'ALL' && d.serviceId !== filterServiceId) return false;
    if (filterStatus !== 'ALL' && d.status !== filterStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${d.applicantFirstName} ${d.applicantLastName} ${d.applicantEmail} ${d.applicantPhone || ''} ${d.service?.name || ''} ${d.institutionName || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const builderService = services.find((s) => s.id === builderServiceId) || null;

  if (isClient) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Mis Solicitudes e Inscripciones</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Seguimiento en tiempo real del estado de tus inscripciones en ENTRENAR-T.
            </p>
          </div>
          <Link
            to="/f/entrenar-t-grupales"
            className={cn(buttonVariants({ variant: 'default' }), 'gap-2')}
          >
            <Plus className="h-4 w-4" />
            Nueva solicitud
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {filteredDemands.length === 0 ? (
            <Card className="md:col-span-2">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No tienes solicitudes enviadas con {user?.email}.
              </CardContent>
            </Card>
          ) : (
            filteredDemands.map((d) => {
              const meta = DEMAND_STATUS_META[d.status];
              return (
                <Card key={d.id} className="overflow-hidden">
                  <div
                    className="h-1.5 w-full"
                    style={{ backgroundColor: d.venue?.colorHex || '#F97316' }}
                  />
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className={meta.badgeClass}>
                        {meta.label}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {d.submittedAt.slice(0, 10)}
                      </span>
                    </div>
                    <CardTitle className="pt-1 text-base">{d.service?.name}</CardTitle>
                    <CardDescription>{d.venue?.name}</CardDescription>
                  </CardHeader>
                </Card>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Demandas, Formularios y Comunicaciones
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pipeline de 7 estados, constructor visual de formularios <code>/f/:slug</code> y
            automatización Email / WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 rounded-xl border bg-card p-1">
          {[
            { id: 'bandeja' as const, label: 'Bandeja de Demandas', icon: Inbox },
            { id: 'constructor' as const, label: 'Constructor de Formularios', icon: FileEdit },
            { id: 'comunicaciones' as const, label: 'Comunicaciones Automáticas', icon: Mail },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setSearchParams({ tab: tab.id }, { replace: true });
                }}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
                  active
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {feedback}
          </span>
          <button
            type="button"
            className="text-xs font-semibold underline"
            onClick={() => setFeedback(null)}
          >
            Ocultar
          </button>
        </div>
      )}

      {/* TAB 1: BANDEJA DE DEMANDAS */}
      {activeTab === 'bandeja' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFilterVenueId('ALL')}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-semibold',
                      filterVenueId === 'ALL'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-border bg-background text-muted-foreground',
                    )}
                  >
                    Todas las sedes
                  </button>
                  {venues.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setFilterVenueId(v.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold',
                        filterVenueId === v.id
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-border bg-background text-foreground hover:bg-muted',
                      )}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: v.colorHex }}
                      />
                      <span className="max-w-[160px] truncate">{v.name}</span>
                    </button>
                  ))}
                </div>

                <ExportButtons
                  filename="demandas-entrenar-t"
                  sheetName="Demandas"
                  title="Bandeja de Demandas e Inscripciones"
                  columns={[
                    { header: 'Solicitante', accessor: (r) => `${r.applicantFirstName} ${r.applicantLastName}` },
                    { header: 'Email', accessor: (r) => r.applicantEmail },
                    { header: 'Teléfono', accessor: (r) => r.applicantPhone || '' },
                    { header: 'Sede', accessor: (r) => r.venue?.name || '' },
                    { header: 'Servicio', accessor: (r) => r.service?.name || '' },
                    { header: 'Estado', accessor: (r) => DEMAND_STATUS_META[r.status].label },
                    { header: 'Fecha', accessor: (r) => r.submittedAt.slice(0, 10) },
                  ]}
                  rows={filteredDemands}
                />
              </div>

              <div className="grid gap-3 md:grid-cols-4">
                <div className="relative md:col-span-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar solicitante, email, teléfono o entidad..."
                    className="pl-9"
                  />
                </div>
                <Select
                  value={filterServiceId}
                  onChange={(e) => setFilterServiceId(e.target.value)}
                >
                  <option value="ALL">Todos los servicios</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
                <div className="flex items-center gap-2">
                  <Select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                  >
                    <option value="ALL">Todos los estados</option>
                    {PIPELINE_ORDER.map((st) => (
                      <option key={st} value={st}>
                        {DEMAND_STATUS_META[st].label}
                      </option>
                    ))}
                  </Select>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setViewMode(viewMode === 'kanban' ? 'table' : 'kanban')}
                    title={viewMode === 'kanban' ? 'Cambiar a vista Tabla' : 'Cambiar a Kanban'}
                  >
                    {viewMode === 'kanban' ? (
                      <Table2 className="h-4 w-4" />
                    ) : (
                      <Kanban className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {loading ? (
            <Card className="h-64 animate-pulse bg-muted/40" />
          ) : viewMode === 'kanban' ? (
            <div className="flex gap-4 overflow-x-auto pb-4">
              {PIPELINE_ORDER.map((st) => {
                const meta = DEMAND_STATUS_META[st];
                const items = filteredDemands.filter((d) => d.status === st);
                return (
                  <div
                    key={st}
                    className={cn(
                      'w-72 shrink-0 rounded-2xl border p-3 space-y-3',
                      meta.columnClass,
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wide text-foreground">
                        {meta.label}
                      </span>
                      <Badge variant="outline" className="bg-white">
                        {items.length}
                      </Badge>
                    </div>

                    <div className="space-y-2.5">
                      {items.length === 0 ? (
                        <p className="rounded-xl border border-dashed bg-white/50 p-4 text-center text-xs text-muted-foreground">
                          Sin solicitudes
                        </p>
                      ) : (
                        items.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => openDemandDetail(d)}
                            className="w-full rounded-xl border bg-white p-3 text-left shadow-sm transition-all hover:border-orange-300 hover:shadow"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground"
                              >
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: d.venue?.colorHex || '#F97316' }}
                                />
                                {d.venue?.code || 'SEDE'}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {d.submittedAt.slice(0, 10)}
                              </span>
                            </div>
                            <p className="mt-1.5 text-sm font-semibold text-foreground">
                              {d.applicantFirstName} {d.applicantLastName}
                            </p>
                            <p className="line-clamp-1 text-xs text-muted-foreground">
                              {d.service?.name}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-1">
                              {d.isMinor && (
                                <Badge variant="info" className="text-[10px]">
                                  Menor/Tutor
                                </Badge>
                              )}
                              {d.hasMedicalNotes && (
                                <Badge variant="warning" className="text-[10px]">
                                  RGPD Médico
                                </Badge>
                              )}
                              {d.clientProfileId && (
                                <Badge variant="success" className="text-[10px]">
                                  En CRM
                                </Badge>
                              )}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <Card>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Solicitante</th>
                      <th className="px-4 py-3">Sede / Servicio</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3">Fecha</th>
                      <th className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredDemands.map((d) => {
                      const meta = DEMAND_STATUS_META[d.status];
                      return (
                        <tr key={d.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">
                              {d.applicantFirstName} {d.applicantLastName}
                            </p>
                            <p className="text-xs text-muted-foreground">{d.applicantEmail}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-xs font-semibold text-foreground">{d.service?.name}</p>
                            <p className="text-xs text-muted-foreground">{d.venue?.name}</p>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className={meta.badgeClass}>
                              {meta.label}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {d.submittedAt.slice(0, 10)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button size="sm" variant="outline" onClick={() => openDemandDetail(d)}>
                              Gestionar
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: CONSTRUCTOR DE FORMULARIOS */}
      {activeTab === 'constructor' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle className="text-base">Servicio vinculado</CardTitle>
              <CardDescription>
                Selecciona un servicio para personalizar sus campos públicos <code>/f/:slug</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="builder-svc">Servicio</Label>
                <Select
                  id="builder-svc"
                  value={builderServiceId}
                  onChange={(e) => setBuilderServiceId(e.target.value)}
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>

              {builderService && (
                <div className="space-y-3 rounded-xl border bg-muted/40 p-3 text-xs">
                  <p className="font-semibold text-foreground">{builderService.venue?.name}</p>
                  <p className="font-mono text-muted-foreground">
                    /f/{builderService.publicFormSlug}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => setQrOpen(true)}
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      QR Descargable
                    </Button>
                    <Link
                      to={`/f/${builderService.publicFormSlug}`}
                      className={cn(
                        buttonVariants({ variant: 'secondary', size: 'sm' }),
                        'gap-1.5',
                      )}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Probar formulario
                    </Link>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="builder-title">Título del formulario</Label>
                <Input
                  id="builder-title"
                  value={builderName}
                  onChange={(e) => setBuilderName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="builder-desc">Descripción pública</Label>
                <Input
                  id="builder-desc"
                  value={builderDesc}
                  onChange={(e) => setBuilderDesc(e.target.value)}
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={builderInstitution}
                  onChange={(e) => setBuilderInstitution(e.target.checked)}
                  className="h-4 w-4 accent-orange-500"
                />
                <span>Solicitar bloque de Entidad / CIF</span>
              </label>

              <Button
                className="w-full"
                onClick={handleSaveBuilder}
                disabled={savingBuilder || !builderServiceId}
              >
                {savingBuilder ? 'Guardando plantilla...' : 'Guardar formulario'}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-8">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">
                  Campos del formulario ({builderFields.length})
                </CardTitle>
                <CardDescription>
                  Añade, reordena o marca campos obligatorios o protegidos por RGPD Art. 9.
                </CardDescription>
              </div>
              <Button size="sm" onClick={handleAddField} className="gap-1.5">
                <Plus className="h-4 w-4" />
                Añadir campo
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {builderFields.map((field, index) => (
                <div
                  key={field.id || `${field.name}-${index}`}
                  className="rounded-xl border bg-muted/20 p-3 space-y-3"
                >
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Etiqueta visible</Label>
                      <Input
                        value={field.label}
                        onChange={(e) =>
                          setBuilderFields((prev) =>
                            prev.map((f, i) => (i === index ? { ...f, label: e.target.value } : f)),
                          )
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Clave técnica</Label>
                      <Input
                        value={field.name}
                        onChange={(e) =>
                          setBuilderFields((prev) =>
                            prev.map((f, i) => (i === index ? { ...f, name: e.target.value } : f)),
                          )
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Tipo</Label>
                      <Select
                        value={field.type}
                        onChange={(e) =>
                          setBuilderFields((prev) =>
                            prev.map((f, i) =>
                              i === index ? { ...f, type: e.target.value as FormFieldType } : f,
                            ),
                          )
                        }
                      >
                        <option value="text">Texto corto</option>
                        <option value="textarea">Texto largo</option>
                        <option value="number">Número</option>
                        <option value="date">Fecha</option>
                        <option value="select">Desplegable (Select)</option>
                        <option value="checkbox">Casilla (Checkbox)</option>
                        <option value="email">Email</option>
                        <option value="phone">Teléfono</option>
                      </Select>
                    </div>
                  </div>

                  {(field.type === 'select' || field.type === 'radio') && (
                    <div className="space-y-1">
                      <Label className="text-xs">Opciones separadas por coma</Label>
                      <Input
                        value={(field.options || [])
                          .map((o) => (typeof o === 'string' ? o : o.label))
                          .join(', ')}
                        onChange={(e) => {
                          const opts = e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          setBuilderFields((prev) =>
                            prev.map((f, i) => (i === index ? { ...f, options: opts } : f)),
                          );
                        }}
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-4 text-xs">
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={field.required}
                          onChange={(e) =>
                            setBuilderFields((prev) =>
                              prev.map((f, i) =>
                                i === index ? { ...f, required: e.target.checked } : f,
                              ),
                            )
                          }
                          className="accent-orange-500"
                        />
                        Obligatorio
                      </label>
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(field.rgpdProtected || field.isGdprMedical)}
                          onChange={(e) =>
                            setBuilderFields((prev) =>
                              prev.map((f, i) =>
                                i === index
                                  ? {
                                      ...f,
                                      rgpdProtected: e.target.checked,
                                      isGdprMedical: e.target.checked,
                                    }
                                  : f,
                              ),
                            )
                          }
                          className="accent-orange-500"
                        />
                        Protegido RGPD Art. 9
                      </label>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleMoveField(index, -1)}
                        disabled={index === 0}
                        aria-label="Subir campo"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleMoveField(index, 1)}
                        disabled={index === builderFields.length - 1}
                        aria-label="Bajar campo"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setBuilderFields((prev) => prev.filter((_, i) => i !== index))
                        }
                        aria-label="Eliminar campo"
                      >
                        <Trash2 className="h-4 w-4 text-rose-600" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: COMUNICACIONES AUTOMÁTICAS */}
      {activeTab === 'comunicaciones' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-base">Editor de Plantilla por Servicio</CardTitle>
              <CardDescription>
                Configura auto-respuestas al recibir demanda, lista de espera o info pre/durante/post actividad.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveCommTemplate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Servicio</Label>
                  <Select
                    value={commServiceId}
                    onChange={(e) => setCommServiceId(e.target.value)}
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Disparador</Label>
                    <Select
                      value={commTrigger}
                      onChange={(e) => setCommTrigger(e.target.value as NotificationTrigger)}
                    >
                      {(
                        [
                          'DEMAND_RECEIVED',
                          'DEMAND_WAITLIST',
                          'DEMAND_MISSING_DATA',
                          'DEMAND_DOCS_PENDING',
                          'DEMAND_CONFIRMED',
                          'ACTIVITY_PRE_INFO',
                          'ACTIVITY_DURING_INFO',
                          'ACTIVITY_POST_INFO',
                        ] as NotificationTrigger[]
                      ).map((tr) => (
                        <option key={tr} value={tr}>
                          {NOTIFICATION_TRIGGER_LABELS[tr]}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Canal</Label>
                    <Select
                      value={commChannel}
                      onChange={(e) => setCommChannel(e.target.value as NotificationChannel)}
                    >
                      <option value="WHATSAPP">WhatsApp</option>
                      <option value="EMAIL">Email</option>
                    </Select>
                  </div>
                </div>

                {commChannel === 'EMAIL' && (
                  <div className="space-y-1.5">
                    <Label>Asunto del correo</Label>
                    <Input
                      value={commSubject}
                      onChange={(e) => setCommSubject(e.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Mensaje</Label>
                  <textarea
                    rows={4}
                    required
                    value={commBody}
                    onChange={(e) => setCommBody(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {TEMPLATE_VARIABLES.map((token) => (
                      <button
                        key={token}
                        type="button"
                        onClick={() => setCommBody((prev) => `${prev} ${token}`.trim())}
                        className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] hover:bg-accent"
                      >
                        {token}
                      </button>
                    ))}
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={savingComm}>
                  {savingComm ? 'Guardando...' : 'Guardar plantilla de comunicación'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-base">Historial de Envíos ({notifLogs.length})</CardTitle>
              <CardDescription>
                Registro de notificaciones disparadas y acceso directo a WhatsApp Web/App.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {notifLogs.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Aún no hay notificaciones registradas.
                </p>
              ) : (
                notifLogs.slice(0, 20).map((log) => (
                  <div key={log.id} className="rounded-xl border p-3 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">
                          {NOTIFICATION_CHANNEL_LABELS[log.channel]}
                        </Badge>
                        <Badge variant="secondary">
                          {NOTIFICATION_TRIGGER_LABELS[log.trigger] || log.trigger}
                        </Badge>
                      </div>
                      <span className="text-muted-foreground">
                        {formatLocalDateTime(log.createdAt)}
                      </span>
                    </div>
                    {log.subject && (
                      <p className="font-semibold text-foreground">{log.subject}</p>
                    )}
                    <p className="text-muted-foreground">{log.bodyRendered}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-muted-foreground">
                        Destinatario: {log.recipientEmail || log.recipientPhone || 'Sin dato'}
                      </span>
                      {log.channel === 'WHATSAPP' && (
                        <a
                          href={
                            log.whatsappUrl ||
                            buildWhatsAppLink(log.recipientPhone, log.bodyRendered)
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className={cn(
                            buttonVariants({ variant: 'outline', size: 'sm' }),
                            'h-7 gap-1 text-emerald-700',
                          )}
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Enviar por WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL DETALLE DE DEMANDA */}
      <Dialog
        open={Boolean(selectedDemand)}
        onOpenChange={(open) => !open && setSelectedDemand(null)}
      >
        <DialogContent onClose={() => setSelectedDemand(null)} className="max-w-2xl">
          {selectedDemand && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className={DEMAND_STATUS_META[selectedDemand.status].badgeClass}>
                    {DEMAND_STATUS_META[selectedDemand.status].label}
                  </Badge>
                  <Badge variant="secondary">{selectedDemand.venue?.name}</Badge>
                </div>
                <DialogTitle className="pt-2">
                  {selectedDemand.applicantFirstName} {selectedDemand.applicantLastName}
                </DialogTitle>
                <DialogDescription>
                  {selectedDemand.service?.name} · {selectedDemand.applicantEmail}
                  {selectedDemand.applicantPhone ? ` · ${selectedDemand.applicantPhone}` : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 space-y-4">
                {(selectedDemand.isMinor || selectedDemand.hasMedicalNotes || selectedDemand.institutionName) && (
                  <div className="flex flex-wrap gap-2">
                    {selectedDemand.isMinor && (
                      <Badge variant="info" className="gap-1">
                        <Baby className="h-3.5 w-3.5" />
                        Tutor: {selectedDemand.guardianName} ({selectedDemand.guardianDni || 'sin DNI'})
                      </Badge>
                    )}
                    {selectedDemand.hasMedicalNotes && (
                      <Badge variant="warning" className="gap-1">
                        <HeartPulse className="h-3.5 w-3.5" />
                        Contiene información médica RGPD
                      </Badge>
                    )}
                    {selectedDemand.institutionName && (
                      <Badge variant="outline">
                        Entidad: {selectedDemand.institutionName} ({selectedDemand.institutionCif})
                      </Badge>
                    )}
                  </div>
                )}

                {/* Respuestas */}
                <div className="rounded-xl border bg-muted/30 p-3 space-y-2">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    Respuestas del formulario
                  </p>
                  <div className="grid gap-2 text-xs sm:grid-cols-2">
                    {Object.entries(selectedDemand.answersJson || {}).map(([k, v]) => (
                      <div key={k} className="rounded-lg bg-white p-2 border">
                        <p className="text-[11px] font-medium text-muted-foreground">
                          {formatDemandAnswerKey(k, templates, selectedDemand.serviceId)}
                        </p>
                        <p className="mt-0.5 font-medium text-foreground">
                          {typeof v === 'boolean' ? (v ? 'Sí' : 'No') : String(v)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Cambio de estado + Auto-respuesta */}
                <div className="rounded-xl border p-3 space-y-3">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    Actualizar estado del pipeline
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Nuevo estado</Label>
                      <Select
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value as DemandStatus)}
                      >
                        {PIPELINE_ORDER.map((st) => (
                          <option key={st} value={st}>
                            {DEMAND_STATUS_META[st].label}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Datos faltantes (opcional, sep. coma)</Label>
                      <Input
                        value={missingFieldsText}
                        onChange={(e) => setMissingFieldsText(e.target.value)}
                        placeholder="Ej: DNI tutor, informe médico"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Notas internas / motivo del cambio</Label>
                    <Input
                      value={statusNotes}
                      onChange={(e) => setStatusNotes(e.target.value)}
                    />
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={autoNotify}
                      onChange={(e) => setAutoNotify(e.target.checked)}
                      className="accent-orange-500"
                    />
                    Disparar plantilla de notificación automática asociada al estado
                  </label>
                </div>

                {/* Historial */}
                {selectedDemand.statusHistory && selectedDemand.statusHistory.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">
                      Historial de estados
                    </p>
                    <div className="max-h-32 space-y-1 overflow-y-auto text-xs">
                      {selectedDemand.statusHistory.map((h) => (
                        <div key={h.id} className="flex items-center justify-between rounded bg-muted/40 px-2.5 py-1.5">
                          <span>
                            {h.fromStatus ? `${h.fromStatus} → ` : ''}
                            <strong>{h.toStatus}</strong>
                            {h.notes ? ` · ${h.notes}` : ''}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {formatLocalDateTime(h.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="flex-wrap justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {selectedDemand.clientProfileId ? (
                    <Button
                      variant="outline"
                      onClick={() => navigate(`/crm?clientId=${selectedDemand.clientProfileId}`)}
                      className="gap-1.5"
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Ver ficha en CRM
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={handleConvertToClient}
                      disabled={converting}
                      className="gap-1.5"
                    >
                      <UserPlus className="h-4 w-4" />
                      {converting ? 'Convirtiendo...' : 'Convertir a Cliente CRM'}
                    </Button>
                  )}

                  {selectedDemand.applicantPhone && (
                    <a
                      href={buildWhatsAppLink(
                        selectedDemand.guardianPhone || selectedDemand.applicantPhone,
                        `Hola ${selectedDemand.applicantFirstName}, te contactamos desde ENTRENAR-T sobre tu solicitud en ${selectedDemand.service?.name || 'nuestro centro'}.`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        buttonVariants({ variant: 'outline' }),
                        'gap-1.5 text-emerald-700',
                      )}
                    >
                      <MessageCircle className="h-4 w-4" />
                      WhatsApp
                    </a>
                  )}
                </div>

                <Button
                  onClick={handleUpdateDemandStatus}
                  disabled={updatingStatus}
                  className="gap-1.5"
                >
                  <Send className="h-4 w-4" />
                  {updatingStatus ? 'Guardando...' : 'Guardar estado'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <QrCodeModal
        open={qrOpen}
        onOpenChange={setQrOpen}
        title={builderService?.name || 'QR Formulario'}
        subtitle={builderService?.venue?.name}
        value={
          builderService
            ? `${window.location.origin}/f/${builderService.publicFormSlug}`
            : ''
        }
        fileName={builderService ? `qr-${builderService.publicFormSlug}.png` : 'qr.png'}
      />
    </div>
  );
}
