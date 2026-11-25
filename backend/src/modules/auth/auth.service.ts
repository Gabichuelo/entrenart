import { type Role } from '@prisma/client';
import { recordAuditLog } from '../../shared/audit';
import { ConflictError, NotFoundError, UnauthorizedError } from '../../shared/errors';
import {
  getAccessExpiresInSeconds,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../shared/jwt';
import { hashPassword, verifyPassword } from '../../shared/password';
import { prisma } from '../../shared/prisma';
import { type CreateUserInput, type LoginInput } from './auth.schema';

export interface PublicUserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}

function toPublicUser(user: {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}): PublicUserDto {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

export async function loginUser(
  input: LoginInput,
  meta: { ipAddress?: string; userAgent?: string },
) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user || user.deletedAt !== null || !user.isActive) {
    throw new UnauthorizedError('Credenciales inválidas', 'INVALID_CREDENTIALS');
  }

  const passwordMatches = await verifyPassword(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw new UnauthorizedError('Credenciales inválidas', 'INVALID_CREDENTIALS');
  }

  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
  });

  const refresh = signRefreshToken({ sub: user.id });
  const tokenHash = hashToken(refresh.token);

  const updatedUser = await prisma.$transaction(async (tx) => {
    await tx.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: refresh.expiresAt,
      },
    });

    const saved = await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: user.role,
        action: 'AUTH_LOGIN',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx,
    );

    return saved;
  });

  return {
    accessToken,
    refreshToken: refresh.token,
    expiresIn: getAccessExpiresInSeconds(),
    user: toPublicUser(updatedUser),
  };
}

export async function refreshSession(rawRefreshToken: string) {
  const payload = verifyRefreshToken(rawRefreshToken);
  const currentHash = hashToken(rawRefreshToken);

  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: currentHash },
    include: { user: true },
  });

  if (
    !stored ||
    stored.userId !== payload.sub ||
    stored.revokedAt !== null ||
    stored.expiresAt <= new Date()
  ) {
    throw new UnauthorizedError('Refresh token revocado o expirado', 'REFRESH_TOKEN_INVALID');
  }

  if (stored.user.deletedAt !== null || !stored.user.isActive) {
    throw new UnauthorizedError('Usuario inactivo', 'USER_INACTIVE');
  }

  const accessToken = signAccessToken({
    sub: stored.user.id,
    email: stored.user.email,
    role: stored.user.role,
  });

  const nextRefresh = signRefreshToken({ sub: stored.user.id });
  const nextHash = hashToken(nextRefresh.token);

  await prisma.$transaction(async (tx) => {
    await tx.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    await tx.refreshToken.create({
      data: {
        userId: stored.user.id,
        tokenHash: nextHash,
        expiresAt: nextRefresh.expiresAt,
      },
    });
  });

  return {
    accessToken,
    refreshToken: nextRefresh.token,
    expiresIn: getAccessExpiresInSeconds(),
    user: toPublicUser(stored.user),
  };
}

export async function logoutSession(
  rawRefreshToken: string | undefined,
  meta: { userId?: string; role?: Role; ipAddress?: string; userAgent?: string },
): Promise<void> {
  if (!rawRefreshToken) {
    return;
  }

  const tokenHash = hashToken(rawRefreshToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (existing && existing.revokedAt === null) {
    await prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });

      await recordAuditLog(
        {
          actorUserId: meta.userId ?? existing.userId,
          actorRole: meta.role ?? existing.user.role,
          action: 'AUTH_LOGOUT',
          entityType: 'RefreshToken',
          entityId: existing.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });
  }
}

export async function getAuthenticatedProfile(userId: string): Promise<PublicUserDto> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user || user.deletedAt !== null || !user.isActive) {
    throw new NotFoundError('Usuario no encontrado', 'USER_NOT_FOUND');
  }

  return toPublicUser(user);
}

export async function createUserByAdmin(
  input: CreateUserInput,
  actor: { userId: string; role: Role; ipAddress?: string; userAgent?: string },
): Promise<PublicUserDto> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (existing) {
    throw new ConflictError('Ya existe un usuario registrado con ese email', 'EMAIL_EXISTS');
  }

  const passwordHash = await hashPassword(input.password);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone ?? null,
        role: input.role,
        isActive: input.isActive,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'USER_CREATE',
        entityType: 'User',
        entityId: user.id,
        afterData: {
          email: user.email,
          role: user.role,
          isActive: user.isActive,
        },
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return user;
  });

  return toPublicUser(created);
}
