import * as React from 'react';
import {
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  MessageCircle,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Webhook,
  Zap,
} from 'lucide-react';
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
import { NOTIFICATION_CHANNEL_LABELS, NOTIFICATION_TRIGGER_LABELS } from '@/data/demoSeed';
import { apiClient, buildWhatsAppLink } from '@/lib/api';
import { cn, formatLocalDateTime } from '@/lib/utils';
import type {
  AutomationRule,
  ClientProfile,
  NotificationChannel,
  NotificationLog,
  NotificationSummary,
  NotificationTrigger,
} from '@/types/erp';

type AutomationTab = 'reglas' | 'buzon' | 'prueba' | 'canales';

const CATEGORY_META: Record<string, { label: string; badgeClass: string }> = {
  OPERACIONES: {
    label: 'Operaciones',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  RETENCION: {
    label: 'Retención',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  TESORERIA: {
    label: 'Tesorería',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  CAPTACION: {
    label: 'Captación',
    badgeClass: 'bg-violet-100 text-violet-800 border-violet-200',
  },
  RRHH: {
    label: 'RRHH',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

const CONFIG_KEY_LABELS: Record<string, string> = {
  hoursBefore: 'Horas de antelación',
  daysBeforeExpiry: 'Días antes de caducidad',
  minRemainingSessions: 'Sesiones mínimas restantes',
  graceDays: 'Días de gracia antes de avisar',
  inactiveDays: 'Días sin asistencia',
  windowDays: 'Ventana de días',
  staleHours: 'Horas sin movimiento en pipeline',
  openShiftHours: 'Horas de turno abierto sin salida',
};

const QUICK_TEST_PRESETS: Array<{
  id: string;
  label: string;
  trigger: NotificationTrigger;
  subject: string;
  body: string;
}> = [
  {
    id: 'bienvenida',
    label: 'Bienvenida QR',
    trigger: 'CLIENT_WELCOME',
    subject: '¡Bienvenido/a a ENTRENAR-T! Tu pase QR de acceso',
    body: 'Hola {{firstName}}, ¡te damos la bienvenida a ENTRENAR-T! Presenta tu código QR {{qrToken}} en recepción para acceder a {{venueName}}.',
  },
  {
    id: 'recordatorio',
    label: 'Recordatorio Clase',
    trigger: 'CLASS_REMINDER_24H',
    subject: 'Recordatorio de tu sesión {{serviceName}} | ENTRENAR-T',
    body: 'Hola {{firstName}}, te recordamos tu sesión de {{serviceName}} el {{date}} en {{venueName}}. ¡Te esperamos!',
  },
  {
    id: 'impago',
    label: 'Aviso Impago',
    trigger: 'PAYMENT_OVERDUE_REMINDER',
    subject: 'Recibo pendiente de {{amount}} € — ENTRENAR-T',
    body: 'Hola {{firstName}}, consta un recibo pendiente de {{amount}} € en ENTRENAR-T. Puedes abonarlo en recepción o mediante Bizum.',
  },
  {
    id: 'cumpleanos',
    label: 'Cumpleaños',
    trigger: 'CLIENT_BIRTHDAY',
    subject: '¡Feliz cumpleaños, {{firstName}}! Regalo ENTRENAR-T',
    body: '¡Muchas felicidades, {{firstName}}! Queremos celebrarlo contigo regalándote una sesión de invitado esta semana con tu QR {{qrToken}}.',
  },
  {
    id: 'libre',
    label: 'Libre',
    trigger: 'ACTIVITY_PRE_INFO',
    subject: 'Aviso importante — ENTRENAR-T',
    body: 'Hola {{firstName}}, te contactamos desde ENTRENAR-T para compartir una novedad sobre tu actividad.',
  },
];

export function AutomationsPage() {
  const [activeTab, setActiveTab] = React.useState<AutomationTab>('reglas');
  const [summary, setSummary] = React.useState<NotificationSummary | null>(null);
  const [rules, setRules] = React.useState<AutomationRule[]>([]);
  const [logs, setLogs] = React.useState<NotificationLog[]>([]);
  const [clients, setClients] = React.useState<ClientProfile[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [running, setRunning] = React.useState(false);
  const [forceDemo, setForceDemo] = React.useState(true);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // Tab 1 filters & config modal
  const [categoryFilter, setCategoryFilter] = React.useState<string>('ALL');
  const [editingRule, setEditingRule] = React.useState<AutomationRule | null>(null);
  const [editSchedule, setEditSchedule] = React.useState('');
  const [editSubject, setEditSubject] = React.useState('');
  const [editBody, setEditBody] = React.useState('');
  const [editChannels, setEditChannels] = React.useState<NotificationChannel[]>([]);
  const [editConfig, setEditConfig] = React.useState<Record<string, number | string | boolean>>({});
  const [savingRule, setSavingRule] = React.useState(false);

  // Tab 2 Inbox filters & selection
  const [channelFilter, setChannelFilter] = React.useState<'ALL' | 'EMAIL' | 'WHATSAPP'>('ALL');
  const [inboxQuery, setInboxQuery] = React.useState('');
  const [selectedLog, setSelectedLog] = React.useState<NotificationLog | null>(null);

  // Tab 3 Test sender
  const [testChannel, setTestChannel] = React.useState<'EMAIL' | 'WHATSAPP' | 'BOTH'>('BOTH');
  const [testClientId, setTestClientId] = React.useState('');
  const [testName, setTestName] = React.useState('');
  const [testEmail, setTestEmail] = React.useState('');
  const [testPhone, setTestPhone] = React.useState('');
  const [testPresetId, setTestPresetId] = React.useState('bienvenida');
  const [testTrigger, setTestTrigger] = React.useState<NotificationTrigger>('CLIENT_WELCOME');
  const [testSubject, setTestSubject] = React.useState(QUICK_TEST_PRESETS[0].subject);
  const [testBody, setTestBody] = React.useState(QUICK_TEST_PRESETS[0].body);
  const [sendingTest, setSendingTest] = React.useState(false);
  const [lastTestWhatsappUrl, setLastTestWhatsappUrl] = React.useState<string | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, rulesList, logsList, clientsList] = await Promise.all([
        apiClient.getNotificationSummary(),
        apiClient.listAutomationRules(),
        apiClient.listNotificationLogs(),
        apiClient.listClients().catch(() => []),
      ]);
      setSummary(sumRes);
      setRules(rulesList);
      setLogs(logsList);
      setClients(clientsList);
      setSelectedLog((prev) =>
        prev ? logsList.find((l) => l.id === prev.id) || logsList[0] || null : logsList[0] || null,
      );
      if (clientsList.length > 0 && !testClientId) {
        const first = clientsList[0];
        setTestClientId(first.id);
        setTestName(`${first.firstName} ${first.lastName}`);
        setTestEmail(first.email || '');
        setTestPhone(first.phone || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando automatizaciones');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRunAutomations = async (ruleCode?: string) => {
    setRunning(true);
    setError(null);
    try {
      const res = await apiClient.runAutomations({
        ruleCode,
        forceDemo: ruleCode ? true : forceDemo,
      });
      const executedCount = Array.isArray(res.executedRules)
        ? res.executedRules.length
        : Number(res.executedRules || 0);
      setFeedback(
        ruleCode
          ? `Regla ejecutada en Sandbox: ${res.totalGenerated} notificaciones generadas (${res.byChannel.EMAIL || 0} Email · ${res.byChannel.WHATSAPP || 0} WhatsApp).`
          : `Piloto Automático ejecutado (${executedCount} reglas): ${res.totalGenerated} envíos demo generados.`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo ejecutar el piloto automático');
    } finally {
      setRunning(false);
    }
  };

  const handleToggleRule = async (rule: AutomationRule) => {
    setError(null);
    try {
      const updated = await apiClient.updateAutomationRule(rule.id, {
        isEnabled: !rule.isEnabled,
      });
      setRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      const nextSummary = await apiClient.getNotificationSummary();
      setSummary(nextSummary);
      setFeedback(
        `Regla "${rule.name}" ${updated.isEnabled ? 'activada' : 'pausada'} correctamente.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando la regla');
    }
  };

  const openConfigModal = (rule: AutomationRule) => {
    setEditingRule(rule);
    setEditSchedule(rule.scheduleLabel);
    setEditSubject(rule.subjectTemplate || '');
    setEditBody(rule.bodyTemplate);
    setEditChannels([...rule.channels]);
    setEditConfig({ ...(rule.configJson || {}) });
  };

  const handleSaveRuleConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule) return;
    setSavingRule(true);
    setError(null);
    try {
      await apiClient.updateAutomationRule(editingRule.id, {
        scheduleLabel: editSchedule,
        subjectTemplate: editSubject || null,
        bodyTemplate: editBody,
        channels: editChannels.length > 0 ? editChannels : ['EMAIL'],
        configJson: editConfig,
      });
      setEditingRule(null);
      setFeedback(`Plantilla y umbrales guardados para "${editingRule.name}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando configuración');
    } finally {
      setSavingRule(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingTest(true);
    setError(null);
    setLastTestWhatsappUrl(null);
    try {
      const res = await apiClient.sendTestNotification({
        channel: testChannel,
        clientId: testClientId || undefined,
        recipientName: testName.trim() || undefined,
        recipientEmail: testEmail.trim() || undefined,
        recipientPhone: testPhone.trim() || undefined,
        trigger: testTrigger,
        subject: testSubject.trim() || undefined,
        body: testBody.trim(),
      });
      if (res.whatsappUrl) setLastTestWhatsappUrl(res.whatsappUrl);
      setFeedback(
        `Prueba demo registrada (${res.logs.length} envío${res.logs.length === 1 ? '' : 's'} en Sandbox). Puedes inspeccionarla en el Buzón Demo.`,
      );
      await loadAll();
      if (res.logs[0]) setSelectedLog(res.logs[0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error enviando prueba demo');
    } finally {
      setSendingTest(false);
    }
  };

  const filteredRules = rules.filter(
    (r) => categoryFilter === 'ALL' || r.category === categoryFilter,
  );

  const filteredLogs = logs.filter((l) => {
    if (channelFilter !== 'ALL' && l.channel !== channelFilter) return false;
    if (inboxQuery.trim()) {
      const q = inboxQuery.trim().toLowerCase();
      const hay = `${l.recipientEmail || ''} ${l.recipientPhone || ''} ${l.subject || ''} ${l.bodyRendered} ${l.client ? `${l.client.firstName} ${l.client.lastName}` : ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const tabs: Array<{ id: AutomationTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'reglas', label: `Piloto Automático (${rules.length} Reglas)`, icon: Zap },
    { id: 'buzon', label: `Buzón Demo (${logs.length})`, icon: Mail },
    { id: 'prueba', label: 'Enviar Prueba (Email / WhatsApp)', icon: Send },
    { id: 'canales', label: 'Canales y Paso a Producción', icon: Webhook },
  ];

  const selectedRecipientName =
    (selectedLog?.metadataJson?.recipientName as string | undefined) ||
    (selectedLog?.client
      ? `${selectedLog.client.firstName} ${selectedLog.client.lastName}`
      : selectedLog?.recipientEmail || selectedLog?.recipientPhone || 'Destinatario Demo');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Piloto Automático y Notificaciones Demo
              </h1>
              <Badge variant="warning" className="gap-1 border-amber-300 bg-amber-50 text-amber-900">
                <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                Modo Demo / Sandbox Activo
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Orquestación automática de recordatorios, retención, cobros e ITSS sin enviar correos o mensajes reales hasta activar credenciales de producción.
            </p>
          </div>

          <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={forceDemo}
                onChange={(e) => setForceDemo(e.target.checked)}
                className="accent-orange-500"
              />
              Forzar simulación de prueba
            </label>
            <Button
              onClick={() => void handleRunAutomations()}
              disabled={running}
              className="gap-2"
            >
              {running ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {running ? 'Ejecutando...' : 'Ejecutar Piloto Automático Ahora'}
            </Button>
          </div>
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

      {/* 4 KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Reglas Activas</CardTitle>
            <Zap className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {summary ? `${summary.activeRules}/${summary.totalRules}` : '...'}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Automatizaciones encendidas</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Emails Demo</CardTitle>
            <Mail className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {summary ? summary.byChannel.EMAIL : '...'}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Entregados en Buzón Sandbox</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">WhatsApps Demo</CardTitle>
            <MessageCircle className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {summary ? summary.byChannel.WHATSAPP : '...'}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Listos con enlace wa.me</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Última Ejecución</CardTitle>
            <Clock className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-bold text-foreground">
              {summary?.lastRunAt ? formatLocalDateTime(summary.lastRunAt) : 'Sin ejecutar'}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Hoy en Sandbox: {summary ? summary.sentToday : 0} envíos
            </p>
          </CardContent>
        </Card>
      </div>

      {feedback && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            {feedback}
          </span>
          <div className="flex items-center gap-3">
            {activeTab !== 'buzon' && (
              <button
                type="button"
                className="text-xs font-semibold text-emerald-800 underline"
                onClick={() => setActiveTab('buzon')}
              >
                Abrir Buzón Demo
              </button>
            )}
            <button
              type="button"
              className="text-xs font-semibold underline"
              onClick={() => setFeedback(null)}
            >
              Ocultar
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* TAB 1: 8 REGLAS PILOTO AUTOMÁTICO */}
      {activeTab === 'reglas' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'ALL', label: 'Todas' },
              { id: 'OPERACIONES', label: 'Operaciones' },
              { id: 'RETENCION', label: 'Retención' },
              { id: 'TESORERIA', label: 'Tesorería' },
              { id: 'CAPTACION', label: 'Captación' },
              { id: 'RRHH', label: 'RRHH' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  categoryFilter === cat.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {loading ? (
            <Card className="h-64 animate-pulse bg-muted/40" />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredRules.map((rule) => {
                const catMeta = CATEGORY_META[rule.category] || {
                  label: rule.category,
                  badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
                };
                return (
                  <Card
                    key={rule.id}
                    className={cn(!rule.isEnabled && 'opacity-75 bg-muted/20')}
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className={catMeta.badgeClass}>
                            {catMeta.label}
                          </Badge>
                          <Badge variant="secondary" className="text-[11px]">
                            {rule.scheduleLabel}
                          </Badge>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={rule.isEnabled}
                          aria-label={`Alternar regla ${rule.name}`}
                          onClick={() => void handleToggleRule(rule)}
                          className={cn(
                            'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors',
                            rule.isEnabled
                              ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                              : 'border-slate-300 bg-slate-100 text-slate-600',
                          )}
                        >
                          <span
                            className={cn(
                              'h-2 w-2 rounded-full',
                              rule.isEnabled ? 'bg-emerald-600' : 'bg-slate-400',
                            )}
                          />
                          {rule.isEnabled ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <CardTitle className="pt-1.5 text-base">{rule.name}</CardTitle>
                      <CardDescription>{rule.description}</CardDescription>
                    </CardHeader>

                    <CardContent className="space-y-3 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {rule.channels.map((ch) => (
                          <Badge
                            key={ch}
                            variant="outline"
                            className={cn(
                              'gap-1',
                              ch === 'WHATSAPP' && 'border-emerald-200 bg-emerald-50 text-emerald-800',
                              ch === 'EMAIL' && 'border-sky-200 bg-sky-50 text-sky-800',
                            )}
                          >
                            {ch === 'EMAIL' && <Mail className="h-3 w-3" />}
                            {ch === 'WHATSAPP' && <MessageCircle className="h-3 w-3" />}
                            {NOTIFICATION_CHANNEL_LABELS[ch] || ch}
                          </Badge>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                        <span>
                          Última ejecución: <strong className="text-foreground">{rule.lastRunCount}</strong>
                        </span>
                        <span>
                          Total enviados: <strong className="text-foreground">{rule.totalSentCount}</strong>
                        </span>
                        <span>
                          {rule.lastRunAt ? formatLocalDateTime(rule.lastRunAt) : 'Sin ejecutar'}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleRunAutomations(rule.code)}
                          disabled={running}
                          className="gap-1.5"
                        >
                          <Play className="h-3.5 w-3.5 text-orange-600" />
                          Probar regla ahora
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => openConfigModal(rule)}
                          className="gap-1.5"
                        >
                          <Settings2 className="h-3.5 w-3.5" />
                          Configurar
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BUZÓN DEMO */}
      {activeTab === 'buzon' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'ALL' as const, label: 'Todos' },
                  { id: 'EMAIL' as const, label: 'Email' },
                  { id: 'WHATSAPP' as const, label: 'WhatsApp' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setChannelFilter(f.id)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                      channelFilter === f.id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted',
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={inboxQuery}
                  onChange={(e) => setInboxQuery(e.target.value)}
                  placeholder="Buscar destinatario, asunto o texto..."
                  className="pl-9"
                />
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Lista izquierda */}
            <div className="min-w-0 space-y-2.5 lg:col-span-5">
              {filteredLogs.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-xs text-muted-foreground">
                    No hay mensajes en el Buzón Demo con el filtro actual. Pulsa «Ejecutar Piloto Automático Ahora» para generar simulaciones.
                  </CardContent>
                </Card>
              ) : (
                filteredLogs.map((log) => {
                  const isSel = selectedLog?.id === log.id;
                  const recipientDisplay =
                    (log.metadataJson?.recipientName as string | undefined) ||
                    (log.client ? `${log.client.firstName} ${log.client.lastName}` : null) ||
                    log.recipientEmail ||
                    log.recipientPhone ||
                    'Destinatario Demo';

                  return (
                    <button
                      key={log.id}
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className={cn(
                        'w-full rounded-xl border bg-card p-3.5 text-left transition-all hover:border-orange-300',
                        isSel && 'border-orange-500 ring-1 ring-orange-400 shadow-sm',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              'gap-1 text-[10px]',
                              log.channel === 'EMAIL' && 'border-sky-200 bg-sky-50 text-sky-800',
                              log.channel === 'WHATSAPP' &&
                                'border-emerald-200 bg-emerald-50 text-emerald-800',
                            )}
                          >
                            {log.channel === 'EMAIL' ? (
                              <Mail className="h-3 w-3" />
                            ) : (
                              <MessageCircle className="h-3 w-3" />
                            )}
                            {NOTIFICATION_CHANNEL_LABELS[log.channel] || log.channel}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            {NOTIFICATION_TRIGGER_LABELS[log.trigger] || log.trigger}
                          </Badge>
                        </div>
                        <span className="whitespace-nowrap text-[10px] text-muted-foreground">
                          {formatLocalDateTime(log.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 truncate text-xs font-semibold text-foreground">
                        {recipientDisplay}
                      </p>
                      {log.subject && (
                        <p className="truncate text-[11px] font-medium text-foreground/80">
                          {log.subject}
                        </p>
                      )}
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                        {log.bodyRendered}
                      </p>
                    </button>
                  );
                })
              )}
            </div>

            {/* Previsualización derecha */}
            <div className="min-w-0 lg:col-span-7">
              {!selectedLog ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-16 text-center text-sm text-muted-foreground">
                    <BellRing className="mb-2 h-8 w-8 text-muted-foreground/40" />
                    Selecciona un mensaje de la izquierda para previsualizarlo.
                  </CardContent>
                </Card>
              ) : selectedLog.channel === 'WHATSAPP' ? (
                <Card className="overflow-hidden border-emerald-200 shadow-sm">
                  <div className="flex items-center justify-between bg-[#075E54] px-4 py-3 text-white">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-400/20 font-bold text-white">
                        ET
                      </div>
                      <div>
                        <p className="text-sm font-bold leading-tight">{selectedRecipientName}</p>
                        <p className="text-[11px] text-emerald-100">
                          {selectedLog.recipientPhone || '+34 600 100 004'} · Canal WhatsApp Demo
                        </p>
                      </div>
                    </div>
                    <Badge className="border-emerald-300/40 bg-emerald-700 text-white">
                      Entregado en Sandbox
                    </Badge>
                  </div>

                  <CardContent className="space-y-4 bg-[#EFEAE2] p-5">
                    <div className="ml-auto max-w-lg rounded-2xl rounded-tr-sm bg-[#D9FDD3] p-3.5 text-sm text-slate-900 shadow-sm">
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {selectedLog.bodyRendered}
                      </p>
                      <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-emerald-800">
                        <span>{formatLocalDateTime(selectedLog.createdAt)}</span>
                        <CheckCheck className="h-3.5 w-3.5 text-sky-600" />
                        <span className="font-semibold">Demo</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white/95 p-3 text-xs">
                      <span className="text-muted-foreground">
                        Disparador:{' '}
                        <strong className="text-foreground">
                          {NOTIFICATION_TRIGGER_LABELS[selectedLog.trigger] || selectedLog.trigger}
                        </strong>
                      </span>
                      <a
                        href={
                          selectedLog.whatsappUrl ||
                          buildWhatsAppLink(selectedLog.recipientPhone, selectedLog.bodyRendered)
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          buttonVariants({ size: 'sm' }),
                          'gap-1.5 bg-emerald-600 hover:bg-emerald-700',
                        )}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Probar en WhatsApp real (wa.me)
                      </a>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card className="overflow-hidden border-sky-200 shadow-sm">
                  <CardHeader className="border-b bg-slate-50/90">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="info" className="gap-1">
                        <Mail className="h-3 w-3" />
                        Entregado en Sandbox
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {formatLocalDateTime(selectedLog.createdAt)}
                      </span>
                    </div>
                    <CardTitle className="pt-2 text-lg">
                      {selectedLog.subject || 'Notificación ENTRENAR-T'}
                    </CardTitle>
                    <div className="space-y-1 pt-1 text-xs text-muted-foreground">
                      <p>
                        <strong className="text-foreground">De:</strong> ENTRENAR-T
                        {' <notificaciones@entrenar-t.es>'}
                      </p>
                      <p>
                        <strong className="text-foreground">Para:</strong> {selectedRecipientName} (
                        {selectedLog.recipientEmail || 'cliente@entrenar-t.es'})
                      </p>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 p-6">
                    <div className="overflow-hidden rounded-xl border bg-white">
                      <div className="bg-slate-900 px-5 py-3 text-white">
                        <p className="text-sm font-bold tracking-wide text-orange-400">
                          ENTRENAR-T · ERP Deportivo Integral
                        </p>
                      </div>
                      <div className="p-5 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
                        {selectedLog.bodyRendered}
                      </div>
                      <div className="border-t bg-slate-50 px-5 py-3 text-[11px] text-slate-500">
                        Mensaje simulado en Modo Demo Sandbox ({selectedLog.status}). En producción se despacha vía SMTP / Resend corporativo.
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ENVIAR PRUEBA */}
      {activeTab === 'prueba' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-orange-500" />
                Simulador de Envío Demo (Email y WhatsApp)
              </CardTitle>
              <CardDescription>
                Envía un mensaje de prueba al instante y visualízalo en el Buzón Demo o en WhatsApp real.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSendTest} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Canal de envío</Label>
                    <Select
                      value={testChannel}
                      onChange={(e) =>
                        setTestChannel(e.target.value as 'EMAIL' | 'WHATSAPP' | 'BOTH')
                      }
                    >
                      <option value="BOTH">Ambos (Email + WhatsApp)</option>
                      <option value="EMAIL">Solo Email Demo</option>
                      <option value="WHATSAPP">Solo WhatsApp Demo</option>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Plantilla rápida</Label>
                    <Select
                      value={testPresetId}
                      onChange={(e) => {
                        const preset = QUICK_TEST_PRESETS.find((p) => p.id === e.target.value);
                        setTestPresetId(e.target.value);
                        if (preset) {
                          setTestTrigger(preset.trigger);
                          setTestSubject(preset.subject);
                          setTestBody(preset.body);
                        }
                      }}
                    >
                      {QUICK_TEST_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Cliente CRM (autocompleta datos) o entrada manual</Label>
                  <Select
                    value={testClientId}
                    onChange={(e) => {
                      const c = clients.find((item) => item.id === e.target.value);
                      setTestClientId(e.target.value);
                      if (c) {
                        setTestName(`${c.firstName} ${c.lastName}`);
                        setTestEmail(c.email || '');
                        setTestPhone(c.phone || '');
                      }
                    }}
                  >
                    <option value="">Entrada manual personalizada</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.firstName} {c.lastName} ({c.email || c.phone || 'sin contacto'})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Nombre destinatario</Label>
                    <Input
                      value={testName}
                      onChange={(e) => setTestName(e.target.value)}
                      placeholder="Ej: Elena Navarro"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Email</Label>
                    <Input
                      type="email"
                      value={testEmail}
                      onChange={(e) => setTestEmail(e.target.value)}
                      placeholder="correo@ejemplo.es"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Teléfono WhatsApp</Label>
                    <Input
                      value={testPhone}
                      onChange={(e) => setTestPhone(e.target.value)}
                      placeholder="+34 600 100 004"
                    />
                  </div>
                </div>

                {(testChannel === 'EMAIL' || testChannel === 'BOTH') && (
                  <div className="space-y-1">
                    <Label className="text-xs">Asunto del Email</Label>
                    <Input
                      value={testSubject}
                      onChange={(e) => setTestSubject(e.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <Label className="text-xs">Contenido del mensaje *</Label>
                  <textarea
                    rows={4}
                    required
                    value={testBody}
                    onChange={(e) => setTestBody(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background p-3 text-sm"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Variables soportadas: <code>{'{{firstName}}'}</code>, <code>{'{{qrToken}}'}</code>,{' '}
                    <code>{'{{venueName}}'}</code>, <code>{'{{serviceName}}'}</code>, <code>{'{{amount}}'}</code>,{' '}
                    <code>{'{{date}}'}</code>.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button type="submit" disabled={sendingTest} className="gap-1.5">
                    <Send className="h-4 w-4" />
                    {sendingTest ? 'Enviando...' : 'Enviar Prueba Demo'}
                  </Button>
                  {lastTestWhatsappUrl && (
                    <a
                      href={lastTestWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        buttonVariants({ variant: 'outline', size: 'sm' }),
                        'gap-1.5 text-emerald-700',
                      )}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Abrir WhatsApp (wa.me)
                    </a>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-base">Vista Previa en Tiempo Real</CardTitle>
              <CardDescription>
                Simulación instantánea del mensaje antes de registrarlo en el Buzón Demo.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border bg-slate-50 p-4 text-xs space-y-2">
                <p className="font-semibold text-foreground">
                  Para: {testName || 'Destinatario'} ({testEmail || testPhone || 'Sin contacto'})
                </p>
                {(testChannel === 'EMAIL' || testChannel === 'BOTH') && (
                  <p className="text-muted-foreground">
                    <strong>Asunto:</strong> {testSubject}
                  </p>
                )}
                <div className="rounded-lg border bg-white p-3 text-sm text-foreground whitespace-pre-wrap">
                  {testBody}
                </div>
              </div>
              <Button
                variant="outline"
                onClick={() => setActiveTab('buzon')}
                className="w-full gap-1.5"
              >
                <Mail className="h-4 w-4" />
                Ir al Buzón Demo ({logs.length} mensajes)
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: CANALES Y PASO A PRODUCCIÓN */}
      {activeTab === 'canales' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
            <strong>Modo Demo Seguro activo:</strong> ningún cliente real recibe correos ni mensajes mientras{' '}
            <code>NOTIFICATION_MODE</code> permanezca en <code>demo</code>. Al pasar a producción, basta con definir las credenciales en <code>backend/.env</code> sin cambiar código.
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {(summary?.integrations || []).map((intg) => (
              <Card key={intg.id || intg.key || intg.name}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline">{intg.channel || intg.key || 'INTEGRACIÓN'}</Badge>
                    <Badge variant={intg.status === 'READY' ? 'info' : 'warning'}>
                      {intg.status === 'DEMO_SANDBOX' ? 'Modo Demo Seguro' : 'Listo para Conectar'}
                    </Badge>
                  </div>
                  <CardTitle className="pt-1 text-base">{intg.name}</CardTitle>
                  <CardDescription>
                    {intg.description || 'Conector preparado para paso a producción.'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <p className="font-semibold text-muted-foreground">Variables de entorno requeridas:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(intg.envVars ?? intg.requiredEnv ?? []).map((v) => (
                      <code key={v} className="rounded bg-muted px-2 py-0.5 font-mono text-[11px]">
                        {v}
                      </code>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* MODAL CONFIGURAR REGLA */}
      <Dialog open={Boolean(editingRule)} onOpenChange={(open) => !open && setEditingRule(null)}>
        <DialogContent onClose={() => setEditingRule(null)} className="max-w-xl">
          {editingRule && (
            <>
              <DialogHeader>
                <DialogTitle>Configurar plantilla y umbrales</DialogTitle>
                <DialogDescription>{editingRule.name}</DialogDescription>
              </DialogHeader>

              <form onSubmit={handleSaveRuleConfig} className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Frecuencia / Horario</Label>
                    <Input
                      value={editSchedule}
                      onChange={(e) => setEditSchedule(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Canales activos</Label>
                    <div className="flex flex-wrap gap-2 pt-1.5">
                      {(['EMAIL', 'WHATSAPP', 'IN_APP'] as NotificationChannel[]).map((ch) => {
                        const checked = editChannels.includes(ch);
                        return (
                          <label
                            key={ch}
                            className="flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setEditChannels((prev) => [...prev, ch]);
                                } else {
                                  setEditChannels((prev) => prev.filter((item) => item !== ch));
                                }
                              }}
                              className="accent-orange-500"
                            />
                            {NOTIFICATION_CHANNEL_LABELS[ch]}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {Object.keys(editConfig).length > 0 && (
                  <div className="grid gap-3 rounded-xl border bg-muted/30 p-3 sm:grid-cols-2">
                    {Object.entries(editConfig).map(([k, val]) => (
                      <div key={k} className="space-y-1">
                        <Label className="text-xs">{CONFIG_KEY_LABELS[k] || k}</Label>
                        <Input
                          type={typeof val === 'number' ? 'number' : 'text'}
                          value={String(val)}
                          onChange={(e) =>
                            setEditConfig((prev) => ({
                              ...prev,
                              [k]:
                                typeof val === 'number'
                                  ? Number(e.target.value)
                                  : e.target.value,
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1">
                  <Label className="text-xs">Asunto (Email)</Label>
                  <Input
                    value={editSubject}
                    onChange={(e) => setEditSubject(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Cuerpo de plantilla</Label>
                  <textarea
                    rows={4}
                    required
                    value={editBody}
                    onChange={(e) => setEditBody(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background p-2.5 text-sm"
                  />
                </div>

                <DialogFooter>
                  <Button variant="outline" onClick={() => setEditingRule(null)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={savingRule}>
                    {savingRule ? 'Guardando...' : 'Guardar configuración'}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
