export type CancellationOutcome = 'CANCELADA_A_TIEMPO' | 'CANCELADA_TARDIA';

/**
 * Evalúa si una cancelación se produce dentro del margen de cortesía (cancellationHours)
 * antes del inicio de la sesión.
 */
export function evaluateCancellationPolicy(
  startsAt: Date,
  now: Date,
  cancellationHours: number,
): CancellationOutcome {
  const diffMs = startsAt.getTime() - now.getTime();
  const thresholdMs = Math.max(0, cancellationHours) * 60 * 60 * 1000;
  return diffMs >= thresholdMs ? 'CANCELADA_A_TIEMPO' : 'CANCELADA_TARDIA';
}

export interface WaitlistCandidate {
  id: string;
  status: string;
  waitlistPosition: number | null;
  createdAt: Date;
}

export interface WaitlistPromotionPlan {
  promotedId: string | null;
  reindexed: Array<{ id: string; waitlistPosition: number }>;
}

/**
 * Selecciona al primer alumno en LISTA_ESPERA por orden FIFO
 * (waitlistPosition ASC, createdAt ASC) y renumera al resto desde 1.
 */
export function computeWaitlistPromotion<T extends WaitlistCandidate>(
  bookings: T[],
): WaitlistPromotionPlan {
  const waitlist = bookings
    .filter((b) => b.status === 'LISTA_ESPERA')
    .sort((a, b) => {
      const posA = a.waitlistPosition ?? Number.MAX_SAFE_INTEGER;
      const posB = b.waitlistPosition ?? Number.MAX_SAFE_INTEGER;
      if (posA !== posB) return posA - posB;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });

  const first = waitlist[0];
  if (!first) {
    return { promotedId: null, reindexed: [] };
  }

  const reindexed = waitlist.slice(1).map((item, idx) => ({
    id: item.id,
    waitlistPosition: idx + 1,
  }));

  return {
    promotedId: first.id,
    reindexed,
  };
}

export interface GroupScheduleSpec {
  dayOfWeek: number; // 1 = Lunes .. 7 = Domingo (ISO)
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  validFrom: Date;
  validUntil?: Date | null;
}

export interface ExpandedSessionWindow {
  startsAt: Date;
  endsAt: Date;
}

function parseHourMinute(hhmm: string): { hours: number; minutes: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) {
    throw new Error(`Formato de hora inválido: ${hhmm}`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    throw new Error(`Hora fuera de rango: ${hhmm}`);
  }
  return { hours, minutes };
}

function toLocalDayStart(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function getIsoDayOfWeek(d: Date): number {
  const jsDay = d.getDay(); // 0=Dom .. 6=Sab
  return jsDay === 0 ? 7 : jsDay;
}

/**
 * Expande sesiones de un ActivityGroup en un rango de weeksAhead semanas
 * usando convención ISO (1 = Lunes .. 7 = Domingo).
 */
export function expandGroupSessions(
  group: GroupScheduleSpec,
  fromDate: Date,
  weeksAhead: number,
): ExpandedSessionWindow[] {
  if (group.dayOfWeek < 1 || group.dayOfWeek > 7 || weeksAhead <= 0) {
    return [];
  }

  const startParsed = parseHourMinute(group.startTime);
  const endParsed = parseHourMinute(group.endTime);

  const windowStart = toLocalDayStart(fromDate);
  const validStart = toLocalDayStart(group.validFrom);
  const effectiveStart = validStart > windowStart ? validStart : windowStart;

  const totalDays = Math.floor(weeksAhead) * 7;
  const windowEnd = new Date(windowStart);
  windowEnd.setDate(windowEnd.getDate() + totalDays - 1);

  const validEnd = group.validUntil ? toLocalDayStart(group.validUntil) : null;
  const effectiveEnd = validEnd && validEnd < windowEnd ? validEnd : windowEnd;

  if (effectiveStart > effectiveEnd) {
    return [];
  }

  const results: ExpandedSessionWindow[] = [];
  const cursor = new Date(effectiveStart);

  while (cursor <= effectiveEnd) {
    if (getIsoDayOfWeek(cursor) === group.dayOfWeek) {
      const startsAt = new Date(
        cursor.getFullYear(),
        cursor.getMonth(),
        cursor.getDate(),
        startParsed.hours,
        startParsed.minutes,
        0,
        0,
      );
      const endsAt = new Date(
        cursor.getFullYear(),
        cursor.getMonth(),
        cursor.getDate(),
        endParsed.hours,
        endParsed.minutes,
        0,
        0,
      );
      if (endsAt <= startsAt) {
        endsAt.setDate(endsAt.getDate() + 1);
      }
      results.push({ startsAt, endsAt });
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return results;
}
