import * as React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  FileWarning,
  HelpCircle,
  History,
  Lock,
  MapPin,
  Play,
  ShieldCheck,
  Square,
} from 'lucide-react';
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
import { TIME_ENTRY_TYPE_LABELS } from '@/data/demoSeed';
import { ApiError, apiClient } from '@/lib/api';
import { formatLocalDateTime } from '@/lib/utils';
import type {
  TimeEntry,
  TimeEntryRectification,
  TimeEntryType,
  TodayClockStatus,
  Venue,
  WorkDayState,
} from '@/types/erp';

const STATE_META: Record<WorkDayState, { label: string; badgeClass: string }> = {
  NOT_STARTED: {
    label: 'Jornada sin iniciar',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
  },
  WORKING: {
    label: 'Trabajando',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  PAUSED: {
    label: 'En pausa',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  FINISHED: {
    label: 'Jornada finalizada',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
};

function formatMinutesAsClock(totalMins: number): string {
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}

export function TimeClockPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [now, setNow] = React.useState<Date>(() => new Date());
  const [todayStatus, setTodayStatus] = React.useState<TodayClockStatus | null>(null);
  const [recentEntries, setRecentEntries] = React.useState<TimeEntry[]>([]);
  const [rectifications, setRectifications] = React.useState<TimeEntryRectification[]>([]);
  const [venues, setVenues] = React.useState<Venue[]>([]);
  const [selectedVenueId, setSelectedVenueId] = React.useState<string>('');
  const [useGeo, setUseGeo] = React.useState<boolean>(false);
  const [clockNotes, setClockNotes] = React.useState<string>('');
  const [loading, setLoading] = React.useState(true);
  const [clocking, setClocking] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [helpOpen, setHelpOpen] = React.useState(false);

  // Rectification modal
  const [rectTarget, setRectTarget] = React.useState<TimeEntry | null>(null);
  const [rectTime, setRectTime] = React.useState('');
  const [rectType, setRectType] = React.useState<TimeEntryType>('CLOCK_IN');
  const [rectReason, setRectReason] = React.useState('');
  const [submittingRect, setSubmittingRect] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [status, entries, rects, catalog] = await Promise.all([
        apiClient
          .getTodayClockStatus()
          .catch((err) => (err instanceof ApiError && err.status === 404 ? null : Promise.reject(err))),
        apiClient.listTimeEntries(),
        apiClient.listRectifications(),
        apiClient.getCatalog(),
      ]);
      setTodayStatus(status);
      setRecentEntries(entries.slice(0, 20));
      setRectifications(rects);
      setVenues(catalog.venues);
      if (!selectedVenueId && status?.employee?.primaryVenueId) {
        setSelectedVenueId(status.employee.primaryVenueId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el control horario.');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleClockAction = async (entryType: TimeEntryType) => {
    setClocking(true);
    setError(null);
    try {
      let coords: { latitude?: number; longitude?: number } = {};
      if (useGeo && 'geolocation' in navigator) {
        coords = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) =>
              resolve({
                latitude: Number(pos.coords.latitude.toFixed(6)),
                longitude: Number(pos.coords.longitude.toFixed(6)),
              }),
            () => resolve({}),
            { timeout: 3000 },
          );
        });
      }

      const created = await apiClient.clockTimeEntry({
        entryType,
        method: 'WEB_PORTAL',
        venueId: selectedVenueId || null,
        latitude: coords.latitude ?? null,
        longitude: coords.longitude ?? null,
        notes: clockNotes.trim() || null,
      });

      setClockNotes('');
      setFeedback(
        `Fichaje inmutable registrado: ${TIME_ENTRY_TYPE_LABELS[entryType]} (${new Date(
          created.serverTimestamp,
        ).toLocaleTimeString('es-ES')}) · Hash ${created.integrityHash.slice(0, 12)}...`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al registrar el fichaje.');
    } finally {
      setClocking(false);
    }
  };

  const openRectifyModal = (entry: TimeEntry) => {
    setRectTarget(entry);
    setRectType(entry.entryType);
    const localDt = new Date(entry.serverTimestamp);
    const yyyy = localDt.getFullYear();
    const mm = String(localDt.getMonth() + 1).padStart(2, '0');
    const dd = String(localDt.getDate()).padStart(2, '0');
    const hh = String(localDt.getHours()).padStart(2, '0');
    const min = String(localDt.getMinutes()).padStart(2, '0');
    setRectTime(`${yyyy}-${mm}-${dd}T${hh}:${min}`);
    setRectReason('');
  };

  const handleSubmitRectification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rectTarget || !rectReason.trim()) return;
    setSubmittingRect(true);
    try {
      await apiClient.requestRectification({
        originalEntryId: rectTarget.id,
        requestedTimestamp: new Date(rectTime).toISOString(),
        requestedEntryType: rectType,
        reason: rectReason.trim(),
      });
      setRectTarget(null);
      setFeedback(
        'Solicitud de rectificación registrada (append-only). El fichaje original permanece intacto.',
      );
      await loadAll();
    } finally {
      setSubmittingRect(false);
    }
  };

  const handleReviewRectification = async (
    id: string,
    status: 'APPROVED' | 'REJECTED',
  ) => {
    await apiClient.reviewRectification(id, {
      status,
      reviewNotes:
        status === 'APPROVED'
          ? 'Aprobado por Dirección General'
          : 'Rechazado tras comprobación',
    });
    setFeedback(`Rectificación marcada como ${status === 'APPROVED' ? 'Aprobada' : 'Rechazada'}.`);
    await loadAll();
  };

  const state = todayStatus?.state || 'NOT_STARTED';
  const allowed = todayStatus?.allowedNextTypes || ['CLOCK_IN'];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Fichaje Laboral Inmutable (RDL 8/2019)
            </h1>
            <Badge variant="outline" className="gap-1 border-emerald-300 bg-emerald-50 text-emerald-800">
              <Lock className="h-3 w-3" />
              SHA-256 Encadenado
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Registro horario oficial de entrada, pausas y salida con conservación legal de 4 años.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setHelpOpen((v) => !v)}
          className="gap-1.5 self-start"
        >
          <HelpCircle className="h-4 w-4 text-orange-600" />
          Ayuda Rápida
          {helpOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
      </div>

      {helpOpen && (
        <Card className="border-sky-200 bg-sky-50/60">
          <CardContent className="grid gap-3 p-4 text-xs text-sky-950 sm:grid-cols-3">
            <div>
              <p className="font-bold">1. Secuencia de jornada</p>
              <p className="mt-1">
                Inicia jornada al llegar, usa Pausa / Reanudar en descansos no retribuidos y
                pulsa Finalizar al terminar.
              </p>
            </div>
            <div>
              <p className="font-bold">2. Inmutabilidad estricta</p>
              <p className="mt-1">
                Ningún fichaje puede editarse ni borrarse. Cada evento sella la hora del servidor y
                un hash SHA-256 encadenado.
              </p>
            </div>
            <div>
              <p className="font-bold">3. Errores u olvidos</p>
              <p className="mt-1">
                Si cometiste un error, pulsa «Solicitar Rectificación» sobre el fichaje: quedará
                traza append-only para revisión de Dirección.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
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
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Reloj en vivo + Panel de Fichaje */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-7">
          <div className="h-2 w-full bg-gradient-to-r from-orange-500 via-amber-500 to-emerald-500" />
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardDescription className="capitalize">
                  {now.toLocaleDateString('es-ES', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </CardDescription>
                <p className="mt-1 font-mono text-4xl font-extrabold tracking-tight text-foreground">
                  {now.toLocaleTimeString('es-ES')}
                </p>
              </div>
              <div className="text-right">
                <Badge variant="outline" className={STATE_META[state].badgeClass}>
                  {STATE_META[state].label}
                </Badge>
                <p className="mt-2 text-xs text-muted-foreground">Neto trabajado hoy</p>
                <p className="text-xl font-bold text-foreground">
                  {loading ? '...' : formatMinutesAsClock(todayStatus?.workedMinutes || 0)}
                </p>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Sede de fichaje (opcional)</Label>
                <Select
                  value={selectedVenueId}
                  onChange={(e) => setSelectedVenueId(e.target.value)}
                >
                  <option value="">Sin especificar sede</option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Nota de turno (opcional)</Label>
                <Input
                  value={clockNotes}
                  onChange={(e) => setClockNotes(e.target.value)}
                  placeholder="Ej: Apertura piscina o desplazamiento"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={useGeo}
                onChange={(e) => setUseGeo(e.target.checked)}
                className="accent-orange-500"
              />
              <MapPin className="h-3.5 w-3.5 text-orange-500" />
              Adjuntar geolocalización GPS al fichaje (útil en Lugar Variable / Eventos)
            </label>

            {/* 4 Botones Táctiles */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Button
                size="lg"
                disabled={!allowed.includes('CLOCK_IN') || clocking}
                onClick={() => handleClockAction('CLOCK_IN')}
                className="h-16 flex-col gap-1 bg-emerald-600 text-xs font-bold hover:bg-emerald-700"
              >
                <Play className="h-5 w-5" />
                Iniciar Jornada
              </Button>

              <Button
                size="lg"
                variant="outline"
                disabled={!allowed.includes('PAUSE_START') || clocking}
                onClick={() => handleClockAction('PAUSE_START')}
                className="h-16 flex-col gap-1 border-amber-300 text-xs font-bold text-amber-900 hover:bg-amber-50"
              >
                <Coffee className="h-5 w-5" />
                Pausa
              </Button>

              <Button
                size="lg"
                variant="outline"
                disabled={!allowed.includes('PAUSE_END') || clocking}
                onClick={() => handleClockAction('PAUSE_END')}
                className="h-16 flex-col gap-1 border-sky-300 text-xs font-bold text-sky-900 hover:bg-sky-50"
              >
                <Clock className="h-5 w-5" />
                Reanudar
              </Button>

              <Button
                size="lg"
                variant="destructive"
                disabled={!allowed.includes('CLOCK_OUT') || clocking}
                onClick={() => handleClockAction('CLOCK_OUT')}
                className="h-16 flex-col gap-1 text-xs font-bold"
              >
                <Square className="h-5 w-5" />
                Finalizar Jornada
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Cronología Inmutable de Hoy */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Cronología Inmutable de Hoy
            </CardTitle>
            <CardDescription>
              {todayStatus?.employee
                ? `${todayStatus.employee.employeeCode} · ${
                    todayStatus.employee.user
                      ? `${todayStatus.employee.user.firstName} ${todayStatus.employee.user.lastName}`
                      : todayStatus.employee.fullName || ''
                  }`
                : 'Registro del día en curso'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!todayStatus || todayStatus.entries.length === 0 ? (
              <p className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                Aún no has fichado hoy. Pulsa «Iniciar Jornada» para abrir turno.
              </p>
            ) : (
              todayStatus.entries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-xl border bg-muted/20 p-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{TIME_ENTRY_TYPE_LABELS[entry.entryType]}</Badge>
                      <span className="font-mono font-bold text-foreground">
                        {new Date(entry.serverTimestamp).toLocaleTimeString('es-ES')}
                      </span>
                    </div>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      SHA-256: {entry.integrityHash.slice(0, 16)}...
                    </p>
                    {entry.venue && (
                      <p className="text-[11px] text-muted-foreground">{entry.venue.name}</p>
                    )}
                  </div>

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openRectifyModal(entry)}
                    className="text-xs"
                  >
                    Rectificar
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Histórico Reciente + Rectificaciones */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="h-4 w-4 text-orange-500" />
              Últimos Fichajes Registrados
            </CardTitle>
            <CardDescription>
              Haz clic en «Solicitar Rectificación» si necesitas corregir una hora de forma trazada.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/40 uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Fecha / Hora</th>
                  <th className="px-4 py-2.5">Trabajador</th>
                  <th className="px-4 py-2.5">Evento</th>
                  <th className="px-4 py-2.5">Hash</th>
                  <th className="px-4 py-2.5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {recentEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-muted/30">
                    <td className="px-4 py-2.5 font-mono">
                      {entry.workDate} ·{' '}
                      {new Date(entry.serverTimestamp).toLocaleTimeString('es-ES', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-2.5">
                      {entry.employee
                        ? `${entry.employee.user.firstName} ${entry.employee.user.lastName}`
                        : entry.employeeId}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline">{TIME_ENTRY_TYPE_LABELS[entry.entryType]}</Badge>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-muted-foreground">
                      {entry.integrityHash.slice(0, 10)}...
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        onClick={() => openRectifyModal(entry)}
                      >
                        Solicitar Rectificación
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileWarning className="h-4 w-4 text-amber-600" />
              Bandeja de Rectificaciones (Append-Only)
            </CardTitle>
            <CardDescription>
              Las aprobaciones añaden trazabilidad sin modificar jamás el fichaje original.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {rectifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No hay solicitudes de rectificación.
              </p>
            ) : (
              rectifications.map((r) => (
                <div key={r.id} className="rounded-xl border p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      {r.employee
                        ? `${r.employee.user.firstName} ${r.employee.user.lastName}`
                        : r.employeeId}
                    </span>
                    <Badge
                      variant={
                        r.status === 'APPROVED'
                          ? 'success'
                          : r.status === 'REJECTED'
                            ? 'destructive'
                            : 'warning'
                      }
                    >
                      {r.status}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">{r.reason}</p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    Solicitado: {formatLocalDateTime(r.requestedTimestamp)} (
                    {TIME_ENTRY_TYPE_LABELS[r.requestedEntryType]})
                  </p>
                  {isSuperAdmin && r.status === 'PENDING' && (
                    <div className="flex gap-2 pt-1">
                      <Button
                        size="sm"
                        className="h-7 bg-emerald-600 text-xs hover:bg-emerald-700"
                        onClick={() => handleReviewRectification(r.id, 'APPROVED')}
                      >
                        Aprobar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs text-rose-600"
                        onClick={() => handleReviewRectification(r.id, 'REJECTED')}
                      >
                        Rechazar
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal Solicitar Rectificación */}
      <Dialog open={Boolean(rectTarget)} onOpenChange={(open) => !open && setRectTarget(null)}>
        <DialogContent onClose={() => setRectTarget(null)} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Solicitar Rectificación de Fichaje</DialogTitle>
            <DialogDescription>
              El registro original se mantendrá íntegro. Esta solicitud queda auditada para
              Dirección e Inspección ITSS.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitRectification} className="mt-4 space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Tipo de evento corregido</Label>
              <Select
                value={rectType}
                onChange={(e) => setRectType(e.target.value as TimeEntryType)}
              >
                {Object.entries(TIME_ENTRY_TYPE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Fecha y hora real</Label>
              <Input
                type="datetime-local"
                required
                value={rectTime}
                onChange={(e) => setRectTime(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Motivo obligatorio *</Label>
              <textarea
                rows={3}
                required
                value={rectReason}
                onChange={(e) => setRectReason(e.target.value)}
                placeholder="Explica el motivo de la rectificación..."
                className="w-full rounded-lg border border-input p-2.5 text-sm"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRectTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submittingRect}>
                {submittingRect ? 'Enviando...' : 'Registrar Rectificación'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
