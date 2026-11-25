import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Baby,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  HeartPulse,
  MessageCircle,
  Plus,
  RefreshCw,
  Repeat,
  SlidersHorizontal,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { ExportButtons } from '@/components/shared/ExportButtons';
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
import { BOOKING_STATUS_META } from '@/data/demoSeed';
import { apiClient, buildWhatsAppLink } from '@/lib/api';
import { cn } from '@/lib/utils';
import type {
  ActivityGroup,
  Booking,
  CancelBookingResult,
  ClassSession,
  ClientProfile,
  InstructorSummary,
  Service,
  Venue,
} from '@/types/erp';

type CalendarTab = 'calendario' | 'monitor' | 'grupos';
type CalendarView = 'week' | 'day' | 'list';

const DAY_NAMES_ISO = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

function toLocalDateKey(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayOfWeek(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function formatHourRange(startsAt: string, endsAt: string): string {
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  const fmt = (d: Date) =>
    d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return `${fmt(s)} - ${fmt(e)}`;
}

export function CalendarBookingsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN_RECEPCION';
  const isWorker = user?.role === 'TRABAJADOR';
  const isClient = user?.role === 'CLIENTE';

  const defaultTab: CalendarTab = isWorker ? 'monitor' : 'calendario';
  const paramTab = searchParams.get('tab') as CalendarTab | null;

  const [activeTab, setActiveTab] = React.useState<CalendarTab>(() => {
    if (paramTab === 'monitor' && (isWorker || isAdmin)) return 'monitor';
    if (paramTab === 'grupos' && isAdmin) return 'grupos';
    if (paramTab === 'calendario' && !isWorker) return 'calendario';
    return defaultTab;
  });

  const [venues, setVenues] = React.useState<Venue[]>([]);
  const [services, setServices] = React.useState<Service[]>([]);
  const [instructors, setInstructors] = React.useState<InstructorSummary[]>([]);
  const [clients, setClients] = React.useState<ClientProfile[]>([]);
  const [sessions, setSessions] = React.useState<ClassSession[]>([]);
  const [groups, setGroups] = React.useState<ActivityGroup[]>([]);
  const [myBookings, setMyBookings] = React.useState<Booking[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // Calendar filters
  const [viewMode, setViewMode] = React.useState<CalendarView>('week');
  const [anchorDate, setAnchorDate] = React.useState<Date>(() => new Date());
  const [filterVenueId, setFilterVenueId] = React.useState<string>('ALL');
  const [filterServiceId, setFilterServiceId] = React.useState<string>('ALL');
  const [filterInstructorId, setFilterInstructorId] = React.useState<string>('ALL');
  const [onlyAvailable, setOnlyAvailable] = React.useState<boolean>(false);
  const [showMobileFilters, setShowMobileFilters] = React.useState<boolean>(false);

  // Session detail modal
  const [selectedSession, setSelectedSession] = React.useState<ClassSession | null>(null);
  const [bookingClientId, setBookingClientId] = React.useState<string>('');
  const [bookingMembershipId, setBookingMembershipId] = React.useState<string>('');
  const [submittingBooking, setSubmittingBooking] = React.useState(false);
  const [lastCancelResult, setLastCancelResult] = React.useState<CancelBookingResult | null>(null);

  // Create session modal
  const [createSessionOpen, setCreateSessionOpen] = React.useState(false);
  const [sessionForm, setSessionForm] = React.useState({
    venueId: '',
    serviceId: '',
    instructorId: '',
    title: '',
    date: toLocalDateKey(new Date()),
    startTime: '18:00',
    endTime: '19:00',
    capacity: 10,
    notes: '',
  });

  // Monitor view state
  const [monitorOffset, setMonitorOffset] = React.useState<-1 | 0 | 1>(0);
  const [monitorVenueId, setMonitorVenueId] = React.useState<string>('ALL');
  const [monitorSessions, setMonitorSessions] = React.useState<ClassSession[]>([]);
  const [noteEditor, setNoteEditor] = React.useState<{
    booking: Booking;
    progressNote: string;
    incidentNote: string;
  } | null>(null);

  // Create Group modal
  const [createGroupOpen, setCreateGroupOpen] = React.useState(false);
  const [groupForm, setGroupForm] = React.useState({
    venueId: '',
    serviceId: '',
    instructorId: '',
    code: '',
    name: '',
    level: '',
    maxCapacity: 10,
    dayOfWeek: 1,
    startTime: '18:00',
    endTime: '19:00',
    validFrom: toLocalDateKey(new Date()),
  });

  const monitorDateStr = React.useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + monitorOffset);
    return toLocalDateKey(d);
  }, [monitorOffset]);

  const loadAll = React.useCallback(async (refreshSessionId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const [catalog, instList, sessionsList] = await Promise.all([
        apiClient.getCatalog(),
        apiClient.listInstructors().catch(() => []),
        apiClient.listSessions(),
      ]);
      setVenues(catalog.venues);
      setServices(catalog.services);
      setInstructors(instList);
      setSessions(sessionsList);

      if (catalog.venues.length > 0 && !sessionForm.venueId) {
        const firstVenue = catalog.venues[0];
        const firstSvc = catalog.services.find((s) => s.venueId === firstVenue.id);
        setSessionForm((p) => ({
          ...p,
          venueId: firstVenue.id,
          serviceId: firstSvc?.id || '',
          instructorId: instList[0]?.id || '',
        }));
        setGroupForm((p) => ({
          ...p,
          venueId: firstVenue.id,
          serviceId: firstSvc?.id || '',
          instructorId: instList[0]?.id || '',
        }));
      }

      if (isAdmin || isWorker) {
        const [clientsList, monSessions] = await Promise.all([
          apiClient.listClients().catch(() => []),
          apiClient.getMonitorToday({
            date: monitorDateStr,
            venueId: monitorVenueId !== 'ALL' ? monitorVenueId : undefined,
          }),
        ]);
        setClients(clientsList);
        setMonitorSessions(monSessions);
        if (clientsList.length > 0 && !bookingClientId) {
          setBookingClientId(clientsList[0].id);
        }
      }

      if (isAdmin) {
        const grpList = await apiClient.listActivityGroups().catch(() => []);
        setGroups(grpList);
      }

      if (isClient) {
        const mine = await apiClient.listMyBookings().catch(() => []);
        setMyBookings(mine);
      }

      if (refreshSessionId) {
        const updated = await apiClient.getSessionDetail(refreshSessionId).catch(() => null);
        if (updated) setSelectedSession(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar calendario y sesiones');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, isWorker, isClient, monitorDateStr, monitorVenueId]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  React.useEffect(() => {
    const tab = searchParams.get('tab') as CalendarTab | null;
    if (tab === 'monitor' && (isWorker || isAdmin)) setActiveTab('monitor');
    else if (tab === 'grupos' && isAdmin) setActiveTab('grupos');
    else if (tab === 'calendario') setActiveTab('calendario');
  }, [searchParams, isAdmin, isWorker]);

  const openSessionDetail = async (session: ClassSession) => {
    setLastCancelResult(null);
    setSelectedSession(session);
    try {
      const full = await apiClient.getSessionDetail(session.id);
      setSelectedSession(full);
    } catch {
      // Keep current session object
    }
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    setSubmittingBooking(true);
    setError(null);
    try {
      const created = await apiClient.createBooking({
        sessionId: selectedSession.id,
        clientId: isClient ? undefined : bookingClientId || undefined,
        membershipId: bookingMembershipId || undefined,
      });
      setFeedback(
        created.status === 'LISTA_ESPERA'
          ? `Sesión completa: añadido a Lista de Espera en posición #${created.waitlistPosition || 1}.`
          : 'Reserva confirmada correctamente.',
      );
      await loadAll(selectedSession.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la reserva');
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleCancelBooking = async (booking: Booking) => {
    setError(null);
    try {
      const res = await apiClient.cancelBooking(booking.id);
      setLastCancelResult(res);
      setFeedback(
        res.promotedBooking
          ? `Reserva cancelada (${res.policyResult === 'CANCELADA_TARDIA' ? 'tardía' : 'a tiempo'}). Plaza asignada automáticamente a ${res.promotedBooking.client?.firstName || 'siguiente alumno'}.`
          : `Reserva cancelada (${res.policyResult === 'CANCELADA_TARDIA' ? 'tardía' : 'a tiempo'}).`,
      );
      await loadAll(selectedSession?.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cancelar la reserva');
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const startsAt = new Date(`${sessionForm.date}T${sessionForm.startTime}:00`).toISOString();
      const endsAt = new Date(`${sessionForm.date}T${sessionForm.endTime}:00`).toISOString();
      await apiClient.createSession({
        venueId: sessionForm.venueId,
        serviceId: sessionForm.serviceId,
        instructorId: sessionForm.instructorId || null,
        title: sessionForm.title,
        startsAt,
        endsAt,
        capacity: Number(sessionForm.capacity),
        notes: sessionForm.notes || null,
      });
      setCreateSessionOpen(false);
      setFeedback(`Sesión "${sessionForm.title}" creada.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la sesión');
    }
  };

  const handleAttendanceTap = async (
    booking: Booking,
    status: 'ASISTIDA' | 'NO_SHOW' | 'RESERVADA',
  ) => {
    await apiClient.updateBookingAttendance(booking.id, { status });
    setFeedback(
      `Asistencia actualizada a ${status === 'ASISTIDA' ? 'Asistió' : status === 'NO_SHOW' ? 'Falta' : 'Confirmada'}.`,
    );
    await loadAll();
  };

  const handleSaveNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteEditor) return;
    const statusToKeep =
      noteEditor.booking.status === 'ASISTIDA' || noteEditor.booking.status === 'NO_SHOW'
        ? noteEditor.booking.status
        : 'RESERVADA';
    await apiClient.updateBookingAttendance(noteEditor.booking.id, {
      status: statusToKeep,
      progressNote: noteEditor.progressNote.trim() || null,
      incidentNote: noteEditor.incidentNote.trim() || null,
    });
    setNoteEditor(null);
    setFeedback('Nota de evolución e incidencia guardada.');
    await loadAll();
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.createActivityGroup({
      ...groupForm,
      maxCapacity: Number(groupForm.maxCapacity),
      dayOfWeek: Number(groupForm.dayOfWeek),
    });
    setCreateGroupOpen(false);
    setFeedback(`Grupo recurrente "${groupForm.name}" creado.`);
    await loadAll();
  };

  const handleGenerateSessions = async (group: ActivityGroup) => {
    const res = await apiClient.generateGroupSessions(group.id, { weeksAhead: 4 });
    setFeedback(
      `Generadas ${res.createdCount} sesiones para "${group.name}" en las próximas 4 semanas.`,
    );
    await loadAll();
  };

  // Filtered sessions for Calendar tab
  const filteredSessions = sessions.filter((s) => {
    if (filterVenueId !== 'ALL' && s.venueId !== filterVenueId) return false;
    if (filterServiceId !== 'ALL' && s.serviceId !== filterServiceId) return false;
    if (filterInstructorId !== 'ALL' && s.instructorId !== filterInstructorId) return false;
    if (onlyAvailable && (s.availableSpots ?? s.capacity) <= 0) return false;
    return true;
  });

  const weekStart = getMondayOfWeek(anchorDate);
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });

  const anchorDayKey = toLocalDateKey(anchorDate);
  const todayKey = toLocalDateKey(new Date());

  const stepNavigation = (direction: -1 | 1) => {
    const d = new Date(anchorDate);
    d.setDate(d.getDate() + direction * (viewMode === 'day' ? 1 : 7));
    setAnchorDate(d);
  };

  const selectedClientObj = clients.find((c) => c.id === bookingClientId);

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Calendario, Reservas y Asistencia
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Agenda multi-sede codificada por color, lista de espera FIFO automática y control móvil para monitores.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 rounded-xl border bg-card p-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab('calendario');
              setSearchParams({ tab: 'calendario' }, { replace: true });
            }}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
              activeTab === 'calendario'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <CalendarDays className="h-4 w-4" />
            {isClient ? 'Mis Reservas y Horarios' : 'Calendario Multi-Sede'}
          </button>

          {(isWorker || isAdmin) && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('monitor');
                setSearchParams({ tab: 'monitor' }, { replace: true });
              }}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
                activeTab === 'monitor'
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <UserCheck className="h-4 w-4" />
              Vista Monitor (Asistencia)
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('grupos');
                setSearchParams({ tab: 'grupos' }, { replace: true });
              }}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
                activeTab === 'grupos'
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Repeat className="h-4 w-4" />
              Grupos Recurrentes
            </button>
          )}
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

      {/* TAB 1: CALENDARIO MULTI-SEDE */}
      {activeTab === 'calendario' && (
        <div className="space-y-4">
          {isClient && myBookings.length > 0 && (
            <Card className="border-violet-200 bg-violet-50/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Mis Reservas Activas ({myBookings.length})</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {myBookings.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-xs shadow-sm"
                  >
                    <span className="font-semibold">{b.session?.title || 'Sesión'}</span>
                    <Badge variant="outline" className={BOOKING_STATUS_META[b.status].badgeClass}>
                      {BOOKING_STATUS_META[b.status].label}
                      {b.waitlistPosition ? ` #${b.waitlistPosition}` : ''}
                    </Badge>
                    {(b.status === 'RESERVADA' || b.status === 'LISTA_ESPERA') && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-rose-600"
                        onClick={() => handleCancelBooking(b)}
                      >
                        Cancelar
                      </Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Filters Bar */}
          <Card>
            <CardContent className="space-y-4 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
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

                <div className="flex flex-wrap items-center gap-2">
                  <ExportButtons
                    filename="sesiones-calendario-entrenar-t"
                    sheetName="Sesiones"
                    title="Calendario Multi-Sede de Sesiones"
                    columns={[
                      { header: 'Fecha', accessor: (r) => r.startsAt.slice(0, 10) },
                      { header: 'Horario', accessor: (r) => formatHourRange(r.startsAt, r.endsAt) },
                      { header: 'Sede', accessor: (r) => r.venue?.name || '' },
                      { header: 'Sesión', accessor: (r) => r.title },
                      { header: 'Ocupación', accessor: (r) => `${r.confirmedCount ?? 0}/${r.capacity}` },
                      { header: 'Lista Espera', accessor: (r) => r.waitlistCount ?? 0 },
                    ]}
                    rows={filteredSessions}
                  />
                  {isAdmin && (
                    <Button
                      size="sm"
                      onClick={() => setCreateSessionOpen(true)}
                      className="gap-1.5"
                    >
                      <Plus className="h-4 w-4" />
                      Crear Sesión
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowMobileFilters((v) => !v)}
                  className="gap-1.5 md:hidden"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {showMobileFilters ? 'Ocultar filtros' : 'Filtros'}
                </Button>

                <div className="flex rounded-lg border p-0.5 text-xs md:hidden">
                  {[
                    { id: 'week' as const, label: 'Semanal' },
                    { id: 'day' as const, label: 'Diaria' },
                    { id: 'list' as const, label: 'Lista' },
                  ].map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setViewMode(v.id)}
                      className={cn(
                        'rounded-md px-2.5 py-1 font-medium',
                        viewMode === v.id
                          ? 'bg-slate-900 text-white'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                className={cn(
                  'gap-3 md:grid md:grid-cols-4',
                  showMobileFilters ? 'grid' : 'hidden',
                )}
              >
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

                <Select
                  value={filterInstructorId}
                  onChange={(e) => setFilterInstructorId(e.target.value)}
                >
                  <option value="ALL">Todos los monitores</option>
                  {instructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.user.firstName} {inst.user.lastName}
                    </option>
                  ))}
                </Select>

                <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={onlyAvailable}
                    onChange={(e) => setOnlyAvailable(e.target.checked)}
                    className="accent-orange-500"
                  />
                  Solo con plazas libres
                </label>

                <div className="hidden items-center justify-between gap-2 md:flex">
                  <div className="flex rounded-lg border p-0.5 text-xs">
                    {[
                      { id: 'week' as const, label: 'Semanal' },
                      { id: 'day' as const, label: 'Diaria' },
                      { id: 'list' as const, label: 'Lista' },
                    ].map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setViewMode(v.id)}
                        className={cn(
                          'rounded-md px-2.5 py-1 font-medium',
                          viewMode === v.id
                            ? 'bg-slate-900 text-white'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {viewMode !== 'list' && (
                <div className="flex items-center justify-between border-t pt-3">
                  <div className="flex items-center gap-1.5">
                    <Button variant="outline" size="sm" onClick={() => stepNavigation(-1)}>
                      <ChevronLeft className="h-4 w-4" />
                      Anterior
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setAnchorDate(new Date())}
                    >
                      Hoy
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => stepNavigation(1)}>
                      Siguiente
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-xs font-semibold text-foreground">
                    {viewMode === 'week'
                      ? `Semana del ${weekDays[0].toLocaleDateString('es-ES')} al ${weekDays[6].toLocaleDateString('es-ES')}`
                      : anchorDate.toLocaleDateString('es-ES', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                        })}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {loading ? (
            <Card className="h-72 animate-pulse bg-muted/40" />
          ) : viewMode === 'week' ? (
            <div className="grid gap-3 md:grid-cols-7">
              {weekDays.map((day) => {
                const key = toLocalDateKey(day);
                const daySessions = filteredSessions.filter(
                  (s) => toLocalDateKey(s.startsAt) === key,
                );
                const isToday = key === todayKey;
                return (
                  <div
                    key={key}
                    className={cn(
                      'rounded-2xl border bg-card p-2.5 space-y-2 md:min-h-[220px] md:space-y-2.5',
                      isToday && 'border-orange-400 ring-1 ring-orange-300 bg-orange-50/20',
                    )}
                  >
                    <div className="flex items-center justify-between border-b pb-1.5">
                      <span className="text-xs font-bold capitalize text-foreground">
                        {day.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' })}
                      </span>
                      {isToday && (
                        <Badge className="px-1.5 py-0 text-[10px]">Hoy</Badge>
                      )}
                    </div>

                    {daySessions.length === 0 ? (
                      <p className="py-1.5 text-center text-[11px] text-muted-foreground md:py-6">
                        Sin sesiones
                      </p>
                    ) : (
                      daySessions.map((sess) => {
                        const confirmed = sess.confirmedCount ?? 0;
                        const pct = Math.min(100, Math.round((confirmed / Math.max(sess.capacity, 1)) * 100));
                        const color = sess.venue?.colorHex || '#F97316';
                        return (
                          <button
                            key={sess.id}
                            type="button"
                            onClick={() => openSessionDetail(sess)}
                            className="w-full overflow-hidden rounded-xl border bg-white text-left shadow-sm transition-all hover:shadow"
                          >
                            <div className="h-1 w-full" style={{ backgroundColor: color }} />
                            <div className="p-2.5 space-y-1.5">
                              <p className="text-[11px] font-bold text-foreground">
                                {formatHourRange(sess.startsAt, sess.endsAt)}
                              </p>
                              <p className="line-clamp-2 text-xs font-semibold text-foreground">
                                {sess.title}
                              </p>
                              <p className="truncate text-[10px] text-muted-foreground">
                                {sess.instructor
                                  ? `${sess.instructor.user.firstName} ${sess.instructor.user.lastName}`
                                  : 'Monitor por asignar'}
                              </p>
                              <div className="space-y-1 pt-1">
                                <div className="flex justify-between text-[10px] font-medium">
                                  <span>
                                    {confirmed}/{sess.capacity} plazas
                                  </span>
                                  {(sess.waitlistCount ?? 0) > 0 && (
                                    <span className="text-amber-700">
                                      +{sess.waitlistCount} esp.
                                    </span>
                                  )}
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                  <div
                                    className="h-full rounded-full transition-all"
                                    style={{
                                      width: `${pct}%`,
                                      backgroundColor: confirmed >= sess.capacity ? '#EF4444' : color,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {(viewMode === 'day'
                ? filteredSessions.filter((s) => toLocalDateKey(s.startsAt) === anchorDayKey)
                : filteredSessions
              ).map((sess) => {
                const confirmed = sess.confirmedCount ?? 0;
                const color = sess.venue?.colorHex || '#F97316';
                return (
                  <Card key={sess.id} className="overflow-hidden">
                    <div className="h-1.5 w-full" style={{ backgroundColor: color }} />
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline">
                          {new Date(sess.startsAt).toLocaleDateString('es-ES')} ·{' '}
                          {formatHourRange(sess.startsAt, sess.endsAt)}
                        </Badge>
                        <Badge variant={confirmed >= sess.capacity ? 'warning' : 'success'}>
                          {confirmed}/{sess.capacity} plazas
                        </Badge>
                      </div>
                      <CardTitle className="pt-1 text-base">{sess.title}</CardTitle>
                      <CardDescription>{sess.venue?.name}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        {sess.instructor
                          ? `${sess.instructor.user.firstName} ${sess.instructor.user.lastName}`
                          : 'Monitor por asignar'}
                      </span>
                      <Button size="sm" variant="outline" onClick={() => openSessionDetail(sess)}>
                        Ver detalle
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: VISTA MONITOR (ASISTENCIA MÓVIL) */}
      {activeTab === 'monitor' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                {[
                  { offset: -1 as const, label: 'Ayer' },
                  { offset: 0 as const, label: 'Hoy' },
                  { offset: 1 as const, label: 'Mañana' },
                ].map((opt) => (
                  <Button
                    key={opt.offset}
                    variant={monitorOffset === opt.offset ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setMonitorOffset(opt.offset)}
                  >
                    {opt.label}
                  </Button>
                ))}
                <span className="ml-2 text-xs font-semibold text-muted-foreground">
                  {monitorDateStr}
                </span>
              </div>

              <Select
                value={monitorVenueId}
                onChange={(e) => setMonitorVenueId(e.target.value)}
                className="sm:w-64"
              >
                <option value="ALL">Todas las sedes</option>
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </CardContent>
          </Card>

          {monitorSessions.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                No hay sesiones programadas para este día con el filtro actual.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {monitorSessions.map((sess) => {
                const activeList = (sess.bookings || []).filter(
                  (b) =>
                    b.status === 'RESERVADA' ||
                    b.status === 'ASISTIDA' ||
                    b.status === 'NO_SHOW',
                );
                const attendedCount = activeList.filter((b) => b.status === 'ASISTIDA').length;
                const color = sess.venue?.colorHex || '#F97316';

                return (
                  <Card key={sess.id} className="overflow-hidden">
                    <div className="h-2 w-full" style={{ backgroundColor: color }} />
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">
                              <Clock className="mr-1 h-3 w-3" />
                              {formatHourRange(sess.startsAt, sess.endsAt)}
                            </Badge>
                            <span className="text-xs font-semibold text-muted-foreground">
                              {sess.venue?.name}
                            </span>
                          </div>
                          <CardTitle className="pt-1.5 text-lg">{sess.title}</CardTitle>
                        </div>

                        <Badge variant="success" className="text-sm px-3 py-1">
                          Asistencia: {attendedCount} / {activeList.length}
                        </Badge>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      {activeList.length === 0 ? (
                        <p className="rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">
                          Aún no hay alumnos inscritos en esta sesión.
                        </p>
                      ) : (
                        activeList.map((b) => {
                          const isMinor = b.client?.clientType === 'MINOR';
                          const hasMedical = Boolean(b.client?.medicalInfoProtected);
                          return (
                            <div
                              key={b.id}
                              className="flex flex-col gap-3 rounded-xl border bg-muted/20 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-bold text-foreground">
                                    {b.client?.firstName} {b.client?.lastName}
                                  </p>
                                  <Badge
                                    variant="outline"
                                    className={BOOKING_STATUS_META[b.status].badgeClass}
                                  >
                                    {BOOKING_STATUS_META[b.status].label}
                                  </Badge>
                                  {isMinor && (
                                    <Badge variant="info" className="gap-1">
                                      <Baby className="h-3 w-3" />
                                      Menor
                                    </Badge>
                                  )}
                                  {hasMedical && (
                                    <Badge variant="warning" className="gap-1">
                                      <HeartPulse className="h-3 w-3" />
                                      RGPD Médico
                                    </Badge>
                                  )}
                                </div>
                                {b.progressNote && (
                                  <p className="text-xs text-emerald-800">
                                    Progreso: {b.progressNote}
                                  </p>
                                )}
                                {b.incidentNote && (
                                  <p className="flex items-center gap-1 text-xs text-amber-800">
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    Incidencia: {b.incidentNote}
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap gap-2">
                                <Button
                                  size="sm"
                                  variant={b.status === 'ASISTIDA' ? 'default' : 'outline'}
                                  className={cn(
                                    'min-h-[42px] gap-1.5 px-4',
                                    b.status === 'ASISTIDA' &&
                                      'bg-emerald-600 hover:bg-emerald-700',
                                  )}
                                  onClick={() => handleAttendanceTap(b, 'ASISTIDA')}
                                >
                                  <Check className="h-4 w-4" />
                                  Asistió
                                </Button>

                                <Button
                                  size="sm"
                                  variant={b.status === 'NO_SHOW' ? 'destructive' : 'outline'}
                                  className="min-h-[42px] gap-1.5 px-4"
                                  onClick={() => handleAttendanceTap(b, 'NO_SHOW')}
                                >
                                  <XCircle className="h-4 w-4" />
                                  Falta
                                </Button>

                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="min-h-[42px]"
                                  onClick={() =>
                                    setNoteEditor({
                                      booking: b,
                                      progressNote: b.progressNote || '',
                                      incidentNote: b.incidentNote || '',
                                    })
                                  }
                                >
                                  Nota / Incidencia
                                </Button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GRUPOS RECURRENTES */}
      {activeTab === 'grupos' && isAdmin && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Configura horarios semanales fijos por sede y genera sesiones en bloque de 4 semanas.
            </p>
            <Button onClick={() => setCreateGroupOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Nuevo Grupo Recurrente
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {groups.map((grp) => {
              const color = grp.venue?.colorHex || '#F97316';
              return (
                <Card key={grp.id} className="overflow-hidden">
                  <div className="h-1.5 w-full" style={{ backgroundColor: color }} />
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {grp.code}
                      </Badge>
                      <Badge variant="secondary">
                        {DAY_NAMES_ISO[grp.dayOfWeek] || 'Día'} {grp.startTime}-{grp.endTime}
                      </Badge>
                    </div>
                    <CardTitle className="pt-1 text-base">{grp.name}</CardTitle>
                    <CardDescription>
                      {grp.venue?.name} · {grp.service?.name}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>Aforo máx: {grp.maxCapacity} plazas</span>
                      <span>
                        Monitor: {grp.instructor?.user.firstName || 'Sin asignar'}
                      </span>
                    </div>
                    <Button
                      variant="outline"
                      className="w-full gap-1.5"
                      onClick={() => handleGenerateSessions(grp)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Generar sesiones (4 semanas)
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL DETALLE DE SESIÓN */}
      <Dialog
        open={Boolean(selectedSession)}
        onOpenChange={(open) => !open && setSelectedSession(null)}
      >
        <DialogContent onClose={() => setSelectedSession(null)} className="max-w-2xl">
          {selectedSession && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{selectedSession.venue?.name}</Badge>
                  <Badge variant="secondary">
                    {new Date(selectedSession.startsAt).toLocaleDateString('es-ES')} ·{' '}
                    {formatHourRange(selectedSession.startsAt, selectedSession.endsAt)}
                  </Badge>
                </div>
                <DialogTitle className="pt-2">{selectedSession.title}</DialogTitle>
                <DialogDescription>
                  {selectedSession.service?.name} · Política de cancelación:{' '}
                  <strong>{selectedSession.service?.cancellationHours ?? 24}h antes</strong> ·{' '}
                  Aforo: {selectedSession.confirmedCount ?? 0}/{selectedSession.capacity}
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 space-y-4">
                {lastCancelResult?.promotedBooking && (
                  <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-bold text-emerald-900">
                        ¡Promoción automática desde Lista de Espera!
                      </p>
                      <p className="text-emerald-800">
                        {lastCancelResult.promotedBooking.client?.firstName}{' '}
                        {lastCancelResult.promotedBooking.client?.lastName} pasa a Confirmada.
                      </p>
                    </div>
                    <a
                      href={
                        lastCancelResult.whatsappUrl ||
                        buildWhatsAppLink(
                          lastCancelResult.promotedBooking.client?.phone,
                          `Hola ${lastCancelResult.promotedBooking.client?.firstName || ''}, se ha liberado plaza en ${selectedSession.title} y estás confirmado en ENTRENAR-T.`,
                        )
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        buttonVariants({ size: 'sm' }),
                        'gap-1.5 bg-emerald-600 hover:bg-emerald-700',
                      )}
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Notificar por WhatsApp
                    </a>
                  </div>
                )}

                {/* Nueva Reserva / Lista de espera */}
                {(isAdmin || isClient) && (
                  <form
                    onSubmit={handleCreateBooking}
                    className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-3 sm:flex-row sm:items-end"
                  >
                    {isAdmin && (
                      <>
                        <div className="flex-1 space-y-1">
                          <Label className="text-xs">Alumno / Cliente CRM</Label>
                          <Select
                            value={bookingClientId}
                            onChange={(e) => {
                              setBookingClientId(e.target.value);
                              setBookingMembershipId('');
                            }}
                          >
                            {clients.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.firstName} {c.lastName}
                              </option>
                            ))}
                          </Select>
                        </div>
                        {selectedClientObj?.memberships &&
                          selectedClientObj.memberships.length > 0 && (
                            <div className="flex-1 space-y-1">
                              <Label className="text-xs">Cuota / Bono (opcional)</Label>
                              <Select
                                value={bookingMembershipId}
                                onChange={(e) => setBookingMembershipId(e.target.value)}
                              >
                                <option value="">Sin vincular</option>
                                {selectedClientObj.memberships
                                  .filter((m) => m.status === 'ACTIVA')
                                  .map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.plan?.name || 'Membresía'}
                                      {typeof m.remainingSessions === 'number'
                                        ? ` (${m.remainingSessions} ses.)`
                                        : ''}
                                    </option>
                                  ))}
                              </Select>
                            </div>
                          )}
                      </>
                    )}
                    <Button type="submit" disabled={submittingBooking} className="gap-1.5">
                      <Users className="h-4 w-4" />
                      {(selectedSession.availableSpots ?? 1) > 0
                        ? 'Nueva Reserva'
                        : 'Apuntar a Lista de Espera'}
                    </Button>
                  </form>
                )}

                {/* Inscritos confirmados */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    Plazas confirmadas / asistencia
                  </p>
                  {(() => {
                    const enrolled = (selectedSession.bookings || []).filter(
                      (b) =>
                        b.status === 'RESERVADA' ||
                        b.status === 'ASISTIDA' ||
                        b.status === 'NO_SHOW',
                    );
                    if (enrolled.length === 0) {
                      return (
                        <p className="text-xs text-muted-foreground">
                          No hay plazas ocupadas todavía.
                        </p>
                      );
                    }
                    return enrolled.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between rounded-xl border p-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground">
                            {b.client?.firstName} {b.client?.lastName}
                          </span>
                          <Badge variant="outline" className={BOOKING_STATUS_META[b.status].badgeClass}>
                            {BOOKING_STATUS_META[b.status].label}
                          </Badge>
                        </div>
                        {b.status === 'RESERVADA' && (isAdmin || isClient) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-rose-600"
                            onClick={() => handleCancelBooking(b)}
                          >
                            Cancelar plaza
                          </Button>
                        )}
                      </div>
                    ));
                  })()}
                </div>

                {/* Lista de espera */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    Lista de Espera (orden FIFO)
                  </p>
                  {(() => {
                    const waitlist = (selectedSession.bookings || [])
                      .filter((b) => b.status === 'LISTA_ESPERA')
                      .sort((a, b) => (a.waitlistPosition ?? 99) - (b.waitlistPosition ?? 99));
                    if (waitlist.length === 0) {
                      return (
                        <p className="text-xs text-muted-foreground">Lista de espera vacía.</p>
                      );
                    }
                    return waitlist.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 p-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant="warning">#{b.waitlistPosition || 1}</Badge>
                          <span className="font-semibold text-foreground">
                            {b.client?.firstName} {b.client?.lastName}
                          </span>
                        </div>
                        {(isAdmin || isClient) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-rose-600"
                            onClick={() => handleCancelBooking(b)}
                          >
                            Salir de lista
                          </Button>
                        )}
                      </div>
                    ));
                  })()}
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setSelectedSession(null)}>
                  Cerrar
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL CREAR SESIÓN */}
      <Dialog open={createSessionOpen} onOpenChange={setCreateSessionOpen}>
        <DialogContent onClose={() => setCreateSessionOpen(false)}>
          <DialogHeader>
            <DialogTitle>Nueva Sesión de Clase</DialogTitle>
            <DialogDescription>Programa una sesión puntual en cualquiera de las 5 sedes.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSession} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Sede</Label>
                <Select
                  value={sessionForm.venueId}
                  onChange={(e) => {
                    const vId = e.target.value;
                    const firstSvc = services.find((s) => s.venueId === vId);
                    setSessionForm((p) => ({
                      ...p,
                      venueId: vId,
                      serviceId: firstSvc?.id || p.serviceId,
                    }));
                  }}
                >
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Servicio</Label>
                <Select
                  value={sessionForm.serviceId}
                  onChange={(e) => setSessionForm((p) => ({ ...p, serviceId: e.target.value }))}
                >
                  {services
                    .filter((s) => !sessionForm.venueId || s.venueId === sessionForm.venueId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Título</Label>
                <Input
                  required
                  value={sessionForm.title}
                  onChange={(e) => setSessionForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Ej: Entrenamiento Grupal Tarde"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Monitor</Label>
                <Select
                  value={sessionForm.instructorId}
                  onChange={(e) => setSessionForm((p) => ({ ...p, instructorId: e.target.value }))}
                >
                  <option value="">Por asignar</option>
                  {instructors.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.user.firstName} {i.user.lastName}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Fecha</Label>
                <Input
                  type="date"
                  required
                  value={sessionForm.date}
                  onChange={(e) => setSessionForm((p) => ({ ...p, date: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Inicio</Label>
                <Input
                  type="time"
                  required
                  value={sessionForm.startTime}
                  onChange={(e) => setSessionForm((p) => ({ ...p, startTime: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fin</Label>
                <Input
                  type="time"
                  required
                  value={sessionForm.endTime}
                  onChange={(e) => setSessionForm((p) => ({ ...p, endTime: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Aforo</Label>
                <Input
                  type="number"
                  min={1}
                  required
                  value={sessionForm.capacity}
                  onChange={(e) =>
                    setSessionForm((p) => ({ ...p, capacity: Number(e.target.value) }))
                  }
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateSessionOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Crear Sesión</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL NOTA EVOLUCIÓN / INCIDENCIA (MONITOR) */}
      <Dialog open={Boolean(noteEditor)} onOpenChange={(open) => !open && setNoteEditor(null)}>
        <DialogContent onClose={() => setNoteEditor(null)} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nota de Evolución e Incidencia</DialogTitle>
            <DialogDescription>
              {noteEditor?.booking.client?.firstName} {noteEditor?.booking.client?.lastName}
            </DialogDescription>
          </DialogHeader>
          {noteEditor && (
            <form onSubmit={handleSaveNotes} className="mt-4 space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Nota de evolución técnica</Label>
                <textarea
                  rows={3}
                  value={noteEditor.progressNote}
                  onChange={(e) =>
                    setNoteEditor((p) => (p ? { ...p, progressNote: e.target.value } : null))
                  }
                  className="w-full rounded-lg border border-input p-2.5 text-sm"
                  placeholder="Progreso, marcas o adaptación observada..."
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Incidencia (opcional)</Label>
                <textarea
                  rows={2}
                  value={noteEditor.incidentNote}
                  onChange={(e) =>
                    setNoteEditor((p) => (p ? { ...p, incidentNote: e.target.value } : null))
                  }
                  className="w-full rounded-lg border border-input p-2.5 text-sm"
                  placeholder="Molestia, retraso o aviso..."
                />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setNoteEditor(null)}>
                  Cancelar
                </Button>
                <Button type="submit">Guardar notas</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL CREAR GRUPO RECURRENTE */}
      <Dialog open={createGroupOpen} onOpenChange={setCreateGroupOpen}>
        <DialogContent onClose={() => setCreateGroupOpen(false)}>
          <DialogHeader>
            <DialogTitle>Nuevo Grupo Recurrente</DialogTitle>
            <DialogDescription>
              Define el horario semanal fijo para generar sesiones en bloque automáticamente.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateGroup} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Sede</Label>
                <Select
                  value={groupForm.venueId}
                  onChange={(e) => {
                    const vId = e.target.value;
                    const firstSvc = services.find((s) => s.venueId === vId);
                    setGroupForm((p) => ({
                      ...p,
                      venueId: vId,
                      serviceId: firstSvc?.id || p.serviceId,
                    }));
                  }}
                >
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Servicio</Label>
                <Select
                  value={groupForm.serviceId}
                  onChange={(e) => setGroupForm((p) => ({ ...p, serviceId: e.target.value }))}
                >
                  {services
                    .filter((s) => !groupForm.venueId || s.venueId === groupForm.venueId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Código único</Label>
                <Input
                  required
                  value={groupForm.code}
                  onChange={(e) => setGroupForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="GRP-ET-01"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Nombre del grupo</Label>
                <Input
                  required
                  value={groupForm.name}
                  onChange={(e) => setGroupForm((p) => ({ ...p, name: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Día</Label>
                <Select
                  value={String(groupForm.dayOfWeek)}
                  onChange={(e) =>
                    setGroupForm((p) => ({ ...p, dayOfWeek: Number(e.target.value) }))
                  }
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      {DAY_NAMES_ISO[d]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Inicio</Label>
                <Input
                  type="time"
                  value={groupForm.startTime}
                  onChange={(e) => setGroupForm((p) => ({ ...p, startTime: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fin</Label>
                <Input
                  type="time"
                  value={groupForm.endTime}
                  onChange={(e) => setGroupForm((p) => ({ ...p, endTime: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Aforo</Label>
                <Input
                  type="number"
                  min={1}
                  value={groupForm.maxCapacity}
                  onChange={(e) =>
                    setGroupForm((p) => ({ ...p, maxCapacity: Number(e.target.value) }))
                  }
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateGroupOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Crear Grupo</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
