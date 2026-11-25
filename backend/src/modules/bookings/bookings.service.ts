import {
  BookingStatus,
  MembershipStatus,
  NotificationChannel,
  NotificationTrigger,
  type Prisma,
  type Role,
} from '@prisma/client';
import { recordAuditLog } from '../../shared/audit';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../shared/errors';
import { prisma } from '../../shared/prisma';
import { buildWhatsAppUrl } from '../notifications/notifications.renderer';
import {
  computeWaitlistPromotion,
  evaluateCancellationPolicy,
  expandGroupSessions,
} from './bookings.logic';
import {
  type CancelSessionInput,
  type CreateBookingInput,
  type CreateGroupInput,
  type CreateSessionInput,
  type GenerateSessionsInput,
  type UpdateAttendanceInput,
  type UpdateGroupInput,
  type UpdateSessionInput,
} from './bookings.schema';

const CONFIRMED_OCCUPANCY_STATUSES = new Set<BookingStatus>([
  BookingStatus.RESERVADA,
  BookingStatus.ASISTIDA,
  BookingStatus.NO_SHOW,
]);

function enrichSessionWithCounts<
  T extends {
    capacity: number;
    bookings: Array<{ status: BookingStatus }>;
  },
>(session: T) {
  const confirmedCount = session.bookings.filter((b) =>
    CONFIRMED_OCCUPANCY_STATUSES.has(b.status),
  ).length;
  const waitlistCount = session.bookings.filter(
    (b) => b.status === BookingStatus.LISTA_ESPERA,
  ).length;
  const availableSpots = Math.max(0, session.capacity - confirmedCount);
  return {
    ...session,
    confirmedCount,
    waitlistCount,
    availableSpots,
  };
}

export async function listInstructors() {
  return prisma.employeeProfile.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      user: { isActive: true, deletedAt: null },
    },
    select: {
      id: true,
      employeeCode: true,
      jobTitle: true,
      primaryVenueId: true,
      primaryVenue: {
        select: { id: true, code: true, name: true, colorHex: true },
      },
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
        },
      },
    },
    orderBy: { user: { firstName: 'asc' } },
  });
}

export async function listActivityGroups() {
  return prisma.activityGroup.findMany({
    where: { deletedAt: null },
    include: {
      venue: { select: { id: true, code: true, name: true, colorHex: true } },
      service: {
        select: { id: true, code: true, name: true, cancellationHours: true, durationMinutes: true },
      },
      instructor: {
        select: {
          id: true,
          jobTitle: true,
          user: { select: { id: true, firstName: true, lastName: true } },
        },
      },
      _count: {
        select: { sessions: { where: { deletedAt: null } } },
      },
    },
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
  });
}

export async function createActivityGroup(
  input: CreateGroupInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  return prisma.$transaction(async (tx) => {
    const group = await tx.activityGroup.create({
      data: {
        venueId: input.venueId,
        serviceId: input.serviceId,
        instructorId: input.instructorId ?? null,
        code: input.code,
        name: input.name,
        level: input.level ?? null,
        maxCapacity: input.maxCapacity,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
        validFrom: new Date(input.validFrom),
        validUntil: input.validUntil ? new Date(input.validUntil) : null,
        isActive: input.isActive,
      },
      include: {
        venue: { select: { id: true, code: true, name: true, colorHex: true } },
        service: { select: { id: true, code: true, name: true } },
        instructor: {
          select: {
            id: true,
            user: { select: { id: true, firstName: true, lastName: true } },
          },
        },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'ACTIVITY_GROUP_CREATE',
        entityType: 'ActivityGroup',
        entityId: group.id,
        afterData: { code: group.code, name: group.name, dayOfWeek: group.dayOfWeek },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return group;
  });
}

export async function updateActivityGroup(
  id: string,
  input: UpdateGroupInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.activityGroup.findFirst({
    where: { id, deletedAt: null },
  });
  if (!existing) {
    throw new NotFoundError('Grupo de actividad no encontrado', 'GROUP_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.activityGroup.update({
      where: { id },
      data: {
        ...(input.venueId !== undefined ? { venueId: input.venueId } : {}),
        ...(input.serviceId !== undefined ? { serviceId: input.serviceId } : {}),
        ...(input.instructorId !== undefined ? { instructorId: input.instructorId } : {}),
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.level !== undefined ? { level: input.level } : {}),
        ...(input.maxCapacity !== undefined ? { maxCapacity: input.maxCapacity } : {}),
        ...(input.dayOfWeek !== undefined ? { dayOfWeek: input.dayOfWeek } : {}),
        ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
        ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
        ...(input.validFrom !== undefined ? { validFrom: new Date(input.validFrom) } : {}),
        ...(input.validUntil !== undefined
          ? { validUntil: input.validUntil ? new Date(input.validUntil) : null }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: {
        venue: { select: { id: true, code: true, name: true, colorHex: true } },
        service: { select: { id: true, code: true, name: true } },
        instructor: {
          select: {
            id: true,
            user: { select: { id: true, firstName: true, lastName: true } },
          },
        },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'ACTIVITY_GROUP_UPDATE',
        entityType: 'ActivityGroup',
        entityId: updated.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}

export async function softDeleteActivityGroup(
  id: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.activityGroup.findFirst({
    where: { id, deletedAt: null },
  });
  if (!existing) {
    throw new NotFoundError('Grupo de actividad no encontrado', 'GROUP_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.activityGroup.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'ACTIVITY_GROUP_SOFT_DELETE',
        entityType: 'ActivityGroup',
        entityId: deleted.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return deleted;
  });
}

export async function generateSessionsFromGroup(
  groupId: string,
  input: GenerateSessionsInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const group = await prisma.activityGroup.findFirst({
    where: { id: groupId, deletedAt: null },
  });
  if (!group) {
    throw new NotFoundError('Grupo de actividad no encontrado', 'GROUP_NOT_FOUND');
  }

  const fromDate = input.fromDate ? new Date(input.fromDate) : new Date();
  const windows = expandGroupSessions(
    {
      dayOfWeek: group.dayOfWeek,
      startTime: group.startTime,
      endTime: group.endTime,
      validFrom: group.validFrom,
      validUntil: group.validUntil,
    },
    fromDate,
    input.weeksAhead,
  );

  const existingSessions = await prisma.classSession.findMany({
    where: {
      groupId: group.id,
      deletedAt: null,
      startsAt: { gte: fromDate },
    },
    select: { startsAt: true },
  });

  const existingKeys = new Set(existingSessions.map((s) => s.startsAt.getTime()));
  const toCreate = windows.filter((w) => !existingKeys.has(w.startsAt.getTime()));

  const created = await prisma.$transaction(async (tx) => {
    const sessions = await Promise.all(
      toCreate.map((w) =>
        tx.classSession.create({
          data: {
            venueId: group.venueId,
            serviceId: group.serviceId,
            groupId: group.id,
            instructorId: group.instructorId,
            title: group.name,
            startsAt: w.startsAt,
            endsAt: w.endsAt,
            capacity: group.maxCapacity,
          },
          include: {
            venue: { select: { id: true, code: true, name: true, colorHex: true } },
            service: { select: { id: true, code: true, name: true, cancellationHours: true } },
          },
        }),
      ),
    );

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'GROUP_GENERATE_SESSIONS',
        entityType: 'ActivityGroup',
        entityId: group.id,
        afterData: { createdCount: sessions.length, weeksAhead: input.weeksAhead },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return sessions;
  });

  return {
    createdCount: created.length,
    skippedCount: windows.length - created.length,
    sessions: created,
  };
}

const sessionDetailInclude = {
  venue: {
    select: { id: true, code: true, name: true, colorHex: true, address: true, city: true },
  },
  service: {
    select: {
      id: true,
      code: true,
      name: true,
      cancellationHours: true,
      durationMinutes: true,
      requiresMedicalInfo: true,
      requiresLegalGuardian: true,
    },
  },
  group: { select: { id: true, code: true, name: true, level: true } },
  instructor: {
    select: {
      id: true,
      jobTitle: true,
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  },
  bookings: {
    include: {
      client: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          clientType: true,
          phone: true,
          email: true,
          medicalInfoProtected: true,
          qrAccessToken: true,
          guardian: {
            select: { id: true, firstName: true, lastName: true, phone: true, email: true },
          },
        },
      },
      membership: {
        select: {
          id: true,
          status: true,
          remainingSessions: true,
          plan: { select: { id: true, name: true, type: true } },
        },
      },
    },
    orderBy: [{ waitlistPosition: 'asc' as const }, { createdAt: 'asc' as const }],
  },
};

export async function listSessions(filters: {
  from?: string;
  to?: string;
  venueId?: string;
  serviceId?: string;
  instructorId?: string;
  onlyAvailable?: boolean;
}) {
  const where: Prisma.ClassSessionWhereInput = {
    deletedAt: null,
    ...(filters.venueId ? { venueId: filters.venueId } : {}),
    ...(filters.serviceId ? { serviceId: filters.serviceId } : {}),
    ...(filters.instructorId ? { instructorId: filters.instructorId } : {}),
    ...(filters.from || filters.to
      ? {
          startsAt: {
            ...(filters.from ? { gte: new Date(filters.from) } : {}),
            ...(filters.to ? { lte: new Date(filters.to) } : {}),
          },
        }
      : {}),
  };

  const sessions = await prisma.classSession.findMany({
    where,
    include: sessionDetailInclude,
    orderBy: { startsAt: 'asc' },
  });

  const enriched = sessions.map(enrichSessionWithCounts);
  if (filters.onlyAvailable) {
    return enriched.filter((s) => !s.isCancelled && s.availableSpots > 0);
  }
  return enriched;
}

export async function getSessionById(id: string) {
  const session = await prisma.classSession.findFirst({
    where: { id, deletedAt: null },
    include: sessionDetailInclude,
  });

  if (!session) {
    throw new NotFoundError('Sesión no encontrada', 'SESSION_NOT_FOUND');
  }

  return enrichSessionWithCounts(session);
}

export async function createSession(
  input: CreateSessionInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  return prisma.$transaction(async (tx) => {
    const session = await tx.classSession.create({
      data: {
        venueId: input.venueId,
        serviceId: input.serviceId,
        groupId: input.groupId ?? null,
        instructorId: input.instructorId ?? null,
        title: input.title,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        capacity: input.capacity,
        notes: input.notes ?? null,
      },
      include: sessionDetailInclude,
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'CLASS_SESSION_CREATE',
        entityType: 'ClassSession',
        entityId: session.id,
        afterData: { title: session.title, startsAt: session.startsAt.toISOString() },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return enrichSessionWithCounts(session);
  });
}

export async function updateSession(
  id: string,
  input: UpdateSessionInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.classSession.findFirst({
    where: { id, deletedAt: null },
  });
  if (!existing) {
    throw new NotFoundError('Sesión no encontrada', 'SESSION_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.classSession.update({
      where: { id },
      data: {
        ...(input.instructorId !== undefined ? { instructorId: input.instructorId } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.startsAt !== undefined ? { startsAt: new Date(input.startsAt) } : {}),
        ...(input.endsAt !== undefined ? { endsAt: new Date(input.endsAt) } : {}),
        ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: sessionDetailInclude,
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'CLASS_SESSION_UPDATE',
        entityType: 'ClassSession',
        entityId: updated.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return enrichSessionWithCounts(updated);
  });
}

export async function cancelSession(
  id: string,
  input: CancelSessionInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.classSession.findFirst({
    where: { id, deletedAt: null },
  });
  if (!existing) {
    throw new NotFoundError('Sesión no encontrada', 'SESSION_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.classSession.update({
      where: { id },
      data: {
        isCancelled: true,
        cancellationReason: input.reason ?? 'Sesión cancelada por administración',
      },
      include: sessionDetailInclude,
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'CLASS_SESSION_CANCEL',
        entityType: 'ClassSession',
        entityId: updated.id,
        afterData: { cancellationReason: updated.cancellationReason },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return enrichSessionWithCounts(updated);
  });
}

export async function getMonitorTodaySessions(
  filters: { date?: string; venueId?: string; instructorId?: string },
  actor: { userId: string; role: Role },
) {
  const targetDate = filters.date ? new Date(`${filters.date}T00:00:00`) : new Date();
  const dayStart = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate(),
    0,
    0,
    0,
    0,
  );
  const dayEnd = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate(),
    23,
    59,
    59,
    999,
  );

  const workerEmployee =
    actor.role === 'TRABAJADOR'
      ? await prisma.employeeProfile.findFirst({
          where: { userId: actor.userId, deletedAt: null },
          select: { id: true },
        })
      : null;

  const sessions = await prisma.classSession.findMany({
    where: {
      deletedAt: null,
      startsAt: { gte: dayStart, lte: dayEnd },
      ...(filters.venueId ? { venueId: filters.venueId } : {}),
      ...(filters.instructorId ? { instructorId: filters.instructorId } : {}),
    },
    include: sessionDetailInclude,
    orderBy: { startsAt: 'asc' },
  });

  const enriched = sessions.map((s) => ({
    ...enrichSessionWithCounts(s),
    isAssignedToMe: workerEmployee ? s.instructorId === workerEmployee.id : false,
  }));

  if (workerEmployee && !filters.instructorId) {
    enriched.sort((a, b) => {
      if (a.isAssignedToMe !== b.isAssignedToMe) return a.isAssignedToMe ? -1 : 1;
      return a.startsAt.getTime() - b.startsAt.getTime();
    });
  }

  return enriched;
}

export async function listMyBookings(userId: string) {
  const client = await prisma.clientProfile.findFirst({
    where: { userId, deletedAt: null },
    include: { dependents: { where: { deletedAt: null }, select: { id: true } } },
  });

  if (!client) {
    return [];
  }

  const clientIds = [client.id, ...client.dependents.map((d) => d.id)];

  return prisma.booking.findMany({
    where: { clientId: { in: clientIds } },
    include: {
      client: { select: { id: true, firstName: true, lastName: true, clientType: true } },
      session: {
        include: {
          venue: { select: { id: true, code: true, name: true, colorHex: true } },
          service: {
            select: { id: true, code: true, name: true, cancellationHours: true },
          },
          instructor: {
            select: {
              id: true,
              user: { select: { firstName: true, lastName: true } },
            },
          },
        },
      },
      membership: {
        select: {
          id: true,
          remainingSessions: true,
          plan: { select: { id: true, name: true, type: true } },
        },
      },
    },
    orderBy: { session: { startsAt: 'asc' } },
  });
}

export async function createBooking(
  input: CreateBookingInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  let targetClientId = input.clientId;

  if (actor.role === 'CLIENTE') {
    const myProfile = await prisma.clientProfile.findFirst({
      where: { userId: actor.userId, deletedAt: null },
      include: { dependents: { where: { deletedAt: null }, select: { id: true } } },
    });
    if (!myProfile) {
      throw new NotFoundError('Perfil de cliente no encontrado', 'CLIENT_NOT_FOUND');
    }
    if (
      targetClientId &&
      targetClientId !== myProfile.id &&
      !myProfile.dependents.some((d) => d.id === targetClientId)
    ) {
      throw new ForbiddenError('No puedes reservar para otro titular');
    }
    targetClientId = targetClientId ?? myProfile.id;
  }

  if (!targetClientId) {
    throw new BadRequestError('Debe indicar el cliente para realizar la reserva');
  }

  const [session, client] = await Promise.all([
    prisma.classSession.findFirst({
      where: { id: input.sessionId, deletedAt: null },
      include: {
        venue: true,
        service: true,
        bookings: true,
      },
    }),
    prisma.clientProfile.findFirst({
      where: { id: targetClientId, deletedAt: null },
    }),
  ]);

  if (!session) {
    throw new NotFoundError('Sesión no encontrada', 'SESSION_NOT_FOUND');
  }
  if (session.isCancelled) {
    throw new BadRequestError('La sesión está cancelada y no admite reservas');
  }
  if (!client) {
    throw new NotFoundError('Cliente no encontrado', 'CLIENT_NOT_FOUND');
  }

  const existingBooking = session.bookings.find((b) => b.clientId === targetClientId);
  if (
    existingBooking &&
    (existingBooking.status === BookingStatus.RESERVADA ||
      existingBooking.status === BookingStatus.LISTA_ESPERA ||
      existingBooking.status === BookingStatus.ASISTIDA)
  ) {
    throw new ConflictError('El cliente ya tiene una reserva activa o en lista de espera para esta sesión');
  }

  const confirmedCount = session.bookings.filter((b) =>
    CONFIRMED_OCCUPANCY_STATUSES.has(b.status),
  ).length;
  const hasSpot = confirmedCount < session.capacity;

  const maxWaitlistPos = session.bookings
    .filter((b) => b.status === BookingStatus.LISTA_ESPERA)
    .reduce((max, b) => Math.max(max, b.waitlistPosition ?? 0), 0);

  const nextStatus = hasSpot ? BookingStatus.RESERVADA : BookingStatus.LISTA_ESPERA;
  const nextWaitlistPos = hasSpot ? null : maxWaitlistPos + 1;

  const result = await prisma.$transaction(async (tx) => {
    let membershipUsedId: string | null = input.membershipId ?? null;

    if (membershipUsedId && nextStatus === BookingStatus.RESERVADA) {
      const membership = await tx.clientMembership.findFirst({
        where: { id: membershipUsedId, clientId: targetClientId, deletedAt: null },
        include: { plan: true },
      });
      if (!membership || membership.status !== MembershipStatus.ACTIVA) {
        throw new BadRequestError('La membresía seleccionada no está activa');
      }
      if (membership.remainingSessions !== null) {
        if (membership.remainingSessions <= 0) {
          throw new BadRequestError('El bono seleccionado no tiene sesiones disponibles');
        }
        const remainingAfter = membership.remainingSessions - 1;
        await tx.clientMembership.update({
          where: { id: membership.id },
          data: {
            remainingSessions: remainingAfter,
            status: remainingAfter === 0 ? MembershipStatus.AGOTADA : MembershipStatus.ACTIVA,
          },
        });
      }
    }

    const bookingData = {
      membershipId: membershipUsedId,
      status: nextStatus,
      waitlistPosition: nextWaitlistPos,
      cancelledAt: null,
      checkedInAt: null,
    };

    const booking = existingBooking
      ? await tx.booking.update({
          where: { id: existingBooking.id },
          data: bookingData,
          include: {
            client: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } },
            session: {
              include: {
                venue: { select: { id: true, name: true, colorHex: true } },
                service: { select: { id: true, name: true, cancellationHours: true } },
              },
            },
          },
        })
      : await tx.booking.create({
          data: {
            sessionId: session.id,
            clientId: targetClientId,
            ...bookingData,
          },
          include: {
            client: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } },
            session: {
              include: {
                venue: { select: { id: true, name: true, colorHex: true } },
                service: { select: { id: true, name: true, cancellationHours: true } },
              },
            },
          },
        });

    const bodyText =
      nextStatus === BookingStatus.RESERVADA
        ? `Reserva confirmada para ${client.firstName} en ${session.title} (${session.venue.name}).`
        : `${client.firstName} añadido a lista de espera (#${nextWaitlistPos}) para ${session.title}.`;

    await tx.notificationLog.create({
      data: {
        serviceId: session.serviceId,
        recipientEmail: client.email,
        recipientPhone: client.phone,
        channel: NotificationChannel.EMAIL,
        trigger: NotificationTrigger.BOOKING_CONFIRMED,
        subject:
          nextStatus === BookingStatus.RESERVADA
            ? `Reserva confirmada: ${session.title}`
            : `Lista de espera #${nextWaitlistPos}: ${session.title}`,
        bodyRendered: bodyText,
        status: 'SENT_SIMULATED',
        sentAt: new Date(),
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'BOOKING_CREATE',
        entityType: 'Booking',
        entityId: booking.id,
        afterData: {
          sessionId: session.id,
          clientId: targetClientId,
          status: booking.status,
          waitlistPosition: booking.waitlistPosition,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return booking;
  });

  return result;
}

export async function cancelBooking(
  bookingId: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      client: {
        include: {
          guardian: { select: { id: true, userId: true, phone: true, email: true } },
        },
      },
      membership: { include: { plan: true } },
      session: {
        include: {
          venue: true,
          service: true,
          bookings: {
            include: {
              client: {
                include: {
                  guardian: { select: { phone: true, email: true } },
                },
              },
            },
            orderBy: [{ waitlistPosition: 'asc' }, { createdAt: 'asc' }],
          },
        },
      },
    },
  });

  if (!booking) {
    throw new NotFoundError('Reserva no encontrada', 'BOOKING_NOT_FOUND');
  }

  if (actor.role === 'CLIENTE') {
    const isOwner =
      booking.client.userId === actor.userId || booking.client.guardian?.userId === actor.userId;
    if (!isOwner) {
      throw new ForbiddenError('No puedes cancelar la reserva de otro titular');
    }
  }

  if (
    booking.status === BookingStatus.CANCELADA_A_TIEMPO ||
    booking.status === BookingStatus.CANCELADA_TARDIA ||
    booking.status === BookingStatus.ASISTIDA
  ) {
    throw new BadRequestError(`La reserva ya está en estado ${booking.status}`);
  }

  const now = new Date();
  const wasConfirmed = booking.status === BookingStatus.RESERVADA;
  const outcome =
    booking.status === BookingStatus.LISTA_ESPERA
      ? BookingStatus.CANCELADA_A_TIEMPO
      : evaluateCancellationPolicy(
          booking.session.startsAt,
          now,
          booking.session.service.cancellationHours,
        );

  const result = await prisma.$transaction(async (tx) => {
    const cancelledBooking = await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: outcome,
        cancelledAt: now,
        waitlistPosition: null,
      },
      include: {
        client: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } },
      },
    });

    // Reembolso de sesión de bono si se cancela a tiempo
    if (
      wasConfirmed &&
      outcome === BookingStatus.CANCELADA_A_TIEMPO &&
      booking.membership &&
      booking.membership.remainingSessions !== null
    ) {
      await tx.clientMembership.update({
        where: { id: booking.membership.id },
        data: {
          remainingSessions: booking.membership.remainingSessions + 1,
          status: MembershipStatus.ACTIVA,
        },
      });
    }

    const otherBookings = booking.session.bookings.filter((b) => b.id !== booking.id);
    const promotionPlan = computeWaitlistPromotion(otherBookings);

    let promotedBooking = null;
    let whatsappUrl: string | null = null;

    if (wasConfirmed && promotionPlan.promotedId) {
      promotedBooking = await tx.booking.update({
        where: { id: promotionPlan.promotedId },
        data: {
          status: BookingStatus.RESERVADA,
          waitlistPosition: null,
        },
        include: {
          client: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              phone: true,
              email: true,
              guardian: { select: { phone: true, email: true } },
            },
          },
        },
      });

      await Promise.all(
        promotionPlan.reindexed.map((item) =>
          tx.booking.update({
            where: { id: item.id },
            data: { waitlistPosition: item.waitlistPosition },
          }),
        ),
      );

      const promoPhone =
        promotedBooking.client.guardian?.phone ?? promotedBooking.client.phone ?? null;
      const promoEmail =
        promotedBooking.client.guardian?.email ?? promotedBooking.client.email ?? null;
      const dateStr = booking.session.startsAt.toLocaleString('es-ES', {
        dateStyle: 'short',
        timeStyle: 'short',
      });
      const promoText = `¡Hola ${promotedBooking.client.firstName}! Se ha liberado una plaza en ${booking.session.title} (${booking.session.venue.name}, ${dateStr}) y has pasado de lista de espera a plaza CONFIRMADA.`;

      whatsappUrl = buildWhatsAppUrl(promoPhone, promoText);

      await tx.notificationLog.create({
        data: {
          serviceId: booking.session.serviceId,
          recipientEmail: promoEmail,
          recipientPhone: promoPhone,
          channel: NotificationChannel.WHATSAPP,
          trigger: NotificationTrigger.WAITLIST_PROMOTED,
          subject: `Plaza confirmada desde lista de espera: ${booking.session.title}`,
          bodyRendered: promoText,
          status: 'READY_WHATSAPP',
          sentAt: now,
        },
      });
    } else if (booking.status === BookingStatus.LISTA_ESPERA) {
      const remainingWaitlist = otherBookings
        .filter((b) => b.status === BookingStatus.LISTA_ESPERA)
        .sort(
          (a, b) =>
            (a.waitlistPosition ?? Number.MAX_SAFE_INTEGER) -
            (b.waitlistPosition ?? Number.MAX_SAFE_INTEGER),
        );
      await Promise.all(
        remainingWaitlist.map((item, idx) =>
          tx.booking.update({
            where: { id: item.id },
            data: { waitlistPosition: idx + 1 },
          }),
        ),
      );
    }

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'BOOKING_CANCEL',
        entityType: 'Booking',
        entityId: booking.id,
        beforeData: { status: booking.status },
        afterData: {
          status: outcome,
          promotedBookingId: promotedBooking?.id ?? null,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return { booking: cancelledBooking, outcome, promotedBooking, whatsappUrl };
  });

  return result;
}

export async function updateBookingAttendance(
  bookingId: string,
  input: UpdateAttendanceInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.booking.findUnique({
    where: { id: bookingId },
  });

  if (!existing) {
    throw new NotFoundError('Reserva no encontrada', 'BOOKING_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: input.status,
        checkedInAt: input.status === BookingStatus.ASISTIDA ? new Date() : null,
        ...(input.progressNote !== undefined ? { progressNote: input.progressNote } : {}),
        ...(input.incidentNote !== undefined ? { incidentNote: input.incidentNote } : {}),
      },
      include: {
        client: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            clientType: true,
            medicalInfoProtected: true,
          },
        },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'BOOKING_ATTENDANCE_UPDATE',
        entityType: 'Booking',
        entityId: updated.id,
        beforeData: { status: existing.status },
        afterData: {
          status: updated.status,
          progressNote: updated.progressNote,
          incidentNote: updated.incidentNote,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}
