import {
  DocumentStatus,
  HRAlertSeverity,
  HRAlertType,
  LeaveStatus,
  type Prisma,
  RectificationStatus,
  type Role,
} from '@prisma/client';
import { recordAuditLog } from '../../shared/audit';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../shared/errors';
import { prisma } from '../../shared/prisma';
import {
  buildItssCsv,
  buildItssPdfBuffer,
  buildItssXlsxBuffer,
  type ItssExportReport,
} from './hr.export';
import {
  computeRectificationHash,
  computeTimeEntryHash,
  computeWorkedMinutes,
  countWorkingDaysExcludingHolidays,
  evaluateEmployeeAlerts,
  validateClockTransition,
  validateLeaveAgainstAgreement,
  verifyTimeEntryChain,
} from './hr.logic';
import {
  type ClockEntryInput,
  type CreateAlertInput,
  type CreateHolidayInput,
  type CreateHrDocumentInput,
  type CreateLeaveInput,
  type CreateRectificationInput,
  type CreateVariationInput,
  type ReviewLeaveInput,
  type ReviewRectificationInput,
  type SignHrDocumentInput,
  type UpdateAgreementInput,
} from './hr.schema';

function getTodayUtcDate(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

async function resolveTargetEmployee(
  requestedEmployeeId: string | undefined,
  actor: { userId: string; role: Role },
) {
  if (actor.role === 'TRABAJADOR') {
    const own = await prisma.employeeProfile.findFirst({
      where: { userId: actor.userId, deletedAt: null },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true } },
        agreement: true,
        primaryVenue: { select: { id: true, name: true, colorHex: true } },
      },
    });
    if (!own) {
      throw new NotFoundError('No existe perfil laboral vinculado a tu usuario', 'EMPLOYEE_NOT_FOUND');
    }
    if (requestedEmployeeId && requestedEmployeeId !== own.id) {
      throw new ForbiddenError('Un trabajador solo puede operar sobre su propia ficha laboral');
    }
    return own;
  }

  if (requestedEmployeeId) {
    const found = await prisma.employeeProfile.findFirst({
      where: { id: requestedEmployeeId, deletedAt: null },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true } },
        agreement: true,
        primaryVenue: { select: { id: true, name: true, colorHex: true } },
      },
    });
    if (!found) {
      throw new NotFoundError('Empleado no encontrado', 'EMPLOYEE_NOT_FOUND');
    }
    return found;
  }

  const ownOrFirst = await prisma.employeeProfile.findFirst({
    where: { userId: actor.userId, deletedAt: null },
    include: {
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
      agreement: true,
      primaryVenue: { select: { id: true, name: true, colorHex: true } },
    },
  });
  if (ownOrFirst) return ownOrFirst;

  const fallback = await prisma.employeeProfile.findFirst({
    where: { isActive: true, deletedAt: null },
    include: {
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
      agreement: true,
      primaryVenue: { select: { id: true, name: true, colorHex: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  if (!fallback) {
    throw new NotFoundError('No existen perfiles laborales registrados', 'EMPLOYEE_NOT_FOUND');
  }
  return fallback;
}

// ============================================================================
// PORTAL INSPECCIÓN ITSS (SOLO LECTURA)
// ============================================================================

export async function getInspectionSummary(isInspector: boolean) {
  const todayUtc = getTodayUtcDate();
  const [
    employeesCount,
    timeEntriesCount,
    rectificationsCount,
    pendingRectifications,
    openHrAlerts,
    activeTimeEntriesToday,
    agreements,
    allEntries,
  ] = await Promise.all([
    prisma.employeeProfile.count({ where: { isActive: true, deletedAt: null } }),
    prisma.timeEntry.count(),
    prisma.timeEntryRectification.count(),
    prisma.timeEntryRectification.count({ where: { status: RectificationStatus.PENDING } }),
    prisma.hRAlert.count({ where: { isResolved: false } }),
    prisma.timeEntry.count({ where: { workDate: todayUtc } }),
    prisma.collectiveAgreement.findMany({
      where: { isActive: true, deletedAt: null },
      select: {
        id: true,
        code: true,
        name: true,
        year: true,
        maxAnnualHours: true,
        maxWeeklyHours: true,
        minDailyRestHours: true,
        minWeeklyRestHours: true,
      },
    }),
    prisma.timeEntry.findMany({
      select: {
        id: true,
        employeeId: true,
        workDate: true,
        serverTimestamp: true,
        entryType: true,
        method: true,
        venueId: true,
        prevEntryHash: true,
        integrityHash: true,
      },
      orderBy: { serverTimestamp: 'asc' },
    }),
  ]);

  const chainVerification = verifyTimeEntryChain(allEntries);

  return {
    module: 'hr-inspection-itss',
    readOnly: isInspector,
    complianceStandard: 'RDL 8/2019 - Registro Horario Inmutable',
    chainVerified: chainVerification.valid,
    chainVerification,
    totalEmployees: employeesCount,
    activeTimeEntriesToday,
    pendingRectifications,
    openHrAlerts,
    summary: {
      activeEmployees: employeesCount,
      immutableTimeEntries: timeEntriesCount,
      rectificationRequests: rectificationsCount,
      collectiveAgreements: agreements.map((a) => ({
        ...a,
        maxAnnualHours: Number(a.maxAnnualHours),
        maxWeeklyHours: Number(a.maxWeeklyHours),
        minDailyRestHours: Number(a.minDailyRestHours),
        minWeeklyRestHours: Number(a.minWeeklyRestHours),
      })),
    },
    generatedAt: new Date().toISOString(),
  };
}

export async function getInspectionRecords(filters: {
  employeeId?: string;
  from?: string;
  to?: string;
  venueId?: string;
}) {
  const entryWhere: Prisma.TimeEntryWhereInput = {
    ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
    ...(filters.venueId ? { venueId: filters.venueId } : {}),
    ...(filters.from || filters.to
      ? {
          workDate: {
            ...(filters.from ? { gte: new Date(`${filters.from.slice(0, 10)}T00:00:00.000Z`) } : {}),
            ...(filters.to ? { lte: new Date(`${filters.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
          },
        }
      : {}),
  };

  const [employees, timeEntries, rectifications, agreement] = await Promise.all([
    prisma.employeeProfile.findMany({
      where: {
        deletedAt: null,
        ...(filters.employeeId ? { id: filters.employeeId } : {}),
      },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true } },
        primaryVenue: { select: { id: true, name: true, colorHex: true } },
      },
      orderBy: { employeeCode: 'asc' },
    }),
    prisma.timeEntry.findMany({
      where: entryWhere,
      include: {
        employee: {
          include: {
            user: { select: { firstName: true, lastName: true } },
          },
        },
        venue: { select: { id: true, name: true, colorHex: true } },
      },
      orderBy: { serverTimestamp: 'asc' },
    }),
    prisma.timeEntryRectification.findMany({
      where: {
        ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
        ...(filters.from || filters.to
          ? {
              createdAt: {
                ...(filters.from ? { gte: new Date(`${filters.from.slice(0, 10)}T00:00:00.000Z`) } : {}),
                ...(filters.to ? { lte: new Date(`${filters.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
              },
            }
          : {}),
      },
      include: {
        employee: {
          include: { user: { select: { firstName: true, lastName: true } } },
        },
        requestedByUser: { select: { firstName: true, lastName: true, email: true } },
        reviewedByUser: { select: { firstName: true, lastName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.collectiveAgreement.findFirst({
      where: { isActive: true, deletedAt: null },
      orderBy: { year: 'desc' },
    }),
  ]);

  // Para verificación criptográfica fiable, verificamos los registros completos de los empleados consultados
  const fullChainEntries = await prisma.timeEntry.findMany({
    where: filters.employeeId ? { employeeId: filters.employeeId } : {},
    select: {
      id: true,
      employeeId: true,
      workDate: true,
      serverTimestamp: true,
      entryType: true,
      method: true,
      venueId: true,
      prevEntryHash: true,
      integrityHash: true,
    },
    orderBy: { serverTimestamp: 'asc' },
  });

  const chainVerification = verifyTimeEntryChain(fullChainEntries);

  const employeeSummaries = employees.map((emp) => {
    const empEntries = timeEntries.filter((e) => e.employeeId === emp.id);
    const worked = computeWorkedMinutes(empEntries);
    return {
      id: emp.id,
      employeeCode: emp.employeeCode,
      fullName: `${emp.user.firstName} ${emp.user.lastName}`,
      dniNie: emp.dniNie,
      jobTitle: emp.jobTitle,
      contractType: emp.contractType,
      weeklyHours: Number(emp.weeklyHours),
      primaryVenue: emp.primaryVenue,
      entriesCount: empEntries.length,
      totalWorkedMinutes: worked.workedMinutes,
    };
  });

  const totalWorkedMinutes = employeeSummaries.reduce((acc, e) => acc + e.totalWorkedMinutes, 0);

  return {
    agreement: agreement
      ? {
          id: agreement.id,
          code: agreement.code,
          name: agreement.name,
          year: agreement.year,
          maxAnnualHours: Number(agreement.maxAnnualHours),
          maxWeeklyHours: Number(agreement.maxWeeklyHours),
        }
      : null,
    employees: employeeSummaries,
    timeEntries: timeEntries.map((e) => ({
      ...e,
      latitude: e.latitude !== null ? Number(e.latitude) : null,
      longitude: e.longitude !== null ? Number(e.longitude) : null,
    })),
    rectifications,
    chainVerification,
    totals: {
      employeesCount: employeeSummaries.length,
      entriesCount: timeEntries.length,
      rectificationsCount: rectifications.length,
      totalWorkedMinutes,
    },
  };
}

export async function getInspectionAuditTrail(filters: {
  employeeId?: string;
  from?: string;
  to?: string;
}) {
  const hrEntityTypes = [
    'TimeEntry',
    'TimeEntryRectification',
    'LeaveRequest',
    'HRDocument',
    'HRAlert',
    'CollectiveAgreement',
    'PublicHoliday',
    'EmploymentVariation',
  ];

  const [auditLogs, rectifications] = await Promise.all([
    prisma.auditLog.findMany({
      where: {
        entityType: { in: hrEntityTypes },
        ...(filters.from || filters.to
          ? {
              createdAt: {
                ...(filters.from ? { gte: new Date(`${filters.from.slice(0, 10)}T00:00:00.000Z`) } : {}),
                ...(filters.to ? { lte: new Date(`${filters.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
              },
            }
          : {}),
      },
      include: {
        actorUser: { select: { id: true, firstName: true, lastName: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
    prisma.timeEntryRectification.findMany({
      where: {
        ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
      },
      include: {
        employee: { include: { user: { select: { firstName: true, lastName: true } } } },
        requestedByUser: { select: { firstName: true, lastName: true } },
        reviewedByUser: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ]);

  return { auditLogs, rectifications };
}

export async function exportInspectionReport(
  filters: { employeeId?: string; from?: string; to?: string; venueId?: string },
  format: 'pdf' | 'csv' | 'xlsx',
) {
  const [records, trail] = await Promise.all([
    getInspectionRecords(filters),
    getInspectionAuditTrail(filters),
  ]);

  const report: ItssExportReport = {
    generatedAt: new Date().toISOString(),
    companyName: 'ENTRENAR-T | ERP Deportivo Integral',
    legalStandard: 'RDL 8/2019 - Registro Horario Inmutable',
    filters,
    agreement: records.agreement,
    chainVerification: records.chainVerification,
    employees: records.employees,
    timeEntries: records.timeEntries.map((e) => ({
      id: e.id,
      employeeCode: e.employee.employeeCode,
      employeeName: `${e.employee.user.firstName} ${e.employee.user.lastName}`,
      dniNie: e.employee.dniNie,
      workDate: e.workDate.toISOString().slice(0, 10),
      serverTimestamp: e.serverTimestamp.toISOString(),
      entryType: e.entryType,
      method: e.method,
      venueName: e.venue?.name ?? '-',
      ipAddress: e.ipAddress ?? '-',
      prevEntryHash: e.prevEntryHash ?? '',
      integrityHash: e.integrityHash,
    })),
    rectifications: records.rectifications.map((r) => ({
      id: r.id,
      originalEntryId: r.originalEntryId,
      employeeName: `${r.employee.user.firstName} ${r.employee.user.lastName}`,
      requestedTimestamp: r.requestedTimestamp.toISOString(),
      requestedEntryType: r.requestedEntryType,
      reason: r.reason,
      status: r.status,
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : '',
      integrityHash: r.integrityHash,
      createdAt: r.createdAt.toISOString(),
    })),
    auditLogs: trail.auditLogs.map((a) => ({
      id: a.id,
      actorRole: a.actorRole ?? '-',
      action: a.action,
      entityType: a.entityType,
      entityId: a.entityId,
      createdAt: a.createdAt.toISOString(),
    })),
  };

  const stamp = new Date().toISOString().slice(0, 10);

  if (format === 'csv') {
    const csv = buildItssCsv(report);
    return {
      contentType: 'text/csv; charset=utf-8',
      filename: `registro-horario-itss-${stamp}.csv`,
      data: Buffer.from(csv, 'utf8'),
    };
  }

  if (format === 'xlsx') {
    const xlsxBuffer = buildItssXlsxBuffer(report);
    return {
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `registro-horario-itss-${stamp}.xlsx`,
      data: xlsxBuffer,
    };
  }

  const pdfBuffer = await buildItssPdfBuffer(report);
  return {
    contentType: 'application/pdf',
    filename: `registro-horario-itss-${stamp}.pdf`,
    data: pdfBuffer,
  };
}

// ============================================================================
// FICHAJE INMUTABLE Y RECTIFICACIONES
// ============================================================================

export async function getTodayTimeEntries(
  employeeId: string | undefined,
  actor: { userId: string; role: Role },
) {
  const employee = await resolveTargetEmployee(employeeId, actor);
  const todayUtc = getTodayUtcDate();

  const entries = await prisma.timeEntry.findMany({
    where: {
      employeeId: employee.id,
      workDate: todayUtc,
    },
    include: {
      venue: { select: { id: true, name: true, colorHex: true } },
    },
    orderBy: { serverTimestamp: 'asc' },
  });

  const computed = computeWorkedMinutes(entries);

  return {
    employee: {
      id: employee.id,
      employeeCode: employee.employeeCode,
      fullName: `${employee.user.firstName} ${employee.user.lastName}`,
      jobTitle: employee.jobTitle,
      weeklyHours: Number(employee.weeklyHours),
      primaryVenue: employee.primaryVenue,
    },
    workDate: todayUtc.toISOString().slice(0, 10),
    entries: entries.map((e) => ({
      ...e,
      latitude: e.latitude !== null ? Number(e.latitude) : null,
      longitude: e.longitude !== null ? Number(e.longitude) : null,
    })),
    ...computed,
  };
}

export async function listTimeEntries(
  filters: { employeeId?: string; from?: string; to?: string; venueId?: string },
  actor: { userId: string; role: Role },
) {
  let effectiveEmployeeId = filters.employeeId;
  if (actor.role === 'TRABAJADOR') {
    const own = await resolveTargetEmployee(undefined, actor);
    effectiveEmployeeId = own.id;
  }

  const entries = await prisma.timeEntry.findMany({
    where: {
      ...(effectiveEmployeeId ? { employeeId: effectiveEmployeeId } : {}),
      ...(filters.venueId ? { venueId: filters.venueId } : {}),
      ...(filters.from || filters.to
        ? {
            workDate: {
              ...(filters.from ? { gte: new Date(`${filters.from.slice(0, 10)}T00:00:00.000Z`) } : {}),
              ...(filters.to ? { lte: new Date(`${filters.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    },
    include: {
      employee: {
        include: { user: { select: { firstName: true, lastName: true } } },
      },
      venue: { select: { id: true, name: true, colorHex: true } },
    },
    orderBy: { serverTimestamp: 'desc' },
    take: 200,
  });

  return entries.map((e) => ({
    ...e,
    latitude: e.latitude !== null ? Number(e.latitude) : null,
    longitude: e.longitude !== null ? Number(e.longitude) : null,
  }));
}

export async function clockTimeEntry(
  input: ClockEntryInput,
  actor: { userId: string; role: Role },
  meta: { ipAddress?: string; userAgent?: string },
) {
  const employee = await resolveTargetEmployee(input.employeeId, actor);
  const todayUtc = getTodayUtcDate();
  const serverTimestamp = new Date();

  const [todayEntries, lastEntry] = await Promise.all([
    prisma.timeEntry.findMany({
      where: { employeeId: employee.id, workDate: todayUtc },
      orderBy: { serverTimestamp: 'asc' },
    }),
    prisma.timeEntry.findFirst({
      where: { employeeId: employee.id },
      orderBy: { serverTimestamp: 'desc' },
    }),
  ]);

  const transition = validateClockTransition(todayEntries, input.entryType);
  if (!transition.valid) {
    throw new BadRequestError(transition.reason ?? 'Transición de fichaje inválida');
  }

  const prevEntryHash = lastEntry?.integrityHash ?? null;
  const venueId = input.venueId ?? employee.primaryVenueId ?? null;
  const integrityHash = computeTimeEntryHash({
    employeeId: employee.id,
    workDateIso: todayUtc.toISOString().slice(0, 10),
    serverTimestampIso: serverTimestamp.toISOString(),
    entryType: input.entryType,
    method: input.method,
    venueId,
    prevEntryHash,
  });

  const entry = await prisma.$transaction(async (tx) => {
    const created = await tx.timeEntry.create({
      data: {
        employeeId: employee.id,
        venueId,
        serverTimestamp,
        workDate: todayUtc,
        entryType: input.entryType,
        method: input.method,
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        notes: input.notes ?? null,
        prevEntryHash,
        integrityHash,
      },
      include: {
        venue: { select: { id: true, name: true, colorHex: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'TIME_ENTRY_CLOCK',
        entityType: 'TimeEntry',
        entityId: created.id,
        afterData: {
          employeeId: employee.id,
          entryType: created.entryType,
          integrityHash: created.integrityHash,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx,
    );

    return created;
  });

  const summary = computeWorkedMinutes([...todayEntries, entry], serverTimestamp);

  return {
    entry: {
      ...entry,
      latitude: entry.latitude !== null ? Number(entry.latitude) : null,
      longitude: entry.longitude !== null ? Number(entry.longitude) : null,
    },
    ...summary,
  };
}

export async function listRectifications(actor: { userId: string; role: Role }) {
  const own =
    actor.role === 'TRABAJADOR' ? await resolveTargetEmployee(undefined, actor) : null;

  return prisma.timeEntryRectification.findMany({
    where: own ? { employeeId: own.id } : {},
    include: {
      employee: {
        include: { user: { select: { firstName: true, lastName: true } } },
      },
      originalEntry: true,
      requestedByUser: { select: { id: true, firstName: true, lastName: true, email: true } },
      reviewedByUser: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createRectification(
  input: CreateRectificationInput,
  actor: { userId: string; role: Role },
  meta: { ipAddress?: string; userAgent?: string },
) {
  const originalEntry = await prisma.timeEntry.findUnique({
    where: { id: input.originalEntryId },
  });
  if (!originalEntry) {
    throw new NotFoundError('Fichaje original no encontrado', 'TIME_ENTRY_NOT_FOUND');
  }

  if (actor.role === 'TRABAJADOR') {
    const own = await resolveTargetEmployee(undefined, actor);
    if (originalEntry.employeeId !== own.id) {
      throw new ForbiddenError('Solo puedes solicitar rectificaciones de tus propios fichajes');
    }
  }

  const createdAt = new Date();
  const requestedTs = new Date(input.requestedTimestamp);
  if (Number.isNaN(requestedTs.getTime())) {
    throw new BadRequestError('Fecha/hora solicitada inválida');
  }

  const integrityHash = computeRectificationHash({
    originalEntryId: originalEntry.id,
    employeeId: originalEntry.employeeId,
    requestedTimestampIso: requestedTs.toISOString(),
    requestedEntryType: input.requestedEntryType,
    reason: input.reason,
    requestedByUserId: actor.userId,
    createdAtIso: createdAt.toISOString(),
  });

  return prisma.$transaction(async (tx) => {
    const rectification = await tx.timeEntryRectification.create({
      data: {
        originalEntryId: originalEntry.id,
        employeeId: originalEntry.employeeId,
        requestedTimestamp: requestedTs,
        requestedEntryType: input.requestedEntryType,
        reason: input.reason,
        status: RectificationStatus.PENDING,
        requestedByUserId: actor.userId,
        integrityHash,
        createdAt,
      },
      include: {
        employee: { include: { user: { select: { firstName: true, lastName: true } } } },
        originalEntry: true,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'TIME_ENTRY_RECTIFICATION_CREATE',
        entityType: 'TimeEntryRectification',
        entityId: rectification.id,
        afterData: {
          originalEntryId: originalEntry.id,
          requestedEntryType: rectification.requestedEntryType,
          reason: rectification.reason,
          integrityHash: rectification.integrityHash,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx,
    );

    return rectification;
  });
}

export async function reviewRectification(
  id: string,
  input: ReviewRectificationInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.timeEntryRectification.findUnique({
    where: { id },
  });
  if (!existing) {
    throw new NotFoundError('Rectificación no encontrada', 'RECTIFICATION_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.timeEntryRectification.update({
      where: { id },
      data: {
        status: input.status,
        reviewedByUserId: actor.userId,
        reviewedAt: new Date(),
        reviewNotes: input.reviewNotes ?? null,
      },
      include: {
        employee: { include: { user: { select: { firstName: true, lastName: true } } } },
        originalEntry: true,
        reviewedByUser: { select: { firstName: true, lastName: true, email: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: `TIME_ENTRY_RECTIFICATION_${input.status}`,
        entityType: 'TimeEntryRectification',
        entityId: updated.id,
        beforeData: { status: existing.status },
        afterData: { status: updated.status, reviewNotes: updated.reviewNotes },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}

// ============================================================================
// CONVENIO, FESTIVOS, PLANTILLA Y VARIACIONES
// ============================================================================

export async function listEmployees() {
  const employees = await prisma.employeeProfile.findMany({
    where: { deletedAt: null },
    include: {
      user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
      primaryVenue: { select: { id: true, code: true, name: true, colorHex: true } },
      agreement: { select: { id: true, code: true, name: true, maxAnnualHours: true } },
      variations: { orderBy: { effectiveDate: 'desc' }, take: 5 },
      _count: {
        select: {
          timeEntries: true,
          hrDocuments: { where: { deletedAt: null } },
          hrAlerts: { where: { isResolved: false } },
        },
      },
    },
    orderBy: { employeeCode: 'asc' },
  });

  return employees.map((e) => ({
    ...e,
    weeklyHours: Number(e.weeklyHours),
    expectedAnnualHours: Math.round(Number(e.weeklyHours) * 48),
    agreement: e.agreement
      ? { ...e.agreement, maxAnnualHours: Number(e.agreement.maxAnnualHours) }
      : null,
  }));
}

export async function getMyEmployeeProfile(userId: string) {
  const employee = await prisma.employeeProfile.findFirst({
    where: { userId, deletedAt: null },
    include: {
      user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
      primaryVenue: { select: { id: true, code: true, name: true, colorHex: true } },
      agreement: true,
      variations: { orderBy: { effectiveDate: 'desc' } },
    },
  });
  if (!employee) {
    throw new NotFoundError('No existe perfil laboral vinculado a tu usuario', 'EMPLOYEE_NOT_FOUND');
  }
  return {
    ...employee,
    weeklyHours: Number(employee.weeklyHours),
    expectedAnnualHours: Math.round(Number(employee.weeklyHours) * 48),
  };
}

export async function getActiveAgreement() {
  const agreement = await prisma.collectiveAgreement.findFirst({
    where: { isActive: true, deletedAt: null },
    orderBy: { year: 'desc' },
  });
  if (!agreement) return null;

  return {
    ...agreement,
    maxAnnualHours: Number(agreement.maxAnnualHours),
    maxWeeklyHours: Number(agreement.maxWeeklyHours),
    minDailyRestHours: Number(agreement.minDailyRestHours),
    minWeeklyRestHours: Number(agreement.minWeeklyRestHours),
    overtimeWarningRatio: Number(agreement.overtimeWarningRatio),
  };
}

export async function updateAgreement(
  id: string,
  input: UpdateAgreementInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.collectiveAgreement.findFirst({
    where: { id, deletedAt: null },
  });
  if (!existing) {
    throw new NotFoundError('Convenio colectivo no encontrado', 'AGREEMENT_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.collectiveAgreement.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.maxAnnualHours !== undefined ? { maxAnnualHours: input.maxAnnualHours } : {}),
        ...(input.maxWeeklyHours !== undefined ? { maxWeeklyHours: input.maxWeeklyHours } : {}),
        ...(input.minDailyRestHours !== undefined
          ? { minDailyRestHours: input.minDailyRestHours }
          : {}),
        ...(input.minWeeklyRestHours !== undefined
          ? { minWeeklyRestHours: input.minWeeklyRestHours }
          : {}),
        ...(input.annualVacationDays !== undefined
          ? { annualVacationDays: input.annualVacationDays }
          : {}),
        ...(input.personalDays !== undefined ? { personalDays: input.personalDays } : {}),
        ...(input.overtimeWarningRatio !== undefined
          ? { overtimeWarningRatio: input.overtimeWarningRatio }
          : {}),
        ...(input.rulesJson !== undefined
          ? { rulesJson: input.rulesJson as Prisma.InputJsonValue }
          : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'AGREEMENT_UPDATE',
        entityType: 'CollectiveAgreement',
        entityId: updated.id,
        afterData: {
          maxAnnualHours: Number(updated.maxAnnualHours),
          maxWeeklyHours: Number(updated.maxWeeklyHours),
          annualVacationDays: updated.annualVacationDays,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return {
      ...updated,
      maxAnnualHours: Number(updated.maxAnnualHours),
      maxWeeklyHours: Number(updated.maxWeeklyHours),
      minDailyRestHours: Number(updated.minDailyRestHours),
      minWeeklyRestHours: Number(updated.minWeeklyRestHours),
      overtimeWarningRatio: Number(updated.overtimeWarningRatio),
    };
  });
}

export async function listHolidays(year?: number) {
  return prisma.publicHoliday.findMany({
    where: year ? { year } : {},
    orderBy: { date: 'asc' },
  });
}

export async function createHoliday(
  input: CreateHolidayInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const dateObj = new Date(`${input.date}T00:00:00.000Z`);
  const year = dateObj.getUTCFullYear();

  return prisma.$transaction(async (tx) => {
    const holiday = await tx.publicHoliday.create({
      data: {
        agreementId: input.agreementId ?? null,
        date: dateObj,
        name: input.name,
        scope: input.scope,
        regionCode: input.regionCode ?? null,
        city: input.city ?? null,
        year,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'PUBLIC_HOLIDAY_CREATE',
        entityType: 'PublicHoliday',
        entityId: holiday.id,
        afterData: { date: input.date, name: holiday.name, scope: holiday.scope },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return holiday;
  });
}

export async function deleteHoliday(
  id: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.publicHoliday.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Festivo no encontrado', 'HOLIDAY_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    await tx.publicHoliday.delete({ where: { id } });
    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'PUBLIC_HOLIDAY_DELETE',
        entityType: 'PublicHoliday',
        entityId: id,
        beforeData: { name: existing.name },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );
  });
}

export async function listEmployeeVariations(employeeId: string) {
  return prisma.employmentVariation.findMany({
    where: { employeeId },
    include: {
      recordedByUser: { select: { firstName: true, lastName: true, email: true } },
    },
    orderBy: { effectiveDate: 'desc' },
  });
}

export async function createEmployeeVariation(
  employeeId: string,
  input: CreateVariationInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const employee = await prisma.employeeProfile.findFirst({
    where: { id: employeeId, deletedAt: null },
  });
  if (!employee) {
    throw new NotFoundError('Empleado no encontrado', 'EMPLOYEE_NOT_FOUND');
  }

  const prevHours = Number(employee.weeklyHours);
  const expectedAnnualHours = Math.round(input.newWeeklyHours * 48);

  return prisma.$transaction(async (tx) => {
    const variation = await tx.employmentVariation.create({
      data: {
        employeeId,
        variationType: input.variationType,
        effectiveDate: new Date(`${input.effectiveDate}T00:00:00.000Z`),
        previousValueJson: {
          weeklyHours: prevHours,
          contractType: employee.contractType,
          jobTitle: employee.jobTitle,
        },
        newValueJson: {
          weeklyHours: input.newWeeklyHours,
          contractType: input.newContractType ?? employee.contractType,
          jobTitle: input.newJobTitle ?? employee.jobTitle,
          expectedAnnualHours,
        },
        reason: input.reason ?? null,
        recordedByUserId: actor.userId,
      },
    });

    const updatedEmployee = await tx.employeeProfile.update({
      where: { id: employeeId },
      data: {
        weeklyHours: input.newWeeklyHours,
        ...(input.newContractType ? { contractType: input.newContractType } : {}),
        ...(input.newJobTitle ? { jobTitle: input.newJobTitle } : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'EMPLOYMENT_VARIATION_CREATE',
        entityType: 'EmploymentVariation',
        entityId: variation.id,
        beforeData: { weeklyHours: prevHours },
        afterData: { weeklyHours: input.newWeeklyHours, expectedAnnualHours },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return {
      variation,
      employee: {
        ...updatedEmployee,
        weeklyHours: Number(updatedEmployee.weeklyHours),
        expectedAnnualHours,
      },
    };
  });
}

// ============================================================================
// VACACIONES Y PERMISOS (LeaveRequest)
// ============================================================================

export async function listLeaves(
  filters: { employeeId?: string; status?: LeaveStatus },
  actor: { userId: string; role: Role },
) {
  let effectiveEmployeeId = filters.employeeId;
  if (actor.role === 'TRABAJADOR') {
    const own = await resolveTargetEmployee(undefined, actor);
    effectiveEmployeeId = own.id;
  }

  const leaves = await prisma.leaveRequest.findMany({
    where: {
      ...(effectiveEmployeeId ? { employeeId: effectiveEmployeeId } : {}),
      ...(filters.status ? { status: filters.status } : {}),
    },
    include: {
      employee: {
        include: { user: { select: { firstName: true, lastName: true, email: true } } },
      },
      reviewedByUser: { select: { firstName: true, lastName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return leaves.map((l) => ({
    ...l,
    totalDays: Number(l.totalDays),
  }));
}

export async function getLeaveBalance(
  employeeId: string | undefined,
  actor: { userId: string; role: Role },
) {
  const employee = await resolveTargetEmployee(employeeId, actor);
  const agreement =
    employee.agreement ??
    (await prisma.collectiveAgreement.findFirst({
      where: { isActive: true, deletedAt: null },
      orderBy: { year: 'desc' },
    }));

  const currentYear = new Date().getUTCFullYear();
  const yearStart = new Date(`${currentYear}-01-01T00:00:00.000Z`);
  const yearEnd = new Date(`${currentYear}-12-31T23:59:59.999Z`);

  const requests = await prisma.leaveRequest.findMany({
    where: {
      employeeId: employee.id,
      status: { in: [LeaveStatus.APPROVED, LeaveStatus.PENDING] },
      startDate: { gte: yearStart, lte: yearEnd },
    },
  });

  const types = [
    'VACACIONES',
    'ASUNTOS_PROPIOS',
    'HOSPITALIZACION',
    'DEFUNCION',
    'CONCILIACION_FAMILIAR',
    'PERMISO_RETRIBUIDO',
  ];

  const balances = types.map((leaveType) => {
    const approvedDays = requests
      .filter((r) => r.type === leaveType && r.status === LeaveStatus.APPROVED)
      .reduce((sum, r) => sum + Number(r.totalDays), 0);
    const pendingDays = requests
      .filter((r) => r.type === leaveType && r.status === LeaveStatus.PENDING)
      .reduce((sum, r) => sum + Number(r.totalDays), 0);

    const validation = validateLeaveAgainstAgreement({
      leaveType,
      requestedDays: 0,
      usedDaysInYear: approvedDays,
      agreement: agreement ?? {
        annualVacationDays: 30,
        personalDays: 2,
        rulesJson: {},
      },
    });

    return {
      type: leaveType,
      maxAllowedDays: validation.maxAllowedDays,
      usedDays: approvedDays,
      pendingDays,
      remainingDays: Math.max(0, validation.maxAllowedDays - approvedDays),
    };
  });

  return { employeeId: employee.id, year: currentYear, balances };
}

export async function createLeaveRequest(
  input: CreateLeaveInput,
  actor: { userId: string; role: Role },
  meta: { ipAddress?: string; userAgent?: string },
) {
  const employee = await resolveTargetEmployee(input.employeeId, actor);
  const agreement =
    employee.agreement ??
    (await prisma.collectiveAgreement.findFirst({
      where: { isActive: true, deletedAt: null },
      orderBy: { year: 'desc' },
    }));

  const year = new Date(`${input.startDate}T00:00:00.000Z`).getUTCFullYear();
  const holidays = await prisma.publicHoliday.findMany({
    where: { year },
    select: { date: true },
  });
  const holidayDatesIso = holidays.map((h) => h.date.toISOString().slice(0, 10));

  const requestedDays = countWorkingDaysExcludingHolidays(
    input.startDate,
    input.endDate,
    holidayDatesIso,
  );

  const usedRequests = await prisma.leaveRequest.findMany({
    where: {
      employeeId: employee.id,
      type: input.type,
      status: { in: [LeaveStatus.APPROVED, LeaveStatus.PENDING] },
      startDate: {
        gte: new Date(`${year}-01-01T00:00:00.000Z`),
        lte: new Date(`${year}-12-31T23:59:59.999Z`),
      },
    },
  });
  const usedDaysInYear = usedRequests.reduce((sum, r) => sum + Number(r.totalDays), 0);

  const validation = validateLeaveAgainstAgreement({
    leaveType: input.type,
    requestedDays,
    usedDaysInYear,
    agreement: agreement ?? { annualVacationDays: 30, personalDays: 2, rulesJson: {} },
  });

  if (requestedDays <= 0) {
    throw new BadRequestError(
      'El periodo seleccionado no contiene días laborables (excluyendo fines de semana y festivos)',
    );
  }

  return prisma.$transaction(async (tx) => {
    const leave = await tx.leaveRequest.create({
      data: {
        employeeId: employee.id,
        type: input.type,
        status: LeaveStatus.PENDING,
        startDate: new Date(`${input.startDate}T00:00:00.000Z`),
        endDate: new Date(`${input.endDate}T00:00:00.000Z`),
        totalDays: requestedDays,
        reason: input.reason ?? null,
        justificationFileUrl: input.justificationFileUrl ?? null,
        agreementValidationSnapshot: validation as unknown as Prisma.InputJsonValue,
      },
      include: {
        employee: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'LEAVE_REQUEST_CREATE',
        entityType: 'LeaveRequest',
        entityId: leave.id,
        afterData: {
          employeeId: employee.id,
          type: leave.type,
          totalDays: requestedDays,
          validAgainstAgreement: validation.valid,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx,
    );

    return {
      ...leave,
      totalDays: Number(leave.totalDays),
    };
  });
}

export async function reviewLeaveRequest(
  id: string,
  input: ReviewLeaveInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.leaveRequest.findUnique({
    where: { id },
    include: { employee: true },
  });
  if (!existing) {
    throw new NotFoundError('Solicitud de ausencia no encontrada', 'LEAVE_NOT_FOUND');
  }

  if (actor.role === 'TRABAJADOR') {
    if (existing.employee.userId !== actor.userId || input.status !== LeaveStatus.CANCELLED) {
      throw new ForbiddenError('Un trabajador solo puede cancelar sus propias solicitudes pendientes');
    }
    if (existing.status !== LeaveStatus.PENDING) {
      throw new BadRequestError('Solo se pueden cancelar solicitudes en estado PENDING');
    }
  } else if (actor.role !== 'SUPER_ADMIN') {
    throw new ForbiddenError('Solo SUPER_ADMIN puede aprobar o rechazar solicitudes');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.leaveRequest.update({
      where: { id },
      data: {
        status: input.status,
        reviewedByUserId: actor.userId,
        reviewedAt: new Date(),
        reviewNotes: input.reviewNotes ?? null,
      },
      include: {
        employee: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: `LEAVE_REQUEST_${input.status}`,
        entityType: 'LeaveRequest',
        entityId: updated.id,
        beforeData: { status: existing.status },
        afterData: { status: updated.status },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return {
      ...updated,
      totalDays: Number(updated.totalDays),
    };
  });
}

// ============================================================================
// GESTOR DOCUMENTAL LABORAL (HRDocument)
// ============================================================================

export async function listHrDocuments(
  filters: { employeeId?: string; category?: string },
  actor: { userId: string; role: Role },
) {
  let effectiveEmployeeId = filters.employeeId;
  if (actor.role === 'TRABAJADOR') {
    const own = await resolveTargetEmployee(undefined, actor);
    effectiveEmployeeId = own.id;
  }

  return prisma.hRDocument.findMany({
    where: {
      deletedAt: null,
      ...(effectiveEmployeeId ? { employeeId: effectiveEmployeeId } : {}),
      ...(filters.category ? { category: filters.category } : {}),
    },
    include: {
      employee: {
        include: { user: { select: { firstName: true, lastName: true } } },
      },
      verifiedByUser: { select: { firstName: true, lastName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createHrDocument(
  input: CreateHrDocumentInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  if (actor.role === 'TRABAJADOR') {
    const own = await resolveTargetEmployee(undefined, actor);
    if (input.employeeId !== own.id) {
      throw new ForbiddenError('Solo puedes subir documentos a tu propio perfil');
    }
  }

  return prisma.$transaction(async (tx) => {
    const doc = await tx.hRDocument.create({
      data: {
        employeeId: input.employeeId,
        title: input.title,
        category: input.category,
        fileUrl: input.fileUrl ?? null,
        issuedAt: input.issuedAt ? new Date(input.issuedAt) : null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        isMandatory: input.isMandatory,
        status: DocumentStatus.PENDIENTE,
        notes: input.notes ?? null,
      },
      include: {
        employee: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'HR_DOCUMENT_CREATE',
        entityType: 'HRDocument',
        entityId: doc.id,
        afterData: { employeeId: doc.employeeId, category: doc.category, title: doc.title },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return doc;
  });
}

export async function signHrDocument(
  id: string,
  input: SignHrDocumentInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.hRDocument.findFirst({
    where: { id, deletedAt: null },
    include: { employee: true },
  });
  if (!existing) {
    throw new NotFoundError('Documento laboral no encontrado', 'HR_DOCUMENT_NOT_FOUND');
  }

  if (actor.role === 'TRABAJADOR' && existing.employee.userId !== actor.userId) {
    throw new ForbiddenError('No puedes firmar documentos de otro trabajador');
  }

  const nextStatus = input.verify
    ? DocumentStatus.VERIFICADO
    : input.signatureDataUrl
      ? DocumentStatus.FIRMADO
      : existing.status;

  if (input.verify && actor.role === 'TRABAJADOR') {
    throw new ForbiddenError('Solo dirección o administración pueden verificar documentos');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.hRDocument.update({
      where: { id },
      data: {
        status: nextStatus,
        ...(input.signatureDataUrl
          ? { signatureDataUrl: input.signatureDataUrl, signedAt: new Date() }
          : {}),
        ...(input.verify ? { verifiedByUserId: actor.userId, verifiedAt: new Date() } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: {
        employee: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: input.verify ? 'HR_DOCUMENT_VERIFY' : 'HR_DOCUMENT_SIGN',
        entityType: 'HRDocument',
        entityId: updated.id,
        beforeData: { status: existing.status },
        afterData: { status: updated.status },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}

// ============================================================================
// ALERTAS LABORALES (HRAlert)
// ============================================================================

export async function listHrAlerts(
  filters: { employeeId?: string; includeResolved?: boolean },
  actor: { userId: string; role: Role },
) {
  let effectiveEmployeeId = filters.employeeId;
  if (actor.role === 'TRABAJADOR') {
    const own = await resolveTargetEmployee(undefined, actor);
    effectiveEmployeeId = own.id;
  }

  return prisma.hRAlert.findMany({
    where: {
      ...(effectiveEmployeeId ? { employeeId: effectiveEmployeeId } : {}),
      ...(filters.includeResolved ? {} : { isResolved: false }),
    },
    include: {
      employee: {
        include: { user: { select: { firstName: true, lastName: true } } },
      },
      resolvedByUser: { select: { firstName: true, lastName: true } },
    },
    orderBy: [{ isResolved: 'asc' }, { severity: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function createHrAlert(
  input: CreateAlertInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  return prisma.$transaction(async (tx) => {
    const alert = await tx.hRAlert.create({
      data: {
        employeeId: input.employeeId ?? null,
        type: input.type,
        severity: input.severity,
        title: input.title,
        description: input.description,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
      },
      include: {
        employee: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'HR_ALERT_CREATE',
        entityType: 'HRAlert',
        entityId: alert.id,
        afterData: { type: alert.type, severity: alert.severity, employeeId: alert.employeeId },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return alert;
  });
}

export async function scanHrAlerts(actor: {
  userId: string;
  role: Role;
  ipAddress?: string;
  userAgent?: string;
}) {
  const employees = await prisma.employeeProfile.findMany({
    where: { isActive: true, deletedAt: null },
    include: {
      user: { select: { firstName: true, lastName: true } },
      timeEntries: {
        orderBy: { serverTimestamp: 'desc' },
        take: 40,
      },
      hrDocuments: {
        where: { deletedAt: null },
      },
      hrAlerts: {
        where: { isResolved: false },
      },
    },
  });

  const createdAlerts = [];

  for (const emp of employees) {
    const detected = evaluateEmployeeAlerts({
      employee: {
        id: emp.id,
        fullName: `${emp.user.firstName} ${emp.user.lastName}`,
        jobTitle: emp.jobTitle,
      },
      recentEntries: emp.timeEntries,
      documents: emp.hrDocuments,
    });

    for (const item of detected) {
      const duplicate = emp.hrAlerts.some(
        (existing) => existing.type === item.type && existing.title === item.title,
      );
      if (duplicate) continue;

      const alert = await prisma.hRAlert.create({
        data: {
          employeeId: item.employeeId,
          type: item.type as HRAlertType,
          severity: item.severity as HRAlertSeverity,
          title: item.title,
          description: item.description,
          dueDate: item.dueDate ?? null,
        },
        include: {
          employee: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
      });
      createdAlerts.push(alert);
    }
  }

  await recordAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: 'HR_ALERT_SCAN',
    entityType: 'HRAlert',
    entityId: 'scan',
    afterData: { createdCount: createdAlerts.length },
    ipAddress: actor.ipAddress,
    userAgent: actor.userAgent,
  });

  return { createdCount: createdAlerts.length, alerts: createdAlerts };
}

export async function resolveHrAlert(
  id: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.hRAlert.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Alerta laboral no encontrada', 'HR_ALERT_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.hRAlert.update({
      where: { id },
      data: {
        isResolved: true,
        resolvedAt: new Date(),
        resolvedByUserId: actor.userId,
      },
      include: {
        employee: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'HR_ALERT_RESOLVE',
        entityType: 'HRAlert',
        entityId: updated.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}
