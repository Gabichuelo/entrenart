import * as React from 'react';
import {
  Bell,
  BookOpen,
  CalendarOff,
  CheckCircle2,
  FileCheck2,
  FilePlus2,
  PenTool,
  Plus,
  RefreshCw,
  Scale,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { SignaturePad } from '@/components/shared/SignaturePad';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  HOLIDAY_SCOPE_LABELS,
  HR_ALERT_TYPE_LABELS,
  LEAVE_TYPE_LABELS,
} from '@/data/demoSeed';
import { ApiError, apiClient, countWorkingDaysExcludingHolidays } from '@/lib/api';
import { cn } from '@/lib/utils';
import type {
  CollectiveAgreement,
  EmployeeSummary,
  HolidayScope,
  HRAlert,
  HRAlertSeverity,
  HRDocument,
  LeaveBalanceItem,
  LeaveRequest,
  LeaveType,
  PublicHoliday,
} from '@/types/erp';

type HrTab = 'permisos' | 'documentos' | 'alertas' | 'convenio' | 'plantilla';

const HR_DOC_CATEGORY_LABELS: Record<string, string> = {
  CONTRATO: 'Contrato Laboral',
  NOMINA: 'Nómina',
  SEX_OFFENDER_CERT: 'Cert. Delitos Sexuales',
  LIFEGUARD_LICENSE: 'Licencia Socorrismo',
  PRL: 'Prevención Riesgos',
  TITULO_HABILITANTE: 'Título Habilitante',
  ALTA_SS: 'Alta Seguridad Social',
  OTRO: 'Otro Documento',
};

const HR_DOC_STATUS_LABELS: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  FIRMADO: 'Firmado',
  VERIFICADO: 'Verificado',
  RECHAZADO: 'Rechazado',
  CADUCADO: 'Caducado',
};

const HR_ALERT_SEVERITY_LABELS: Record<HRAlertSeverity, string> = {
  CRITICAL: 'Crítica',
  WARNING: 'Advertencia',
  INFO: 'Informativa',
};

const CONTRACT_TYPE_LABELS: Record<string, string> = {
  INDEFINIDO_TIEMPO_COMPLETO: 'Indefinido Tiempo Completo',
  INDEFINIDO_TIEMPO_PARCIAL: 'Indefinido Tiempo Parcial',
  TEMPORAL: 'Temporal',
  FIJO_DISCONTINUO: 'Fijo Discontinuo',
};

const VARIATION_TYPE_LABELS: Record<string, string> = {
  AMPLIACION_JORNADA: 'Ampliación de jornada',
  REDUCCION_JORNADA: 'Reducción de jornada',
  CAMBIO_CONTRATO: 'Cambio de contrato',
};

export function HrPortalPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isAdminOrRecep = isSuperAdmin || user?.role === 'ADMIN_RECEPCION';

  const [activeTab, setActiveTab] = React.useState<HrTab>('permisos');
  const [agreement, setAgreement] = React.useState<CollectiveAgreement | null>(null);
  const [holidays, setHolidays] = React.useState<PublicHoliday[]>([]);
  const [employees, setEmployees] = React.useState<EmployeeSummary[]>([]);
  const [leaves, setLeaves] = React.useState<LeaveRequest[]>([]);
  const [balances, setBalances] = React.useState<LeaveBalanceItem[]>([]);
  const [documents, setDocuments] = React.useState<HRDocument[]>([]);
  const [alerts, setAlerts] = React.useState<HRAlert[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // Leave request form
  const [leaveType, setLeaveType] = React.useState<LeaveType>('VACACIONES');
  const [leaveStart, setLeaveStart] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = React.useState('');
  const [leaveFileUrl, setLeaveFileUrl] = React.useState<string | null>(null);
  const [submittingLeave, setSubmittingLeave] = React.useState(false);

  // Document modals
  const [signTarget, setSignTarget] = React.useState<HRDocument | null>(null);
  const [newDocOpen, setNewDocOpen] = React.useState(false);
  const [newDocForm, setNewDocForm] = React.useState({
    employeeId: '',
    title: '',
    category: 'CONTRATO',
    expiresAt: '',
    isMandatory: false,
    fileUrl: '',
  });

  // Alert modal (DISCIPLINARY_NOTICE)
  const [newAlertOpen, setNewAlertOpen] = React.useState(false);
  const [newAlertForm, setNewAlertForm] = React.useState({
    employeeId: '',
    severity: 'WARNING' as HRAlertSeverity,
    title: '',
    description: '',
  });

  // Holiday form
  const [holidayForm, setHolidayForm] = React.useState({
    date: '2026-09-14',
    name: '',
    scope: 'LOCAL' as HolidayScope,
    city: 'Teruel',
  });

  // Variation modal
  const [variationTarget, setVariationTarget] = React.useState<EmployeeSummary | null>(null);
  const [variationForm, setVariationForm] = React.useState({
    variationType: 'AMPLIACION_JORNADA',
    effectiveDate: new Date().toISOString().slice(0, 10),
    weeklyHours: 38.5,
    contractType: 'INDEFINIDO_TIEMPO_COMPLETO',
    reason: '',
  });

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [agr, hols, emps, lvs, bal, docs, alts] = await Promise.all([
        apiClient.getAgreement(),
        apiClient.listHolidays(),
        apiClient.listEmployees().catch(() => []),
        apiClient.listLeaves(),
        apiClient
          .getLeaveBalance()
          .catch((err) => (err instanceof ApiError && err.status === 404 ? [] : Promise.reject(err))),
        apiClient.listHrDocuments(),
        apiClient.listHrAlerts(),
      ]);
      setAgreement(agr);
      setHolidays(hols);
      setEmployees(emps);
      setLeaves(lvs);
      setBalances(bal);
      setDocuments(docs);
      setAlerts(alts);
      if (emps.length > 0 && !newDocForm.employeeId) {
        setNewDocForm((p) => ({ ...p, employeeId: emps[0].id }));
        setNewAlertForm((p) => ({ ...p, employeeId: emps[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando Portal RRHH');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const computedWorkingDays = React.useMemo(
    () =>
      countWorkingDaysExcludingHolidays(
        leaveStart,
        leaveEnd,
        holidays.map((h) => h.date),
      ),
    [leaveStart, leaveEnd, holidays],
  );

  const selectedTypeBalance = balances.find((b) => b.type === leaveType);
  const exceedsAgreement = Boolean(
    selectedTypeBalance && computedWorkingDays > selectedTypeBalance.remainingDays,
  );

  const handleCreateLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingLeave(true);
    setError(null);
    try {
      await apiClient.createLeaveRequest({
        type: leaveType,
        startDate: leaveStart,
        endDate: leaveEnd,
        reason: leaveReason,
        justificationFileUrl: leaveFileUrl,
      });
      setLeaveReason('');
      setLeaveFileUrl(null);
      setFeedback('Solicitud de permiso / vacaciones registrada con validación de convenio.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la solicitud');
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleReviewLeave = async (
    id: string,
    status: 'APPROVED' | 'REJECTED' | 'CANCELLED',
  ) => {
    await apiClient.reviewLeaveRequest(id, { status });
    setFeedback(`Solicitud actualizada a ${status}.`);
    await loadAll();
  };

  const handleSignDoc = async (signatureDataUrl: string) => {
    if (!signTarget) return;
    await apiClient.signHrDocument(signTarget.id, { signatureDataUrl, status: 'FIRMADO' });
    setSignTarget(null);
    setFeedback('Documento laboral firmado digitalmente.');
    await loadAll();
  };

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.createHrDocument({
      employeeId: newDocForm.employeeId,
      title: newDocForm.title,
      category: newDocForm.category,
      expiresAt: newDocForm.expiresAt || null,
      isMandatory: newDocForm.isMandatory,
      fileUrl: newDocForm.fileUrl || null,
    });
    setNewDocOpen(false);
    setNewDocForm((p) => ({ ...p, title: '', expiresAt: '', fileUrl: '' }));
    setFeedback('Documento laboral incorporado al expediente.');
    await loadAll();
  };

  const handleScanAlerts = async () => {
    const res = await apiClient.scanHrAlerts();
    setFeedback(`Escaneo completado: ${res.createdCount} nuevas alertas detectadas.`);
    await loadAll();
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.createHrAlert({
      employeeId: newAlertForm.employeeId || null,
      type: 'DISCIPLINARY_NOTICE',
      severity: newAlertForm.severity,
      title: newAlertForm.title,
      description: newAlertForm.description,
    });
    setNewAlertOpen(false);
    setNewAlertForm((p) => ({ ...p, title: '', description: '' }));
    setFeedback('Aviso interno registrado en el expediente.');
    await loadAll();
  };

  const handleResolveAlert = async (id: string) => {
    await apiClient.resolveHrAlert(id);
    setFeedback('Alerta laboral marcada como resuelta.');
    await loadAll();
  };

  const handleCreateHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.createHoliday(holidayForm);
    setHolidayForm((p) => ({ ...p, name: '' }));
    setFeedback('Festivo añadido al calendario laboral.');
    await loadAll();
  };

  const handleDeleteHoliday = async (id: string) => {
    await apiClient.deleteHoliday(id);
    setFeedback('Festivo eliminado.');
    await loadAll();
  };

  const handleCreateVariation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variationTarget) return;
    await apiClient.createEmploymentVariation(variationTarget.id, {
      ...variationForm,
      weeklyHours: Number(variationForm.weeklyHours),
    });
    setVariationTarget(null);
    setFeedback('Variación contractual registrada y jornada semanal recalculada.');
    await loadAll();
  };

  const tabs: Array<{ id: HrTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'permisos', label: 'Vacaciones y Permisos', icon: CalendarOff },
    { id: 'documentos', label: 'Documentos Laborales', icon: FileCheck2 },
    { id: 'alertas', label: 'Alertas Laborales', icon: Bell },
    { id: 'convenio', label: 'Convenio y Festivos', icon: Scale },
    ...(isAdminOrRecep
      ? [{ id: 'plantilla' as const, label: 'Plantilla y Variaciones', icon: Users }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Portal RRHH y Convenio Estatal 2026
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Permisos validados contra festivos y convenio, documentos firmables, alertas y variaciones de jornada.
          </p>
        </div>

        <div className="flex w-fit max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-xl border bg-card p-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
                  activeTab === t.id
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {t.label}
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

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* TAB 1: VACACIONES Y PERMISOS */}
      {activeTab === 'permisos' && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {balances.map((b) => (
              <Card key={b.type}>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs">{b.label}</CardDescription>
                  <CardTitle className="text-xl">
                    {b.remainingDays} / {b.maxAllowedDays} d
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-[11px] text-muted-foreground">
                  Disfrutados: {b.usedDays}d · Pendientes: {b.pendingDays}d
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="text-base">Solicitar Permiso o Vacaciones</CardTitle>
                <CardDescription>
                  Cálculo automático de días laborables excluyendo fines de semana y festivos 2026.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateLeave} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Tipo de permiso</Label>
                    <Select
                      value={leaveType}
                      onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                    >
                      {Object.entries(LEAVE_TYPE_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Desde</Label>
                      <Input
                        type="date"
                        required
                        value={leaveStart}
                        onChange={(e) => setLeaveStart(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Hasta</Label>
                      <Input
                        type="date"
                        required
                        value={leaveEnd}
                        onChange={(e) => setLeaveEnd(e.target.value)}
                      />
                    </div>
                  </div>

                  <div
                    className={cn(
                      'rounded-xl border p-3 text-xs',
                      exceedsAgreement
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'bg-muted/40 text-foreground',
                    )}
                  >
                    <p className="font-semibold">
                      Días laborables computados: {computedWorkingDays} día(s)
                    </p>
                    {selectedTypeBalance && (
                      <p className="mt-0.5 text-muted-foreground">
                        Saldo restante en convenio: {selectedTypeBalance.remainingDays} días
                      </p>
                    )}
                    {exceedsAgreement && (
                      <p className="mt-1 font-semibold text-amber-800">
                        Aviso: esta solicitud supera el máximo retribuido del convenio.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Motivo / comentarios</Label>
                    <Input
                      value={leaveReason}
                      onChange={(e) => setLeaveReason(e.target.value)}
                      placeholder="Detalle breve de la solicitud"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Justificante (opcional, PDF o imagen)</Label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground hover:bg-muted/40">
                      <Upload className="h-4 w-4 text-orange-500" />
                      <span>{leaveFileUrl ? 'Justificante adjuntado' : 'Adjuntar justificante'}</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') setLeaveFileUrl(reader.result);
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={submittingLeave || computedWorkingDays <= 0}
                  >
                    {submittingLeave ? 'Enviando...' : 'Enviar Solicitud'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="text-base">Historial de Solicitudes ({leaves.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {loading ? (
                  <p className="text-xs text-muted-foreground">Cargando...</p>
                ) : leaves.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    Sin solicitudes registradas.
                  </p>
                ) : (
                  leaves.map((l) => (
                    <div key={l.id} className="rounded-xl border p-3.5 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            {LEAVE_TYPE_LABELS[l.type]} ({l.totalDays} d)
                          </p>
                          <p className="text-muted-foreground">
                            {l.startDate.slice(0, 10)} → {l.endDate.slice(0, 10)}
                            {l.employee
                              ? ` · ${l.employee.user.firstName} ${l.employee.user.lastName}`
                              : ''}
                          </p>
                        </div>
                        <Badge
                          variant={
                            l.status === 'APPROVED'
                              ? 'success'
                              : l.status === 'REJECTED' || l.status === 'CANCELLED'
                                ? 'destructive'
                                : 'warning'
                          }
                        >
                          {l.status}
                        </Badge>
                      </div>
                      {l.reason && <p className="text-muted-foreground">{l.reason}</p>}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {isSuperAdmin && l.status === 'PENDING' && (
                          <>
                            <Button
                              size="sm"
                              className="h-7 bg-emerald-600 text-xs hover:bg-emerald-700"
                              onClick={() => handleReviewLeave(l.id, 'APPROVED')}
                            >
                              Aprobar
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs text-rose-600"
                              onClick={() => handleReviewLeave(l.id, 'REJECTED')}
                            >
                              Rechazar
                            </Button>
                          </>
                        )}
                        {l.status === 'PENDING' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs"
                            onClick={() => handleReviewLeave(l.id, 'CANCELLED')}
                          >
                            Anular
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: DOCUMENTOS LABORALES */}
      {activeTab === 'documentos' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Contratos, nóminas, certificados de delitos sexuales (LO 8/2021) y licencias de socorrismo.
            </p>
            <Button onClick={() => setNewDocOpen(true)} className="gap-1.5">
              <FilePlus2 className="h-4 w-4" />
              Subir Documento
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {documents.map((doc) => {
              const daysToExpire = doc.expiresAt
                ? Math.ceil((new Date(doc.expiresAt).getTime() - Date.now()) / 86400000)
                : null;
              return (
                <Card key={doc.id}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="outline">
                        {HR_DOC_CATEGORY_LABELS[doc.category] || doc.category}
                      </Badge>
                      <Badge
                        variant={
                          doc.status === 'VERIFICADO'
                            ? 'success'
                            : doc.status === 'FIRMADO'
                              ? 'info'
                              : 'warning'
                        }
                      >
                        {HR_DOC_STATUS_LABELS[doc.status] || doc.status}
                      </Badge>
                    </div>
                    <CardTitle className="pt-1 text-base">{doc.title}</CardTitle>
                    <CardDescription>
                      {doc.employee
                        ? `${doc.employee.employeeCode} · ${doc.employee.user.firstName} ${doc.employee.user.lastName}`
                        : 'Expediente laboral'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    {doc.expiresAt && (
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            daysToExpire !== null && daysToExpire <= 30 ? 'destructive' : 'secondary'
                          }
                        >
                          Caduca: {doc.expiresAt.slice(0, 10)}
                          {daysToExpire !== null ? ` (${daysToExpire} días)` : ''}
                        </Badge>
                      </div>
                    )}
                    {doc.notes && <p className="text-muted-foreground">{doc.notes}</p>}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                      {doc.signatureDataUrl ? (
                        <img
                          src={doc.signatureDataUrl}
                          alt="Firma documento"
                          className="h-10 rounded border bg-white p-0.5"
                        />
                      ) : (
                        <span className="text-muted-foreground">Sin firma digital adjunta</span>
                      )}

                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSignTarget(doc)}
                          className="gap-1.5"
                        >
                          <PenTool className="h-3.5 w-3.5" />
                          Firmar Digitalmente
                        </Button>
                        {isSuperAdmin && doc.status !== 'VERIFICADO' && (
                          <Button
                            size="sm"
                            onClick={async () => {
                              await apiClient.signHrDocument(doc.id, { status: 'VERIFICADO' });
                              setFeedback('Documento verificado.');
                              await loadAll();
                            }}
                          >
                            Verificar
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: ALERTAS LABORALES */}
      {activeTab === 'alertas' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Alertas automáticas de caducidad documental, fichajes incompletos y avisos internos.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={handleScanAlerts} className="gap-1.5">
                <RefreshCw className="h-4 w-4" />
                Escanear incidencias / caducidades
              </Button>
              {isSuperAdmin && (
                <Button onClick={() => setNewAlertOpen(true)} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  Nuevo aviso interno
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {alerts.map((al) => (
              <Card
                key={al.id}
                className={cn(
                  al.isResolved && 'opacity-60',
                  al.severity === 'CRITICAL' && !al.isResolved && 'border-rose-300 bg-rose-50/40',
                )}
              >
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          al.severity === 'CRITICAL'
                            ? 'destructive'
                            : al.severity === 'WARNING'
                              ? 'warning'
                              : 'info'
                        }
                      >
                        {HR_ALERT_SEVERITY_LABELS[al.severity] || al.severity}
                      </Badge>
                      <Badge variant="outline">
                        {HR_ALERT_TYPE_LABELS[al.type] || al.type}
                      </Badge>
                      {al.isResolved && <Badge variant="success">Resuelta</Badge>}
                    </div>
                    <p className="text-sm font-semibold text-foreground">{al.title}</p>
                    <p className="text-xs text-muted-foreground">{al.description}</p>
                  </div>

                  {!al.isResolved && isAdminOrRecep && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleResolveAlert(al.id)}
                      className="shrink-0 gap-1.5"
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Resolver
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: CONVENIO Y FESTIVOS */}
      {activeTab === 'convenio' && agreement && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="h-4 w-4 text-orange-500" />
                {agreement.name}
              </CardTitle>
              <CardDescription>Parámetros vigentes aplicados a RRHH</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/40 p-3">
                <div>
                  <span className="text-muted-foreground">Jornada máx. anual</span>
                  <p className="font-bold text-foreground">{agreement.maxAnnualHours} h</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Jornada máx. semanal</span>
                  <p className="font-bold text-foreground">{agreement.maxWeeklyHours} h</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Descanso diario mín.</span>
                  <p className="font-bold text-foreground">{agreement.minDailyRestHours} h</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Descanso semanal mín.</span>
                  <p className="font-bold text-foreground">{agreement.minWeeklyRestHours} h</p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-semibold uppercase text-muted-foreground">
                  Límites de permisos retribuidos
                </p>
                <div className="space-y-1.5">
                  {Object.entries(agreement.rulesJson?.paidLeaveLimits || {}).map(([k, days]) => (
                    <div key={k} className="flex items-center justify-between rounded border px-3 py-1.5">
                      <span>{LEAVE_TYPE_LABELS[k as LeaveType] || k}</span>
                      <Badge variant="secondary">{days} días</Badge>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-base">
                Calendario de Festivos 2026 ({holidays.length})
              </CardTitle>
              <CardDescription>
                Festivos Nacionales, Autonómicos (Aragón) y Locales (Teruel) descontados en permisos.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {isSuperAdmin && (
                <form
                  onSubmit={handleCreateHoliday}
                  className="grid gap-2 rounded-xl border bg-muted/30 p-3 sm:grid-cols-4"
                >
                  <Input
                    type="date"
                    required
                    value={holidayForm.date}
                    onChange={(e) => setHolidayForm((p) => ({ ...p, date: e.target.value }))}
                  />
                  <Input
                    required
                    value={holidayForm.name}
                    onChange={(e) => setHolidayForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Nombre del festivo"
                  />
                  <Select
                    value={holidayForm.scope}
                    onChange={(e) =>
                      setHolidayForm((p) => ({ ...p, scope: e.target.value as HolidayScope }))
                    }
                  >
                    <option value="NATIONAL">Nacional</option>
                    <option value="AUTONOMIC">Autonómico</option>
                    <option value="LOCAL">Local</option>
                  </Select>
                  <Button type="submit" size="sm">
                    Añadir Festivo
                  </Button>
                </form>
              )}

              <div className="max-h-96 space-y-2 overflow-y-auto">
                {holidays.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold text-foreground">
                        {h.date.slice(0, 10)}
                      </span>
                      <span className="font-medium">{h.name}</span>
                      <Badge variant="outline">{HOLIDAY_SCOPE_LABELS[h.scope]}</Badge>
                    </div>
                    {isSuperAdmin && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-rose-600"
                        onClick={() => handleDeleteHoliday(h.id)}
                        aria-label={`Eliminar festivo ${h.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 5: PLANTILLA Y VARIACIONES */}
      {activeTab === 'plantilla' && isAdminOrRecep && (
        <div className="grid gap-4 md:grid-cols-2">
          {employees.map((emp) => (
            <Card key={emp.id}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline" className="font-mono">
                    {emp.employeeCode}
                  </Badge>
                  <Badge variant="success">{emp.weeklyHours} h/semana</Badge>
                </div>
                <CardTitle className="pt-1 text-base">
                  {emp.user.firstName} {emp.user.lastName}
                </CardTitle>
                <CardDescription>
                  {emp.jobTitle} · DNI: {emp.dniNie}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg bg-muted/40 p-2.5">
                  <span>Contrato: {CONTRACT_TYPE_LABELS[emp.contractType] || emp.contractType}</span>
                  <span className="font-semibold whitespace-nowrap">
                    Bolsa anual est.: {Math.round(Number(emp.weeklyHours) * 45.5)} h
                  </span>
                </div>

                {emp.variations && emp.variations.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold text-muted-foreground">Últimas variaciones:</p>
                    {emp.variations.slice(0, 3).map((v) => (
                      <div key={v.id} className="rounded border px-2.5 py-1.5">
                        <span className="font-semibold">
                          {VARIATION_TYPE_LABELS[v.variationType] || v.variationType}
                        </span>{' '}
                        · {v.effectiveDate.slice(0, 10)}
                        {v.reason ? ` · ${v.reason}` : ''}
                      </div>
                    ))}
                  </div>
                )}

                {isSuperAdmin && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      setVariationTarget(emp);
                      setVariationForm({
                        variationType: 'AMPLIACION_JORNADA',
                        effectiveDate: new Date().toISOString().slice(0, 10),
                        weeklyHours: Number(emp.weeklyHours),
                        contractType: emp.contractType,
                        reason: '',
                      });
                    }}
                  >
                    Registrar Variación Contractual
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Firma Digital HRDocument */}
      <Dialog open={Boolean(signTarget)} onOpenChange={(open) => !open && setSignTarget(null)}>
        <DialogContent onClose={() => setSignTarget(null)} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Firmar Documento Laboral</DialogTitle>
            <DialogDescription>{signTarget?.title}</DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <SignaturePad onSave={handleSignDoc} saveLabel="Firmar y guardar documento" />
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal Nuevo Documento HR */}
      <Dialog open={newDocOpen} onOpenChange={setNewDocOpen}>
        <DialogContent onClose={() => setNewDocOpen(false)} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Subir Documento Laboral</DialogTitle>
            <DialogDescription>
              Contratos, nóminas, certificados de delitos sexuales o títulos habilitantes.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDoc} className="mt-4 space-y-3">
            {employees.length > 0 && (
              <div className="space-y-1">
                <Label className="text-xs">Trabajador</Label>
                <Select
                  value={newDocForm.employeeId}
                  onChange={(e) => setNewDocForm((p) => ({ ...p, employeeId: e.target.value }))}
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeCode} — {e.user.firstName} {e.user.lastName}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-xs">Título</Label>
              <Input
                required
                value={newDocForm.title}
                onChange={(e) => setNewDocForm((p) => ({ ...p, title: e.target.value }))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Categoría</Label>
                <Select
                  value={newDocForm.category}
                  onChange={(e) => setNewDocForm((p) => ({ ...p, category: e.target.value }))}
                >
                  <option value="CONTRATO">Contrato</option>
                  <option value="NOMINA">Nómina</option>
                  <option value="SEX_OFFENDER_CERT">Cert. Delitos Sexuales</option>
                  <option value="LIFEGUARD_LICENSE">Licencia Socorrismo</option>
                  <option value="PRL">Prevención Riesgos</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fecha caducidad (opc.)</Label>
                <Input
                  type="date"
                  value={newDocForm.expiresAt}
                  onChange={(e) => setNewDocForm((p) => ({ ...p, expiresAt: e.target.value }))}
                />
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={newDocForm.isMandatory}
                onChange={(e) => setNewDocForm((p) => ({ ...p, isMandatory: e.target.checked }))}
                className="accent-orange-500"
              />
              Documento obligatorio
            </label>
            <DialogFooter>
              <Button variant="outline" onClick={() => setNewDocOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Guardar Documento</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Nuevo Aviso Interno */}
      <Dialog open={newAlertOpen} onOpenChange={setNewAlertOpen}>
        <DialogContent onClose={() => setNewAlertOpen(false)} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nuevo Aviso Interno / Disciplinario</DialogTitle>
            <DialogDescription>Quedará registrado en el expediente del trabajador.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateNotice} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Trabajador</Label>
                <Select
                  value={newAlertForm.employeeId}
                  onChange={(e) => setNewAlertForm((p) => ({ ...p, employeeId: e.target.value }))}
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.user.firstName} {e.user.lastName}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Severidad</Label>
                <Select
                  value={newAlertForm.severity}
                  onChange={(e) =>
                    setNewAlertForm((p) => ({ ...p, severity: e.target.value as HRAlertSeverity }))
                  }
                >
                  <option value="INFO">Informativo</option>
                  <option value="WARNING">Advertencia</option>
                  <option value="CRITICAL">Crítico</option>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Título *</Label>
              <Input
                required
                value={newAlertForm.title}
                onChange={(e) => setNewAlertForm((p) => ({ ...p, title: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Descripción *</Label>
              <textarea
                rows={3}
                required
                value={newAlertForm.description}
                onChange={(e) => setNewAlertForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full rounded-lg border border-input p-2.5 text-sm"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setNewAlertOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Emitir Aviso</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Variación Contractual */}
      <Dialog
        open={Boolean(variationTarget)}
        onOpenChange={(open) => !open && setVariationTarget(null)}
      >
        <DialogContent onClose={() => setVariationTarget(null)} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar Variación Contractual</DialogTitle>
            <DialogDescription>
              {variationTarget?.user.firstName} {variationTarget?.user.lastName} — recalcula la
              jornada semanal activa.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateVariation} className="mt-4 space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Tipo de variación</Label>
              <Select
                value={variationForm.variationType}
                onChange={(e) =>
                  setVariationForm((p) => ({ ...p, variationType: e.target.value }))
                }
              >
                <option value="AMPLIACION_JORNADA">Ampliación de jornada</option>
                <option value="REDUCCION_JORNADA">Reducción de jornada</option>
                <option value="CAMBIO_CONTRATO">Cambio de modalidad contractual</option>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Fecha efectiva</Label>
                <Input
                  type="date"
                  required
                  value={variationForm.effectiveDate}
                  onChange={(e) =>
                    setVariationForm((p) => ({ ...p, effectiveDate: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Nueva jornada (h/sem)</Label>
                <Input
                  type="number"
                  step="0.5"
                  min={1}
                  max={40}
                  required
                  value={variationForm.weeklyHours}
                  onChange={(e) =>
                    setVariationForm((p) => ({ ...p, weeklyHours: Number(e.target.value) }))
                  }
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Motivo</Label>
              <Input
                value={variationForm.reason}
                onChange={(e) => setVariationForm((p) => ({ ...p, reason: e.target.value }))}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setVariationTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit">Guardar Variación</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
