import { type Prisma, type Role } from '@prisma/client';
import { prisma } from './prisma';

export interface AuditLogInput {
  actorUserId?: string | null;
  actorRole?: Role | null;
  action: string;
  entityType: string;
  entityId: string;
  beforeData?: Prisma.InputJsonValue;
  afterData?: Prisma.InputJsonValue;
  ipAddress?: string | null;
  userAgent?: string | null;
}

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function recordAuditLog(input: AuditLogInput, db: DbClient = prisma): Promise<void> {
  await db.auditLog.create({
    data: {
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeData: input.beforeData,
      afterData: input.afterData,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}
