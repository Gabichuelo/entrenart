import { type Prisma, type Role } from '@prisma/client';
import { recordAuditLog } from '../../shared/audit';
import { NotFoundError } from '../../shared/errors';
import { prisma } from '../../shared/prisma';
import { type CreateVenueInput, type UpdateVenueInput } from './venues.schema';

export async function listVenues(options: { includeInactive?: boolean }) {
  const venues = await prisma.venue.findMany({
    where: {
      deletedAt: null,
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      _count: {
        select: {
          services: {
            where: { deletedAt: null },
          },
        },
      },
    },
  });

  return venues.map((venue) => ({
    ...venue,
    servicesCount: venue._count.services,
  }));
}

export async function getVenueById(id: string) {
  const venue = await prisma.venue.findFirst({
    where: { id, deletedAt: null },
    include: {
      services: {
        where: { deletedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      },
    },
  });

  if (!venue) {
    throw new NotFoundError('Sede no encontrada', 'VENUE_NOT_FOUND');
  }

  return {
    ...venue,
    services: venue.services.map((service) => ({
      ...service,
      basePrice: Number(service.basePrice),
      taxRate: Number(service.taxRate),
    })),
  };
}

export async function createVenue(
  input: CreateVenueInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  return prisma.$transaction(async (tx) => {
    const venue = await tx.venue.create({
      data: {
        code: input.code,
        name: input.name,
        slug: input.slug,
        type: input.type,
        colorHex: input.colorHex,
        address: input.address ?? null,
        city: input.city ?? null,
        description: input.description ?? null,
        businessRules: input.businessRules as Prisma.InputJsonValue,
        publicFormSlug: input.publicFormSlug,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'VENUE_CREATE',
        entityType: 'Venue',
        entityId: venue.id,
        afterData: { code: venue.code, name: venue.name, type: venue.type },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return venue;
  });
}

export async function updateVenue(
  id: string,
  input: UpdateVenueInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.venue.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new NotFoundError('Sede no encontrada', 'VENUE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.venue.update({
      where: { id },
      data: {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.colorHex !== undefined ? { colorHex: input.colorHex } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.businessRules !== undefined
          ? { businessRules: input.businessRules as Prisma.InputJsonValue }
          : {}),
        ...(input.publicFormSlug !== undefined ? { publicFormSlug: input.publicFormSlug } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'VENUE_UPDATE',
        entityType: 'Venue',
        entityId: updated.id,
        beforeData: { name: existing.name, isActive: existing.isActive },
        afterData: { name: updated.name, isActive: updated.isActive },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}

export async function softDeleteVenue(
  id: string,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
) {
  const existing = await prisma.venue.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new NotFoundError('Sede no encontrada', 'VENUE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.venue.update({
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
        action: 'VENUE_SOFT_DELETE',
        entityType: 'Venue',
        entityId: deleted.id,
        beforeData: { code: existing.code, name: existing.name, isActive: existing.isActive },
        afterData: { deletedAt: deleted.deletedAt?.toISOString() ?? null, isActive: false },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return deleted;
  });
}
