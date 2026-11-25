import { type Role } from '@prisma/client';
import { recordAuditLog } from '../../shared/audit';
import { NotFoundError } from '../../shared/errors';
import { prisma } from '../../shared/prisma';
import { type CreateServiceInput, type UpdateServiceInput } from './services.schema';

function serializeService<
  T extends {
    basePrice: { toString(): string } | number;
    taxRate: { toString(): string } | number;
  },
>(service: T) {
  return {
    ...service,
    basePrice: Number(service.basePrice),
    taxRate: Number(service.taxRate),
  };
}

export async function listServices(filters: {
  venueId?: string;
  search?: string;
  includeInactive?: boolean;
}) {
  const services = await prisma.service.findMany({
    where: {
      deletedAt: null,
      ...(filters.includeInactive ? {} : { isActive: true }),
      ...(filters.venueId ? { venueId: filters.venueId } : {}),
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: 'insensitive' } },
              { description: { contains: filters.search, mode: 'insensitive' } },
              { targetAudience: { contains: filters.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: {
      venue: {
        select: {
          id: true,
          code: true,
          name: true,
          slug: true,
          type: true,
          colorHex: true,
        },
      },
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });

  return services.map(serializeService);
}

export async function getServiceById(id: string) {
  const service = await prisma.service.findFirst({
    where: { id, deletedAt: null },
    include: {
      venue: {
        select: {
          id: true,
          code: true,
          name: true,
          slug: true,
          type: true,
          colorHex: true,
          address: true,
          city: true,
        },
      },
    },
  });

  if (!service) {
    throw new NotFoundError('Servicio no encontrado', 'SERVICE_NOT_FOUND');
  }

  return serializeService(service);
}

export async function getPublicServiceBySlug(slug: string) {
  const service = await prisma.service.findFirst({
    where: {
      deletedAt: null,
      isActive: true,
      OR: [{ slug }, { publicFormSlug: slug }],
      venue: {
        deletedAt: null,
        isActive: true,
      },
    },
    include: {
      venue: {
        select: {
          id: true,
          code: true,
          name: true,
          slug: true,
          type: true,
          colorHex: true,
          address: true,
          city: true,
        },
      },
      formTemplates: {
        where: { isActive: true },
        orderBy: { version: 'desc' },
        take: 1,
      },
    },
  });

  if (!service) {
    throw new NotFoundError('Servicio público no encontrado', 'PUBLIC_SERVICE_NOT_FOUND');
  }

  return serializeService(service);
}

export async function createService(
  input: CreateServiceInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const venue = await prisma.venue.findFirst({
    where: { id: input.venueId, deletedAt: null },
  });

  if (!venue) {
    throw new NotFoundError('La sede asociada no existe', 'VENUE_NOT_FOUND');
  }

  const created = await prisma.$transaction(async (tx) => {
    const service = await tx.service.create({
      data: {
        venueId: input.venueId,
        code: input.code,
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
        targetAudience: input.targetAudience ?? null,
        defaultCapacity: input.defaultCapacity,
        durationMinutes: input.durationMinutes,
        basePrice: input.basePrice,
        taxRate: input.taxRate,
        cancellationHours: input.cancellationHours,
        requiresMedicalInfo: input.requiresMedicalInfo,
        requiresLegalGuardian: input.requiresLegalGuardian,
        publicFormSlug: input.publicFormSlug,
        qrCodeUrl: input.qrCodeUrl ?? null,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
      include: {
        venue: {
          select: {
            id: true,
            code: true,
            name: true,
            slug: true,
            type: true,
            colorHex: true,
          },
        },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'SERVICE_CREATE',
        entityType: 'Service',
        entityId: service.id,
        afterData: { code: service.code, name: service.name, venueId: service.venueId },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return service;
  });

  return serializeService(created);
}

export async function updateService(
  id: string,
  input: UpdateServiceInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.service.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new NotFoundError('Servicio no encontrado', 'SERVICE_NOT_FOUND');
  }

  if (input.venueId !== undefined && input.venueId !== existing.venueId) {
    const venue = await prisma.venue.findFirst({
      where: { id: input.venueId, deletedAt: null },
    });
    if (!venue) {
      throw new NotFoundError('La nueva sede asociada no existe', 'VENUE_NOT_FOUND');
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const service = await tx.service.update({
      where: { id },
      data: {
        ...(input.venueId !== undefined ? { venueId: input.venueId } : {}),
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.targetAudience !== undefined ? { targetAudience: input.targetAudience } : {}),
        ...(input.defaultCapacity !== undefined ? { defaultCapacity: input.defaultCapacity } : {}),
        ...(input.durationMinutes !== undefined ? { durationMinutes: input.durationMinutes } : {}),
        ...(input.basePrice !== undefined ? { basePrice: input.basePrice } : {}),
        ...(input.taxRate !== undefined ? { taxRate: input.taxRate } : {}),
        ...(input.cancellationHours !== undefined
          ? { cancellationHours: input.cancellationHours }
          : {}),
        ...(input.requiresMedicalInfo !== undefined
          ? { requiresMedicalInfo: input.requiresMedicalInfo }
          : {}),
        ...(input.requiresLegalGuardian !== undefined
          ? { requiresLegalGuardian: input.requiresLegalGuardian }
          : {}),
        ...(input.publicFormSlug !== undefined ? { publicFormSlug: input.publicFormSlug } : {}),
        ...(input.qrCodeUrl !== undefined ? { qrCodeUrl: input.qrCodeUrl } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
      include: {
        venue: {
          select: {
            id: true,
            code: true,
            name: true,
            slug: true,
            type: true,
            colorHex: true,
          },
        },
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'SERVICE_UPDATE',
        entityType: 'Service',
        entityId: service.id,
        beforeData: { name: existing.name, isActive: existing.isActive },
        afterData: { name: service.name, isActive: service.isActive },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return service;
  });

  return serializeService(updated);
}

export async function softDeleteService(
  id: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.service.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new NotFoundError('Servicio no encontrado', 'SERVICE_NOT_FOUND');
  }

  const deleted = await prisma.$transaction(async (tx) => {
    const service = await tx.service.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isActive: false,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'SERVICE_SOFT_DELETE',
        entityType: 'Service',
        entityId: service.id,
        beforeData: { code: existing.code, name: existing.name, isActive: existing.isActive },
        afterData: { deletedAt: service.deletedAt?.toISOString() ?? null, isActive: false },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return service;
  });

  return serializeService(deleted);
}
