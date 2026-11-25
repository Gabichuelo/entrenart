import crypto from 'node:crypto';
import {
  ClientType,
  DocumentStatus,
  MembershipStatus,
  NotificationTrigger,
  type Prisma,
  type Role,
} from '@prisma/client';
import { recordAuditLog } from '../../shared/audit';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../shared/errors';
import { prisma } from '../../shared/prisma';
import { dispatchEventNotification } from '../notifications/automations.service';
import { buildClientProfilePdfBuffer } from './clients.pdf';
import {
  type AssignMembershipInput,
  type CheckInInput,
  type CreateClientDocumentInput,
  type CreateClientInput,
  type CreateMembershipPlanInput,
  type UpdateClientDocumentInput,
  type UpdateClientInput,
  type UpdateMembershipInput,
} from './clients.schema';

function generateQrToken(): string {
  return `ENT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

export async function listClients(filters: {
  search?: string;
  clientType?: ClientType;
  isActive?: boolean;
  serviceId?: string;
}) {
  const where: Prisma.ClientProfileWhereInput = {
    deletedAt: null,
    ...(filters.clientType ? { clientType: filters.clientType } : {}),
    ...(filters.isActive !== undefined ? { isActive: filters.isActive } : {}),
    ...(filters.serviceId
      ? {
          OR: [
            {
              memberships: {
                some: {
                  deletedAt: null,
                  plan: { serviceId: filters.serviceId },
                },
              },
            },
            {
              demandSubmissions: {
                some: {
                  deletedAt: null,
                  serviceId: filters.serviceId,
                },
              },
            },
          ],
        }
      : {}),
    ...(filters.search
      ? {
          OR: [
            { firstName: { contains: filters.search, mode: 'insensitive' } },
            { lastName: { contains: filters.search, mode: 'insensitive' } },
            { dniNie: { contains: filters.search, mode: 'insensitive' } },
            { email: { contains: filters.search, mode: 'insensitive' } },
            { phone: { contains: filters.search, mode: 'insensitive' } },
            { institutionName: { contains: filters.search, mode: 'insensitive' } },
            { qrAccessToken: { contains: filters.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const clients = await prisma.clientProfile.findMany({
    where,
    include: {
      guardian: {
        select: { id: true, firstName: true, lastName: true, phone: true, email: true },
      },
      dependents: {
        where: { deletedAt: null },
        select: { id: true, firstName: true, lastName: true, clientType: true },
      },
      memberships: {
        where: { deletedAt: null },
        include: {
          plan: { select: { id: true, code: true, name: true, type: true, serviceId: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      _count: {
        select: {
          documents: { where: { deletedAt: null } },
          accessCheckIns: true,
        },
      },
    },
    orderBy: [{ createdAt: 'desc' }],
  });

  return clients;
}

const fullClientInclude = {
  guardian: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      dniNie: true,
      phone: true,
      email: true,
    },
  },
  dependents: {
    where: { deletedAt: null },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      clientType: true,
      birthDate: true,
      qrAccessToken: true,
    },
  },
  documents: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' as const },
  },
  memberships: {
    where: { deletedAt: null },
    include: {
      plan: {
        include: {
          service: { select: { id: true, name: true, code: true } },
        },
      },
      venue: { select: { id: true, name: true, colorHex: true } },
    },
    orderBy: { createdAt: 'desc' as const },
  },
  accessCheckIns: {
    include: {
      venue: { select: { id: true, name: true, colorHex: true } },
    },
    orderBy: { checkedInAt: 'desc' as const },
    take: 25,
  },
  demandSubmissions: {
    where: { deletedAt: null },
    include: {
      service: { select: { id: true, name: true } },
      venue: { select: { id: true, name: true, colorHex: true } },
    },
    orderBy: { submittedAt: 'desc' as const },
  },
};

export async function getMyClientProfile(userId: string) {
  const client = await prisma.clientProfile.findFirst({
    where: { userId, deletedAt: null },
    include: fullClientInclude,
  });

  if (!client) {
    throw new NotFoundError('No existe perfil de cliente vinculado a tu usuario', 'CLIENT_NOT_FOUND');
  }

  return client;
}

export async function getClientById(
  id: string,
  actor: { userId: string; role: Role },
) {
  const client = await prisma.clientProfile.findFirst({
    where: { id, deletedAt: null },
    include: fullClientInclude,
  });

  if (!client) {
    throw new NotFoundError('Cliente no encontrado', 'CLIENT_NOT_FOUND');
  }

  if (actor.role === 'CLIENTE' && client.userId !== actor.userId) {
    throw new ForbiddenError('Solo puedes consultar tu propia ficha de cliente');
  }

  return client;
}

export async function createClient(
  input: CreateClientInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  if (input.guardianId) {
    const guardian = await prisma.clientProfile.findFirst({
      where: { id: input.guardianId, deletedAt: null },
    });
    if (!guardian) {
      throw new NotFoundError('Tutor legal no encontrado', 'GUARDIAN_NOT_FOUND');
    }
  }

  const client = await prisma.$transaction(async (tx) => {
    const created = await tx.clientProfile.create({
      data: {
        userId: input.userId ?? null,
        clientType: input.clientType,
        firstName: input.firstName,
        lastName: input.lastName,
        dniNie: input.dniNie ?? null,
        birthDate: input.birthDate ? new Date(input.birthDate) : null,
        email: input.email || null,
        phone: input.phone ?? null,
        address: input.address ?? null,
        city: input.city ?? null,
        postalCode: input.postalCode ?? null,
        guardianId: input.guardianId ?? null,
        guardianRelationship: input.guardianRelationship ?? null,
        institutionName: input.institutionName ?? null,
        institutionCif: input.institutionCif ?? null,
        contactPersonName: input.contactPersonName ?? null,
        medicalInfoProtected: input.medicalInfoProtected ?? null,
        medicalConsentSignedAt:
          input.medicalInfoProtected || input.medicalConsentAccepted ? new Date() : null,
        emergencyContactName: input.emergencyContactName ?? null,
        emergencyContactPhone: input.emergencyContactPhone ?? null,
        qrAccessToken: generateQrToken(),
        iban: input.iban ?? null,
        sepaMandateRef: input.sepaMandateRef ?? null,
        sepaMandateSignedAt: input.sepaMandateRef ? new Date() : null,
        notes: input.notes ?? null,
        isActive: input.isActive,
      },
      include: fullClientInclude,
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'CLIENT_CREATE',
        entityType: 'ClientProfile',
        entityId: created.id,
        afterData: {
          clientType: created.clientType,
          firstName: created.firstName,
          lastName: created.lastName,
          qrAccessToken: created.qrAccessToken,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return created;
  });

  await dispatchEventNotification({
    clientId: client.id,
    trigger: NotificationTrigger.CLIENT_WELCOME,
    recipientName: `${client.firstName} ${client.lastName}`,
    recipientEmail: client.guardian?.email ?? client.email,
    recipientPhone: client.guardian?.phone ?? client.phone,
    subject: '¡Bienvenido/a a ENTRENAR-T! Tu acceso QR ya está activo',
    bodyTemplate:
      'Hola {{firstName}}, bienvenido/a a ENTRENAR-T. Tu código QR personal de acceso es {{qrToken}}. ¡Nos vemos entrenando!',
    vars: {
      firstName: client.firstName,
      qrToken: client.qrAccessToken,
    },
    metadata: { clientType: client.clientType },
  });

  return client;
}

export async function updateClient(
  id: string,
  input: UpdateClientInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.clientProfile.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new NotFoundError('Cliente no encontrado', 'CLIENT_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.clientProfile.update({
      where: { id },
      data: {
        ...(input.clientType !== undefined ? { clientType: input.clientType } : {}),
        ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
        ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
        ...(input.dniNie !== undefined ? { dniNie: input.dniNie } : {}),
        ...(input.birthDate !== undefined
          ? { birthDate: input.birthDate ? new Date(input.birthDate) : null }
          : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.postalCode !== undefined ? { postalCode: input.postalCode } : {}),
        ...(input.guardianId !== undefined ? { guardianId: input.guardianId } : {}),
        ...(input.guardianRelationship !== undefined
          ? { guardianRelationship: input.guardianRelationship }
          : {}),
        ...(input.institutionName !== undefined ? { institutionName: input.institutionName } : {}),
        ...(input.institutionCif !== undefined ? { institutionCif: input.institutionCif } : {}),
        ...(input.contactPersonName !== undefined
          ? { contactPersonName: input.contactPersonName }
          : {}),
        ...(input.medicalInfoProtected !== undefined
          ? {
              medicalInfoProtected: input.medicalInfoProtected,
              medicalConsentSignedAt: input.medicalInfoProtected
                ? existing.medicalConsentSignedAt ?? new Date()
                : null,
            }
          : {}),
        ...(input.emergencyContactName !== undefined
          ? { emergencyContactName: input.emergencyContactName }
          : {}),
        ...(input.emergencyContactPhone !== undefined
          ? { emergencyContactPhone: input.emergencyContactPhone }
          : {}),
        ...(input.iban !== undefined ? { iban: input.iban } : {}),
        ...(input.sepaMandateRef !== undefined
          ? {
              sepaMandateRef: input.sepaMandateRef,
              sepaMandateSignedAt: input.sepaMandateRef
                ? existing.sepaMandateSignedAt ?? new Date()
                : null,
            }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: fullClientInclude,
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'CLIENT_UPDATE',
        entityType: 'ClientProfile',
        entityId: updated.id,
        beforeData: { clientType: existing.clientType, isActive: existing.isActive },
        afterData: { clientType: updated.clientType, isActive: updated.isActive },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}

export async function softDeleteClient(
  id: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.clientProfile.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new NotFoundError('Cliente no encontrado', 'CLIENT_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.clientProfile.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'CLIENT_SOFT_DELETE',
        entityType: 'ClientProfile',
        entityId: deleted.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return deleted;
  });
}

export async function generateClientPdf(
  id: string,
  actor: { userId: string; role: Role },
): Promise<{ buffer: Buffer; filename: string }> {
  const client = await getClientById(id, actor);
  const latestSignature = client.documents.find((d) => Boolean(d.signatureDataUrl)) ?? null;

  const buffer = await buildClientProfilePdfBuffer({
    ...client,
    latestSignature: latestSignature
      ? {
          signatureDataUrl: latestSignature.signatureDataUrl,
          signedByName: latestSignature.signedByName,
          signedAt: latestSignature.signedAt,
        }
      : null,
  });

  return {
    buffer,
    filename: `ficha-${client.firstName.toLowerCase()}-${client.lastName.toLowerCase()}.pdf`.replace(
      /\s+/g,
      '-',
    ),
  };
}

export async function listMembershipPlans() {
  const plans = await prisma.membershipPlan.findMany({
    where: { deletedAt: null, isActive: true },
    include: {
      service: {
        select: {
          id: true,
          code: true,
          name: true,
          venueId: true,
          venue: { select: { id: true, name: true, colorHex: true } },
        },
      },
    },
    orderBy: [{ name: 'asc' }],
  });

  return plans.map((p) => ({
    ...p,
    price: Number(p.price),
    taxRate: Number(p.taxRate),
  }));
}

export async function createMembershipPlan(
  input: CreateMembershipPlanInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  return prisma.$transaction(async (tx) => {
    const plan = await tx.membershipPlan.create({
      data: {
        venueId: input.venueId ?? null,
        serviceId: input.serviceId ?? null,
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        type: input.type,
        price: input.price,
        taxRate: input.taxRate,
        durationDays: input.durationDays ?? null,
        sessionCredits: input.sessionCredits ?? null,
        allowsFreeze: input.allowsFreeze,
        isActive: input.isActive,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'MEMBERSHIP_PLAN_CREATE',
        entityType: 'MembershipPlan',
        entityId: plan.id,
        afterData: { code: plan.code, name: plan.name, type: plan.type },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return {
      ...plan,
      price: Number(plan.price),
      taxRate: Number(plan.taxRate),
    };
  });
}

export async function createClientDocument(
  clientId: string,
  input: CreateClientDocumentInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const client = await prisma.clientProfile.findFirst({
    where: { id: clientId, deletedAt: null },
  });
  if (!client) {
    throw new NotFoundError('Cliente no encontrado', 'CLIENT_NOT_FOUND');
  }
  if (actor.role === 'CLIENTE' && client.userId !== actor.userId) {
    throw new ForbiddenError('Solo puedes adjuntar documentos a tu propia ficha');
  }

  const hasSignature = Boolean(input.signatureDataUrl);
  const initialStatus =
    input.status ?? (hasSignature ? DocumentStatus.FIRMADO : DocumentStatus.PENDIENTE);

  return prisma.$transaction(async (tx) => {
    const doc = await tx.clientDocument.create({
      data: {
        clientId,
        demandId: input.demandId ?? null,
        title: input.title,
        category: input.category,
        source: input.source,
        status: initialStatus,
        fileUrl: input.fileUrl ?? null,
        signatureDataUrl: input.signatureDataUrl ?? null,
        signedByName:
          input.signedByName ??
          (hasSignature ? `${client.firstName} ${client.lastName}` : null),
        signedAt: hasSignature ? new Date() : null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        notes: input.notes ?? null,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'CLIENT_DOCUMENT_CREATE',
        entityType: 'ClientDocument',
        entityId: doc.id,
        afterData: { clientId, category: doc.category, source: doc.source, status: doc.status },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return doc;
  });
}

export async function updateClientDocument(
  clientId: string,
  docId: string,
  input: UpdateClientDocumentInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.clientDocument.findFirst({
    where: { id: docId, clientId, deletedAt: null },
  });
  if (!existing) {
    throw new NotFoundError('Documento no encontrado', 'DOCUMENT_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.clientDocument.update({
      where: { id: docId },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.status === DocumentStatus.VERIFICADO
          ? { verifiedByUserId: actor.userId, verifiedAt: new Date() }
          : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'CLIENT_DOCUMENT_UPDATE',
        entityType: 'ClientDocument',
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

export async function assignClientMembership(
  clientId: string,
  input: AssignMembershipInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const [client, plan] = await Promise.all([
    prisma.clientProfile.findFirst({ where: { id: clientId, deletedAt: null } }),
    prisma.membershipPlan.findFirst({ where: { id: input.planId, deletedAt: null } }),
  ]);

  if (!client) {
    throw new NotFoundError('Cliente no encontrado', 'CLIENT_NOT_FOUND');
  }
  if (!plan) {
    throw new NotFoundError('Plan de membresía no encontrado', 'PLAN_NOT_FOUND');
  }

  const startDate = input.startDate ? new Date(input.startDate) : new Date();
  let endDate: Date | null = input.endDate ? new Date(input.endDate) : null;
  if (!endDate && plan.durationDays) {
    endDate = new Date(startDate.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
  }

  return prisma.$transaction(async (tx) => {
    const membership = await tx.clientMembership.create({
      data: {
        clientId,
        planId: plan.id,
        venueId: input.venueId ?? plan.venueId ?? null,
        status: MembershipStatus.ACTIVA,
        startDate,
        endDate,
        totalSessions: plan.sessionCredits ?? null,
        remainingSessions: plan.sessionCredits ?? null,
        autoRenew: input.autoRenew,
        notes: input.notes ?? null,
      },
      include: {
        plan: true,
        venue: { select: { id: true, name: true, colorHex: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'CLIENT_MEMBERSHIP_ASSIGN',
        entityType: 'ClientMembership',
        entityId: membership.id,
        afterData: {
          clientId,
          planId: plan.id,
          totalSessions: membership.totalSessions,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return membership;
  });
}

export async function updateClientMembership(
  clientId: string,
  membershipId: string,
  input: UpdateMembershipInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.clientMembership.findFirst({
    where: { id: membershipId, clientId, deletedAt: null },
    include: { plan: true },
  });

  if (!existing) {
    throw new NotFoundError('Membresía no encontrada', 'MEMBERSHIP_NOT_FOUND');
  }

  let nextStatus = input.status ?? existing.status;
  let nextRemaining =
    input.remainingSessions !== undefined ? input.remainingSessions : existing.remainingSessions;
  let frozenFrom =
    input.frozenFrom !== undefined
      ? input.frozenFrom
        ? new Date(input.frozenFrom)
        : null
      : existing.frozenFrom;
  let frozenUntil =
    input.frozenUntil !== undefined
      ? input.frozenUntil
        ? new Date(input.frozenUntil)
        : null
      : existing.frozenUntil;
  let freezeReason =
    input.freezeReason !== undefined ? input.freezeReason : existing.freezeReason;

  if (input.action === 'FREEZE') {
    if (!existing.plan.allowsFreeze) {
      throw new BadRequestError('Este plan no permite congelación temporal');
    }
    nextStatus = MembershipStatus.CONGELADA;
    frozenFrom = frozenFrom ?? new Date();
  } else if (input.action === 'UNFREEZE' || input.action === 'ACTIVATE') {
    nextStatus = MembershipStatus.ACTIVA;
    frozenFrom = null;
    frozenUntil = null;
    freezeReason = null;
  } else if (input.action === 'CANCEL') {
    nextStatus = MembershipStatus.BAJA;
  } else if (input.action === 'CONSUME_SESSION') {
    if (existing.status !== MembershipStatus.ACTIVA) {
      throw new BadRequestError(`No se pueden consumir sesiones en estado ${existing.status}`);
    }
    if (nextRemaining === null || nextRemaining <= 0) {
      throw new BadRequestError('No quedan sesiones disponibles en este bono');
    }
    nextRemaining -= 1;
    if (nextRemaining === 0) {
      nextStatus = MembershipStatus.AGOTADA;
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.clientMembership.update({
      where: { id: membershipId },
      data: {
        status: nextStatus,
        remainingSessions: nextRemaining,
        frozenFrom,
        frozenUntil,
        freezeReason,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: {
        plan: true,
        venue: { select: { id: true, name: true, colorHex: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: `CLIENT_MEMBERSHIP_${input.action ?? 'UPDATE'}`,
        entityType: 'ClientMembership',
        entityId: updated.id,
        beforeData: {
          status: existing.status,
          remainingSessions: existing.remainingSessions,
        },
        afterData: {
          status: updated.status,
          remainingSessions: updated.remainingSessions,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}

export async function performAccessCheckIn(
  input: CheckInInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const venue = await prisma.venue.findFirst({
    where: { id: input.venueId, deletedAt: null },
  });
  if (!venue) {
    throw new NotFoundError('Sede no encontrada', 'VENUE_NOT_FOUND');
  }

  const client = await prisma.clientProfile.findFirst({
    where: {
      deletedAt: null,
      ...(input.qrAccessToken
        ? { qrAccessToken: input.qrAccessToken }
        : { id: input.clientId }),
    },
    include: {
      memberships: {
        where: { deletedAt: null },
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!client) {
    throw new NotFoundError('Cliente o token QR no encontrado', 'CLIENT_QR_NOT_FOUND');
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const eligibleMembership = client.memberships.find((m) => {
    if (m.status !== MembershipStatus.ACTIVA) return false;
    if (m.venueId && m.venueId !== input.venueId) return false;
    if (m.endDate && new Date(m.endDate) < today) return false;
    if (m.remainingSessions !== null && m.remainingSessions <= 0) return false;
    return true;
  });

  if (!client.isActive || !eligibleMembership) {
    const denialReason = !client.isActive
      ? 'Ficha de cliente inactiva'
      : client.memberships.some((m) => m.status === MembershipStatus.CONGELADA)
        ? 'Membresía actualmente congelada'
        : 'Sin cuota activa ni sesiones de bono disponibles para esta sede';

    const deniedCheckIn = await prisma.accessCheckIn.create({
      data: {
        clientId: client.id,
        venueId: input.venueId,
        qrTokenUsed: input.qrAccessToken ?? client.qrAccessToken,
        method: input.method,
        granted: false,
        denialReason,
        recordedByUserId: actor.userId,
      },
      include: {
        venue: { select: { id: true, name: true, colorHex: true } },
      },
    });

    return {
      granted: false,
      reason: denialReason,
      checkIn: deniedCheckIn,
      membership: null,
      client: {
        id: client.id,
        firstName: client.firstName,
        lastName: client.lastName,
        clientType: client.clientType,
        qrAccessToken: client.qrAccessToken,
      },
    };
  }

  const result = await prisma.$transaction(async (tx) => {
    let updatedMembership = eligibleMembership;
    if (eligibleMembership.remainingSessions !== null) {
      const nextSessions = Math.max(0, eligibleMembership.remainingSessions - 1);
      updatedMembership = await tx.clientMembership.update({
        where: { id: eligibleMembership.id },
        data: {
          remainingSessions: nextSessions,
          status: nextSessions === 0 ? MembershipStatus.AGOTADA : MembershipStatus.ACTIVA,
        },
        include: { plan: true },
      });
    }

    const checkIn = await tx.accessCheckIn.create({
      data: {
        clientId: client.id,
        venueId: input.venueId,
        membershipId: eligibleMembership.id,
        qrTokenUsed: input.qrAccessToken ?? client.qrAccessToken,
        method: input.method,
        granted: true,
        recordedByUserId: actor.userId,
      },
      include: {
        venue: { select: { id: true, name: true, colorHex: true } },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'ACCESS_CHECKIN_GRANTED',
        entityType: 'AccessCheckIn',
        entityId: checkIn.id,
        afterData: {
          clientId: client.id,
          venueId: input.venueId,
          membershipId: eligibleMembership.id,
          remainingSessions: updatedMembership.remainingSessions,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return { checkIn, updatedMembership };
  });

  return {
    granted: true,
    reason: null,
    checkIn: result.checkIn,
    membership: result.updatedMembership,
    client: {
      id: client.id,
      firstName: client.firstName,
      lastName: client.lastName,
      clientType: client.clientType,
      qrAccessToken: client.qrAccessToken,
    },
  };
}
