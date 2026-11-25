export interface ClassReminderSessionInput {
  id: string;
  title: string;
  startsAt: Date | string;
  isCancelled: boolean;
  deletedAt?: Date | string | null;
  venue: { id: string; name: string };
  service: { id: string; name: string };
  bookings: Array<{
    id: string;
    status: string;
    client: {
      id: string;
      firstName: string;
      lastName: string;
      email: string | null;
      phone: string | null;
      qrAccessToken?: string;
      guardian?: { email: string | null; phone: string | null } | null;
    };
  }>;
}

export function evaluateUpcomingClassReminders(
  sessions: ClassReminderSessionInput[],
  now: Date,
  hoursBefore: number,
) {
  const windowEndMs = now.getTime() + Math.max(1, hoursBefore) * 3600_000;
  const results: Array<{
    sessionId: string;
    bookingId: string;
    clientId: string;
    serviceId: string;
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    serviceName: string;
    venueName: string;
    date: string;
    qrToken: string;
  }> = [];

  for (const s of sessions) {
    if (s.isCancelled || s.deletedAt) continue;
    const startMs = new Date(s.startsAt).getTime();
    if (startMs <= now.getTime() || startMs > windowEndMs) continue;

    const dateStr = new Date(s.startsAt).toLocaleString('es-ES', {
      dateStyle: 'short',
      timeStyle: 'short',
    });

    for (const b of s.bookings) {
      if (b.status !== 'RESERVADA') continue;
      results.push({
        sessionId: s.id,
        bookingId: b.id,
        clientId: b.client.id,
        serviceId: s.service.id,
        firstName: b.client.firstName,
        lastName: b.client.lastName,
        email: b.client.guardian?.email ?? b.client.email,
        phone: b.client.guardian?.phone ?? b.client.phone,
        serviceName: s.service.name,
        venueName: s.venue.name,
        date: dateStr,
        qrToken: b.client.qrAccessToken ?? '',
      });
    }
  }

  return results;
}

export interface ExpiringMembershipInput {
  id: string;
  status: string;
  endDate: Date | string | null;
  remainingSessions: number | null;
  deletedAt?: Date | string | null;
  plan: { name: string; serviceId: string | null };
  venue?: { name: string } | null;
  client: {
    id: string;
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    qrAccessToken: string;
    guardian?: { email: string | null; phone: string | null } | null;
  };
}

export function evaluateExpiringMemberships(
  memberships: ExpiringMembershipInput[],
  now: Date,
  daysBeforeExpiry: number,
  minRemainingSessions: number,
) {
  const thresholdMs = now.getTime() + Math.max(1, daysBeforeExpiry) * 86400_000;
  const results: Array<{
    membershipId: string;
    clientId: string;
    serviceId: string | null;
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    serviceName: string;
    venueName: string;
    date: string;
    remainingSessions: number | null;
    qrToken: string;
  }> = [];

  for (const m of memberships) {
    if (m.deletedAt || m.status !== 'ACTIVA') continue;
    const endMs = m.endDate ? new Date(m.endDate).getTime() : null;
    const expiringSoon = endMs !== null && endMs >= now.getTime() && endMs <= thresholdMs;
    const lowSessions =
      m.remainingSessions !== null && m.remainingSessions <= Math.max(0, minRemainingSessions);

    if (!expiringSoon && !lowSessions) continue;

    results.push({
      membershipId: m.id,
      clientId: m.client.id,
      serviceId: m.plan.serviceId,
      firstName: m.client.firstName,
      lastName: m.client.lastName,
      email: m.client.guardian?.email ?? m.client.email,
      phone: m.client.guardian?.phone ?? m.client.phone,
      serviceName: m.plan.name,
      venueName: m.venue?.name ?? 'ENTRENAR-T',
      date: m.endDate ? new Date(m.endDate).toISOString().slice(0, 10) : 'Próximo vencimiento',
      remainingSessions: m.remainingSessions,
      qrToken: m.client.qrAccessToken,
    });
  }

  return results;
}

export interface OverduePaymentInput {
  id: string;
  amount: number | string | { toString(): string };
  status: string;
  createdAt: Date | string;
  invoice?: { invoiceNumber: string; dueDate: Date | string | null } | null;
  client: {
    id: string;
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
  };
}

export function evaluateOverduePayments(
  payments: OverduePaymentInput[],
  now: Date,
  graceDays = 0,
) {
  const graceMs = Math.max(0, graceDays) * 86400_000;
  const results: Array<{
    paymentId: string;
    clientId: string;
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    amount: string;
    date: string;
    invoiceNumber: string;
  }> = [];

  for (const p of payments) {
    if (p.status !== 'PENDING' && p.status !== 'FAILED') continue;
    const refDate = p.invoice?.dueDate ? new Date(p.invoice.dueDate) : new Date(p.createdAt);
    const isOverdue = p.status === 'FAILED' || refDate.getTime() + graceMs <= now.getTime();
    if (!isOverdue) continue;

    results.push({
      paymentId: p.id,
      clientId: p.client.id,
      firstName: p.client.firstName,
      lastName: p.client.lastName,
      email: p.client.email,
      phone: p.client.phone,
      amount: Number(p.amount).toFixed(2),
      date: refDate.toISOString().slice(0, 10),
      invoiceNumber: p.invoice?.invoiceNumber ?? 'Recibo pendiente',
    });
  }

  return results;
}

export interface InactiveClientInput {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  qrAccessToken: string;
  isActive: boolean;
  deletedAt?: Date | string | null;
  createdAt: Date | string;
  accessCheckIns?: Array<{ checkedInAt: Date | string }>;
  bookings?: Array<{ session?: { startsAt: Date | string } | null }>;
}

export function evaluateInactiveClients(
  clients: InactiveClientInput[],
  now: Date,
  inactiveDays: number,
) {
  const cutoffMs = now.getTime() - Math.max(1, inactiveDays) * 86400_000;
  const results: Array<{
    clientId: string;
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    qrToken: string;
    daysSinceLastActivity: number;
  }> = [];

  for (const c of clients) {
    if (!c.isActive || c.deletedAt) continue;

    const candidates: number[] = [new Date(c.createdAt).getTime()];
    for (const checkIn of c.accessCheckIns ?? []) {
      candidates.push(new Date(checkIn.checkedInAt).getTime());
    }
    for (const b of c.bookings ?? []) {
      if (b.session?.startsAt) {
        candidates.push(new Date(b.session.startsAt).getTime());
      }
    }

    const lastActivityMs = Math.max(...candidates);
    if (lastActivityMs > cutoffMs) continue;

    const daysSinceLastActivity = Math.floor((now.getTime() - lastActivityMs) / 86400_000);
    results.push({
      clientId: c.id,
      firstName: c.firstName,
      lastName: c.lastName,
      email: c.email,
      phone: c.phone,
      qrToken: c.qrAccessToken,
      daysSinceLastActivity,
    });
  }

  return results;
}

export interface BirthdayClientInput {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  birthDate: Date | string | null;
  qrAccessToken: string;
  isActive: boolean;
  deletedAt?: Date | string | null;
}

export function evaluateBirthdayClients(
  clients: BirthdayClientInput[],
  now: Date,
  windowDays: number,
) {
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const results: Array<{
    clientId: string;
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string | null;
    qrToken: string;
    date: string;
    daysUntilBirthday: number;
  }> = [];

  for (const c of clients) {
    if (!c.isActive || c.deletedAt || !c.birthDate) continue;
    const birth = new Date(c.birthDate);
    if (Number.isNaN(birth.getTime())) continue;

    let nextBirthday = new Date(
      Date.UTC(todayUtc.getUTCFullYear(), birth.getUTCMonth(), birth.getUTCDate()),
    );
    if (nextBirthday.getTime() < todayUtc.getTime()) {
      nextBirthday = new Date(
        Date.UTC(todayUtc.getUTCFullYear() + 1, birth.getUTCMonth(), birth.getUTCDate()),
      );
    }

    const diffDays = Math.round((nextBirthday.getTime() - todayUtc.getTime()) / 86400_000);
    if (diffDays >= 0 && diffDays <= Math.max(0, windowDays)) {
      results.push({
        clientId: c.id,
        firstName: c.firstName,
        lastName: c.lastName,
        email: c.email,
        phone: c.phone,
        qrToken: c.qrAccessToken,
        date: nextBirthday.toISOString().slice(0, 10),
        daysUntilBirthday: diffDays,
      });
    }
  }

  return results;
}

export interface StaleDemandInput {
  id: string;
  status: string;
  applicantFirstName: string;
  applicantLastName: string;
  applicantEmail: string;
  applicantPhone: string | null;
  updatedAt: Date | string;
  submittedAt: Date | string;
  deletedAt?: Date | string | null;
  service: { id: string; name: string };
  venue: { id: string; name: string };
}

const STALE_ELIGIBLE_STATUSES = new Set([
  'CONSULTA',
  'PENDIENTE_REVISION',
  'PENDIENTE_DOCUMENTACION_PAGO',
]);

export function evaluateStaleDemands(
  demands: StaleDemandInput[],
  now: Date,
  staleHours: number,
) {
  const thresholdMs = Math.max(1, staleHours) * 3600_000;
  const results: Array<{
    demandId: string;
    serviceId: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    serviceName: string;
    venueName: string;
    date: string;
    status: string;
  }> = [];

  for (const d of demands) {
    if (d.deletedAt || !STALE_ELIGIBLE_STATUSES.has(d.status)) continue;
    const refTs = new Date(d.updatedAt ?? d.submittedAt).getTime();
    if (now.getTime() - refTs < thresholdMs) continue;

    results.push({
      demandId: d.id,
      serviceId: d.service.id,
      firstName: d.applicantFirstName,
      lastName: d.applicantLastName,
      email: d.applicantEmail,
      phone: d.applicantPhone,
      serviceName: d.service.name,
      venueName: d.venue.name,
      date: new Date(d.submittedAt).toISOString().slice(0, 10),
      status: d.status,
    });
  }

  return results;
}

export interface ExpiringHrDocInput {
  id: string;
  title: string;
  category: string;
  expiresAt: Date | string | null;
  deletedAt?: Date | string | null;
  employee: {
    id: string;
    user: { firstName: string; lastName: string; email: string; phone: string | null };
  };
}

export function evaluateExpiringHrCerts(
  hrDocuments: ExpiringHrDocInput[],
  now: Date,
  daysBeforeExpiry: number,
) {
  const windowEndMs = now.getTime() + Math.max(1, daysBeforeExpiry) * 86400_000;
  const results: Array<{
    documentId: string;
    employeeId: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    documentTitle: string;
    category: string;
    date: string;
    isExpired: boolean;
  }> = [];

  for (const doc of hrDocuments) {
    if (doc.deletedAt || !doc.expiresAt) continue;
    const expMs = new Date(doc.expiresAt).getTime();
    if (expMs > windowEndMs) continue;

    results.push({
      documentId: doc.id,
      employeeId: doc.employee.id,
      firstName: doc.employee.user.firstName,
      lastName: doc.employee.user.lastName,
      email: doc.employee.user.email,
      phone: doc.employee.user.phone,
      documentTitle: doc.title,
      category: doc.category,
      date: new Date(doc.expiresAt).toISOString().slice(0, 10),
      isExpired: expMs < now.getTime(),
    });
  }

  return results;
}

export interface OpenShiftTimeEntryInput {
  id: string;
  employeeId: string;
  serverTimestamp: Date | string;
  entryType: string;
  employee: {
    id: string;
    user: { firstName: string; lastName: string; email: string; phone: string | null };
    primaryVenue?: { name: string } | null;
  };
}

export function evaluateOpenShifts(
  timeEntries: OpenShiftTimeEntryInput[],
  now: Date,
  openShiftHours: number,
) {
  const byEmployee = new Map<string, OpenShiftTimeEntryInput[]>();
  for (const entry of timeEntries) {
    const arr = byEmployee.get(entry.employeeId) ?? [];
    arr.push(entry);
    byEmployee.set(entry.employeeId, arr);
  }

  const thresholdMs = Math.max(1, openShiftHours) * 3600_000;
  const results: Array<{
    employeeId: string;
    entryId: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    venueName: string;
    date: string;
    openHours: number;
  }> = [];

  for (const [, empEntries] of byEmployee) {
    const sorted = [...empEntries].sort(
      (a, b) => new Date(a.serverTimestamp).getTime() - new Date(b.serverTimestamp).getTime(),
    );
    const last = sorted[sorted.length - 1];
    if (!last) continue;
    if (last.entryType !== 'CLOCK_IN' && last.entryType !== 'PAUSE_START' && last.entryType !== 'PAUSE_END') {
      continue;
    }

    const diffMs = now.getTime() - new Date(last.serverTimestamp).getTime();
    if (diffMs < thresholdMs) continue;

    results.push({
      employeeId: last.employeeId,
      entryId: last.id,
      firstName: last.employee.user.firstName,
      lastName: last.employee.user.lastName,
      email: last.employee.user.email,
      phone: last.employee.user.phone,
      venueName: last.employee.primaryVenue?.name ?? 'ENTRENAR-T',
      date: new Date(last.serverTimestamp).toISOString().slice(0, 10),
      openHours: Math.round((diffMs / 3600_000) * 10) / 10,
    });
  }

  return results;
}
