import { type NextFunction, type Request, type Response } from 'express';
import { type Role } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../errors';
import { verifyAccessToken } from '../jwt';

const READ_ONLY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const INSPECTOR_ALLOWED_PATH_PATTERNS: RegExp[] = [
  /^\/api\/v1\/auth\/(me|refresh|logout)$/,
  /^\/api\/v1\/health$/,
  /^\/api\/v1\/hr\/inspection(\/.*)?$/,
];

const INSPECTOR_ALLOWED_AUTH_MUTATION_PATTERNS: RegExp[] = [
  /^\/api\/v1\/auth\/(refresh|logout)$/,
];

function extractRequestPath(req: Request): string {
  const raw = req.originalUrl || req.url || req.path || '';
  const pathOnly = raw.split('?')[0] ?? '';
  return pathOnly.length > 1 && pathOnly.endsWith('/') ? pathOnly.slice(0, -1) : pathOnly;
}

/**
 * Middleware de cumplimiento ITSS para el rol INSPECTOR_LABORAL:
 * - Bloquea cualquier método distinto de GET, HEAD u OPTIONS (salvo POST en /auth/refresh y /auth/logout).
 * - Restringe las rutas accesibles exclusivamente a /api/v1/auth/(me|refresh|logout),
 *   /api/v1/health y /api/v1/hr/inspection/**.
 */
export function enforceInspectorReadOnly(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'INSPECTOR_LABORAL') {
    next();
    return;
  }

  const path = extractRequestPath(req);
  const method = req.method.toUpperCase();

  const isPathAllowed = INSPECTOR_ALLOWED_PATH_PATTERNS.some((pattern) => pattern.test(path));
  if (!isPathAllowed) {
    next(
      new ForbiddenError(
        'INSPECTOR_LABORAL solo puede acceder a /api/v1/hr/inspection/**, /api/v1/health y /api/v1/auth/(me|refresh|logout)',
        'INSPECTOR_SCOPE_RESTRICTED',
      ),
    );
    return;
  }

  const isAllowedAuthMutation =
    method === 'POST' && INSPECTOR_ALLOWED_AUTH_MUTATION_PATTERNS.some((pattern) => pattern.test(path));

  if (!READ_ONLY_METHODS.has(method) && !isAllowedAuthMutation) {
    next(
      new ForbiddenError(
        'INSPECTOR_LABORAL tiene permisos estrictamente de solo lectura (GET/HEAD/OPTIONS)',
        'INSPECTOR_READ_ONLY',
      ),
    );
    return;
  }

  next();
}

/**
 * Guardia preventiva para /api/v1: si llega un Bearer token válido de INSPECTOR_LABORAL,
 * aplica enforceInspectorReadOnly antes del enrutado para impedir mutaciones o sondeo de rutas.
 */
export function guardInspectorBearer(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = {
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
    };
  } catch {
    next();
    return;
  }

  enforceInspectorReadOnly(req, res, next);
}

export function requireRoles(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Autenticación requerida', 'UNAUTHORIZED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new ForbiddenError(
          `Rol ${req.user.role} no autorizado para esta operación`,
          'INSUFFICIENT_ROLE',
        ),
      );
      return;
    }

    next();
  };
}
