import crypto from 'node:crypto';

export type ClockState = 'NOT_STARTED' | 'WORKING' | 'PAUSED' | 'FINISHED';

export interface TimeEntryHashInput {
  employeeId: string;
  workDateIso: string;
  serverTimestampIso: string;
  entryType: string;
  method: string;
  venueId?: string | null;
  prevEntryHash?: string | null;
}

export function computeTimeEntryHash(input: TimeEntryHashInput): string {
  const canonical = [
    input.employeeId.trim(),
    input.workDateIso.slice(0, 10),
    input.serverTimestampIso.trim(),
    input.entryType.trim().toUpperCase(),
    input.method.trim().toUpperCase(),
    (input.prevEntryHash ?? '').trim() || 'GENESIS',
  ].join('|');

  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export interface ChainableTimeEntry {
  id: string;
  employeeId: string;
  workDate: Date | string;
  serverTimestamp: Date | string;
  entryType: string;
  method: string;
  venueId?: string | null;
  prevEntryHash?: string | null;
  integrityHash: string;
}

function toIsoString(val: Date | string): string {
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

function toIsoDate(val: Date | string): string {
  return val instanceof Date ? val.toISOString().slice(0, 10) : val.slice(0, 10);
}

/**
 * Verifica el encadenamiento SHA-256 de los fichajes agrupados por trabajador
 * (orden cronológico por serverTimestamp).
 */
export function verifyTimeEntryChain(entries: ChainableTimeEntry[]): {
  valid: boolean;
  totalChecked: number;
  brokenEntryId?: string;
  reason?: string;
} {
  const byEmployee = new Map<string, ChainableTimeEntry[]>();
  for (const entry of entries) {
    const list = byEmployee.get(entry.employeeId) ?? [];
    list.push(entry);
    byEmployee.set(entry.employeeId, list);
  }

  let totalChecked = 0;

  for (const [, empEntries] of byEmployee) {
    const sorted = [...empEntries].sort(
      (a, b) => new Date(a.serverTimestamp).getTime() - new Date(b.serverTimestamp).getTime(),
    );

    for (let i = 0; i < sorted.length; i += 1) {
      const current = sorted[i]!;
      totalChecked += 1;

      if (i > 0) {
        const prev = sorted[i - 1]!;
        if ((current.prevEntryHash ?? '') !== prev.integrityHash) {
          return {
            valid: false,
            totalChecked,
            brokenEntryId: current.id,
            reason: `Ruptura de prevEntryHash en fichaje ${current.id}`,
          };
        }
      }

      const expected = computeTimeEntryHash({
        employeeId: current.employeeId,
        workDateIso: toIsoDate(current.workDate),
        serverTimestampIso: toIsoString(current.serverTimestamp),
        entryType: current.entryType,
        method: current.method,
        venueId: current.venueId ?? null,
        prevEntryHash: current.prevEntryHash ?? null,
      });

      if (expected.toLowerCase() !== current.integrityHash.toLowerCase()) {
        return {
          valid: false,
          totalChecked,
          brokenEntryId: current.id,
          reason: `Hash SHA-256 inválido o manipulado en fichaje ${current.id}`,
        };
      }
    }
  }

  return { valid: true, totalChecked };
}

export interface RectificationHashInput {
  originalEntryId: string;
  employeeId: string;
  requestedTimestampIso: string;
  requestedEntryType: string;
  reason: string;
  requestedByUserId: string;
  createdAtIso: string;
}

export function computeRectificationHash(input: RectificationHashInput): string {
  const canonical = [
    `ORIG=${input.originalEntryId.trim()}`,
    `EMP=${input.employeeId.trim()}`,
    `REQ_TS=${input.requestedTimestampIso.trim()}`,
    `REQ_TYPE=${input.requestedEntryType.trim().toUpperCase()}`,
    `REASON=${input.reason.trim()}`,
    `BY=${input.requestedByUserId.trim()}`,
    `CREATED=${input.createdAtIso.trim()}`,
  ].join('|');

  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex').toUpperCase();
}

export function deriveClockState(
  todayEntries: Array<{ entryType: string; serverTimestamp?: Date | string }>,
): ClockState {
  if (todayEntries.length === 0) return 'NOT_STARTED';

  const sorted = [...todayEntries].sort((a, b) => {
    if (!a.serverTimestamp || !b.serverTimestamp) return 0;
    return new Date(a.serverTimestamp).getTime() - new Date(b.serverTimestamp).getTime();
  });

  const last = sorted[sorted.length - 1]!;
  switch (last.entryType) {
    case 'CLOCK_IN':
    case 'PAUSE_END':
      return 'WORKING';
    case 'PAUSE_START':
      return 'PAUSED';
    case 'CLOCK_OUT':
      return 'FINISHED';
    default:
      return 'NOT_STARTED';
  }
}

export function validateClockTransition(
  todayEntries: Array<{ entryType: string; serverTimestamp?: Date | string }>,
  nextType: string,
): { valid: boolean; currentState: ClockState; reason?: string } {
  const currentState = deriveClockState(todayEntries);

  const allowedMap: Record<ClockState, string[]> = {
    NOT_STARTED: ['CLOCK_IN'],
    WORKING: ['PAUSE_START', 'CLOCK_OUT'],
    PAUSED: ['PAUSE_END'],
    FINISHED: ['CLOCK_IN'], // Permite turno partido tras finalizar bloque anterior
  };

  const allowed = allowedMap[currentState];
  if (!allowed.includes(nextType)) {
    return {
      valid: false,
      currentState,
      reason: `Transición inválida desde estado ${currentState} a ${nextType}`,
    };
  }

  return { valid: true, currentState };
}

export function computeWorkedMinutes(
  entries: Array<{ entryType: string; serverTimestamp: Date | string }>,
  now: Date = new Date(),
): {
  workedMinutes: number;
  pausedMinutes: number;
  currentState: ClockState;
} {
  if (entries.length === 0) {
    return { workedMinutes: 0, pausedMinutes: 0, currentState: 'NOT_STARTED' };
  }

  const sorted = [...entries].sort(
    (a, b) => new Date(a.serverTimestamp).getTime() - new Date(b.serverTimestamp).getTime(),
  );

  let workedMs = 0;
  let pausedMs = 0;
  let activeWorkStart: Date | null = null;
  let activePauseStart: Date | null = null;
  let currentState: ClockState = 'NOT_STARTED';

  for (const entry of sorted) {
    const ts = new Date(entry.serverTimestamp);
    switch (entry.entryType) {
      case 'CLOCK_IN':
        activeWorkStart = ts;
        activePauseStart = null;
        currentState = 'WORKING';
        break;
      case 'PAUSE_START':
        if (activeWorkStart) {
          workedMs += Math.max(0, ts.getTime() - activeWorkStart.getTime());
          activeWorkStart = null;
        }
        activePauseStart = ts;
        currentState = 'PAUSED';
        break;
      case 'PAUSE_END':
        if (activePauseStart) {
          pausedMs += Math.max(0, ts.getTime() - activePauseStart.getTime());
          activePauseStart = null;
        }
        activeWorkStart = ts;
        currentState = 'WORKING';
        break;
      case 'CLOCK_OUT':
        if (activeWorkStart) {
          workedMs += Math.max(0, ts.getTime() - activeWorkStart.getTime());
          activeWorkStart = null;
        }
        if (activePauseStart) {
          pausedMs += Math.max(0, ts.getTime() - activePauseStart.getTime());
          activePauseStart = null;
        }
        currentState = 'FINISHED';
        break;
      default:
        break;
    }
  }

  if (currentState === 'WORKING' && activeWorkStart) {
    workedMs += Math.max(0, now.getTime() - activeWorkStart.getTime());
  } else if (currentState === 'PAUSED' && activePauseStart) {
    pausedMs += Math.max(0, now.getTime() - activePauseStart.getTime());
  }

  return {
    workedMinutes: Math.round(workedMs / 60000),
    pausedMinutes: Math.round(pausedMs / 60000),
    currentState,
  };
}

export function countWorkingDaysExcludingHolidays(
  startDate: Date | string,
  endDate: Date | string,
  holidayDatesIso: string[],
): number {
  const startStr = toIsoDate(startDate);
  const endStr = toIsoDate(endDate);
  if (endStr < startStr) return 0;

  const holidaySet = new Set(holidayDatesIso.map((d) => d.slice(0, 10)));
  const cursor = new Date(`${startStr}T00:00:00.000Z`);
  const end = new Date(`${endStr}T00:00:00.000Z`);

  let count = 0;
  while (cursor <= end) {
    const day = cursor.getUTCDay(); // 0 = Domingo, 6 = Sábado
    const iso = cursor.toISOString().slice(0, 10);
    if (day !== 0 && day !== 6 && !holidaySet.has(iso)) {
      count += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

export interface LeaveAgreementValidationInput {
  leaveType: string;
  requestedDays: number;
  usedDaysInYear: number;
  agreement: {
    annualVacationDays: number;
    personalDays: number;
    rulesJson?: unknown;
  };
}

export function validateLeaveAgainstAgreement(input: LeaveAgreementValidationInput): {
  valid: boolean;
  maxAllowedDays: number;
  usedDaysBefore: number;
  remainingDaysAfter: number;
  warnings: string[];
} {
  const rulesObj =
    input.agreement.rulesJson && typeof input.agreement.rulesJson === 'object'
      ? (input.agreement.rulesJson as Record<string, unknown>)
      : {};
  const paidLimits =
    rulesObj.paidLeaveLimits && typeof rulesObj.paidLeaveLimits === 'object'
      ? (rulesObj.paidLeaveLimits as Record<string, unknown>)
      : {};

  const defaultLimits: Record<string, number> = {
    VACACIONES: input.agreement.annualVacationDays,
    ASUNTOS_PROPIOS: input.agreement.personalDays,
    HOSPITALIZACION: 5,
    DEFUNCION: 3,
    CONCILIACION_FAMILIAR: 4,
    PERMISO_RETRIBUIDO: 2,
    BAJA_MEDICA: 365,
    MATERNIDAD_PATERNIDAD: 112,
    EXCEDENCIA: 365,
    OTRO: 10,
  };

  const rawLimit = paidLimits[input.leaveType];
  const maxAllowedDays =
    typeof rawLimit === 'number' && Number.isFinite(rawLimit)
      ? rawLimit
      : (defaultLimits[input.leaveType] ?? 5);

  const remainingDaysAfter = maxAllowedDays - (input.usedDaysInYear + input.requestedDays);
  const warnings: string[] = [];

  if (input.requestedDays <= 0) {
    warnings.push('El rango seleccionado no incluye días laborables computables.');
  }
  if (remainingDaysAfter < 0) {
    warnings.push(
      `Supera el límite del convenio (${maxAllowedDays} días/año para ${input.leaveType}).`,
    );
  }
  if (input.leaveType === 'HOSPITALIZACION' || input.leaveType === 'BAJA_MEDICA') {
    warnings.push('Se recomienda adjuntar justificante médico o parte oficial.');
  }

  return {
    valid: input.requestedDays > 0 && remainingDaysAfter >= 0,
    maxAllowedDays,
    usedDaysBefore: input.usedDaysInYear,
    remainingDaysAfter,
    warnings,
  };
}

export interface DetectedHrAlert {
  employeeId: string;
  type:
    | 'MISSING_CLOCK_OUT'
    | 'INCOHERENT_TIMESTAMP'
    | 'SEX_OFFENDER_CERT_EXPIRING'
    | 'SEX_OFFENDER_CERT_EXPIRED'
    | 'LIFEGUARD_LICENSE_EXPIRING'
    | 'LIFEGUARD_LICENSE_EXPIRED'
    | 'MISSING_MANDATORY_DOC';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  description: string;
  dueDate?: Date | null;
}

export function evaluateEmployeeAlerts(input: {
  employee: { id: string; fullName: string; jobTitle: string };
  recentEntries: Array<{ workDate: Date | string; serverTimestamp: Date | string; entryType: string }>;
  documents: Array<{
    title: string;
    category: string;
    status: string;
    expiresAt: Date | string | null;
    isMandatory?: boolean;
  }>;
  now?: Date;
}): DetectedHrAlert[] {
  const now = input.now ?? new Date();
  const todayIso = toIsoDate(now);
  const alerts: DetectedHrAlert[] = [];

  // 1. Fichajes por día: detectar olvido de salida en días pasados o incoherencias
  const byDate = new Map<
    string,
    Array<{ serverTimestamp: Date; entryType: string }>
  >();
  for (const e of input.recentEntries) {
    const dayKey = toIsoDate(e.workDate);
    const list = byDate.get(dayKey) ?? [];
    list.push({ serverTimestamp: new Date(e.serverTimestamp), entryType: e.entryType });
    byDate.set(dayKey, list);
  }

  for (const [dayKey, dayEntries] of byDate) {
    const sorted = [...dayEntries].sort(
      (a, b) => a.serverTimestamp.getTime() - b.serverTimestamp.getTime(),
    );
    const last = sorted[sorted.length - 1];
    if (
      dayKey < todayIso &&
      last &&
      (last.entryType === 'CLOCK_IN' ||
        last.entryType === 'PAUSE_START' ||
        last.entryType === 'PAUSE_END')
    ) {
      alerts.push({
        employeeId: input.employee.id,
        type: 'MISSING_CLOCK_OUT',
        severity: 'WARNING',
        title: `Posible olvido de salida (${dayKey})`,
        description: `${input.employee.fullName} dejó la jornada abierta el ${dayKey} sin fichaje de salida (CLOCK_OUT).`,
      });
    }

    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i]!.entryType === sorted[i - 1]!.entryType) {
        alerts.push({
          employeeId: input.employee.id,
          type: 'INCOHERENT_TIMESTAMP',
          severity: 'WARNING',
          title: `Secuencia de fichaje incoherente (${dayKey})`,
          description: `Se detectaron dos registros consecutivos de tipo ${sorted[i]!.entryType} el ${dayKey}.`,
        });
        break;
      }
    }
  }

  // 2. Documentos laborales: caducidad y documentos obligatorios pendientes
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  for (const doc of input.documents) {
    if (doc.isMandatory && doc.status === 'PENDIENTE') {
      alerts.push({
        employeeId: input.employee.id,
        type: 'MISSING_MANDATORY_DOC',
        severity: 'WARNING',
        title: `Documento obligatorio pendiente: ${doc.title}`,
        description: `${input.employee.fullName} tiene pendiente de firma o entrega el documento obligatorio "${doc.title}".`,
      });
    }

    if (doc.expiresAt) {
      const exp = new Date(doc.expiresAt);
      const diffMs = exp.getTime() - now.getTime();
      const isSexOffender = doc.category === 'SEX_OFFENDER_CERT';
      const isLifeguard = doc.category === 'LIFEGUARD_LICENSE';

      if (diffMs < 0 && (isSexOffender || isLifeguard)) {
        alerts.push({
          employeeId: input.employee.id,
          type: isSexOffender ? 'SEX_OFFENDER_CERT_EXPIRED' : 'LIFEGUARD_LICENSE_EXPIRED',
          severity: 'CRITICAL',
          title: `${doc.title} caducado`,
          description: `El documento "${doc.title}" de ${input.employee.fullName} caducó el ${toIsoDate(exp)}.`,
          dueDate: exp,
        });
      } else if (diffMs >= 0 && diffMs <= thirtyDaysMs && (isSexOffender || isLifeguard)) {
        alerts.push({
          employeeId: input.employee.id,
          type: isSexOffender ? 'SEX_OFFENDER_CERT_EXPIRING' : 'LIFEGUARD_LICENSE_EXPIRING',
          severity: 'WARNING',
          title: `${doc.title} próximo a caducar`,
          description: `El documento "${doc.title}" de ${input.employee.fullName} caduca el ${toIsoDate(exp)}.`,
          dueDate: exp,
        });
      }
    }
  }

  return alerts;
}
