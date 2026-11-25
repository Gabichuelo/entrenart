import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { type Role } from '@prisma/client';
import { env } from '../config/env';
import { UnauthorizedError } from './errors';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: Role;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: 'refresh';
}

const ACCESS_EXPIRES_MS = parseDurationMs(env.JWT_ACCESS_EXPIRES_IN, 15 * 60 * 1000);
const REFRESH_EXPIRES_MS = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000);

function parseDurationMs(value: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/i.exec(value.trim());
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = (match[2] ?? 'm').toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * (multipliers[unit] ?? 60 * 1000);
}

export function getAccessExpiresInSeconds(): number {
  return Math.floor(ACCESS_EXPIRES_MS / 1000);
}

export function signAccessToken(input: { sub: string; email: string; role: Role }): string {
  const payload: AccessTokenPayload = {
    sub: input.sub,
    email: input.email,
    role: input.role,
    type: 'access',
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function signRefreshToken(input: { sub: string; jti?: string }): {
  token: string;
  jti: string;
  expiresAt: Date;
} {
  const jti = input.jti ?? crypto.randomUUID();
  const payload: RefreshTokenPayload = {
    sub: input.sub,
    jti,
    type: 'refresh',
  };
  const token = jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
  });
  return {
    token,
    jti,
    expiresAt: new Date(Date.now() + REFRESH_EXPIRES_MS),
  };
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (decoded.type !== 'access' || !decoded.sub || !decoded.role) {
      throw new UnauthorizedError('Token de acceso inválido', 'INVALID_ACCESS_TOKEN');
    }
    return decoded;
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError('Token de acceso inválido o expirado', 'INVALID_ACCESS_TOKEN');
  }
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
    if (decoded.type !== 'refresh' || !decoded.sub || !decoded.jti) {
      throw new UnauthorizedError('Refresh token inválido', 'INVALID_REFRESH_TOKEN');
    }
    return decoded;
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError('Refresh token inválido o expirado', 'INVALID_REFRESH_TOKEN');
  }
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
