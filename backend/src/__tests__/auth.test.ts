import type { Request, Response } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../shared/jwt';
import { enforceInspectorReadOnly } from '../shared/middleware/rbac.middleware';
import { hashPassword, verifyPassword } from '../shared/password';

const app = createApp();

describe('Auth, JWT, bcryptjs y RBAC / Inspector ITSS', () => {
  it('GET /api/v1/health responde 200 ok', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('entrenart-erp-api');
  });

  it('bcryptjs genera hash y valida contraseñas correctamente', async () => {
    const plain = 'EntrenarT2026!';
    const hash = await hashPassword(plain);
    expect(hash).not.toBe(plain);
    expect(hash.startsWith('$2')).toBe(true);
    expect(await verifyPassword(plain, hash)).toBe(true);
    expect(await verifyPassword('otra-clave', hash)).toBe(false);
  });

  it('firma y verifica accessToken (15m) y refreshToken (7d) + SHA-256 hash', () => {
    const access = signAccessToken({
      sub: 'user-1',
      email: 'direccion@entrenar-t.es',
      role: 'SUPER_ADMIN',
    });
    const decodedAccess = verifyAccessToken(access);
    expect(decodedAccess.sub).toBe('user-1');
    expect(decodedAccess.email).toBe('direccion@entrenar-t.es');
    expect(decodedAccess.role).toBe('SUPER_ADMIN');
    expect(decodedAccess.type).toBe('access');

    const refresh = signRefreshToken({ sub: 'user-1' });
    const decodedRefresh = verifyRefreshToken(refresh.token);
    expect(decodedRefresh.sub).toBe('user-1');
    expect(decodedRefresh.jti).toBe(refresh.jti);
    expect(decodedRefresh.type).toBe('refresh');
    expect(refresh.expiresAt.getTime()).toBeGreaterThan(Date.now());

    const digest = hashToken(refresh.token);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).toBe(hashToken(refresh.token));
  });

  it('rechaza rutas protegidas sin token Bearer con 401', async () => {
    const res = await request(app).get('/api/v1/venues');
    expect(res.status).toBe(401);
  });

  it('requireRoles bloquea rol no autorizado (CLIENTE intentando POST /venues -> 403)', async () => {
    const clientToken = signAccessToken({
      sub: 'client-1',
      email: 'cliente@entrenar-t.es',
      role: 'CLIENTE',
    });

    const res = await request(app)
      .post('/api/v1/venues')
      .set('Authorization', `Bearer ${clientToken}`)
      .send({
        code: 'TEST_VENUE',
        name: 'Sede Prueba',
        slug: 'sede-prueba',
        type: 'TRAINING_CENTER',
        colorHex: '#F97316',
        publicFormSlug: 'sede-prueba',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('INSUFFICIENT_ROLE');
  });

  it('requireRoles bloquea ADMIN_RECEPCION intentando crear usuario en POST /auth/users -> 403', async () => {
    const recepcionToken = signAccessToken({
      sub: 'recepcion-1',
      email: 'recepcion@entrenar-t.es',
      role: 'ADMIN_RECEPCION',
    });

    const res = await request(app)
      .post('/api/v1/auth/users')
      .set('Authorization', `Bearer ${recepcionToken}`)
      .send({
        email: 'nuevo@entrenar-t.es',
        password: 'Password123!',
        firstName: 'Nuevo',
        lastName: 'Usuario',
        role: 'TRABAJADOR',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('INSUFFICIENT_ROLE');
  });

  it('enforceInspectorReadOnly bloquea rutas fuera de inspección ITSS para INSPECTOR_LABORAL', async () => {
    const inspectorToken = signAccessToken({
      sub: 'inspector-1',
      email: 'inspector@itss.gob.es',
      role: 'INSPECTOR_LABORAL',
    });

    const venuesRes = await request(app)
      .get('/api/v1/venues')
      .set('Authorization', `Bearer ${inspectorToken}`);
    expect(venuesRes.status).toBe(403);
    expect(venuesRes.body.error.code).toBe('INSPECTOR_SCOPE_RESTRICTED');

    const billingRes = await request(app)
      .get('/api/v1/billing/invoices')
      .set('Authorization', `Bearer ${inspectorToken}`);
    expect(billingRes.status).toBe(403);
    expect(billingRes.body.error.code).toBe('INSPECTOR_SCOPE_RESTRICTED');

    const employeesRes = await request(app)
      .get('/api/v1/hr/employees')
      .set('Authorization', `Bearer ${inspectorToken}`);
    expect(employeesRes.status).toBe(403);
    expect(employeesRes.body.error.code).toBe('INSPECTOR_SCOPE_RESTRICTED');
  });

  it('enforceInspectorReadOnly bloquea POST/PATCH/DELETE incluso en /api/v1/hr/inspection/** o /auth/me', async () => {
    const inspectorToken = signAccessToken({
      sub: 'inspector-1',
      email: 'inspector@itss.gob.es',
      role: 'INSPECTOR_LABORAL',
    });

    const postInspection = await request(app)
      .post('/api/v1/hr/inspection/summary')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({});
    expect(postInspection.status).toBe(403);
    expect(postInspection.body.error.code).toBe('INSPECTOR_READ_ONLY');

    const patchInspection = await request(app)
      .patch('/api/v1/hr/inspection/summary')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({});
    expect(patchInspection.status).toBe(403);
    expect(patchInspection.body.error.code).toBe('INSPECTOR_READ_ONLY');

    const deleteMe = await request(app)
      .delete('/api/v1/auth/me')
      .set('Authorization', `Bearer ${inspectorToken}`);
    expect(deleteMe.status).toBe(403);
    expect(deleteMe.body.error.code).toBe('INSPECTOR_READ_ONLY');

    const postVenue = await request(app)
      .post('/api/v1/venues')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({});
    expect(postVenue.status).toBe(403);
  });

  it('enforceInspectorReadOnly permite GET en /api/v1/hr/inspection/summary, /api/v1/health, /api/v1/auth/me y POST /api/v1/auth/logout', async () => {
    const allowedGets = [
      '/api/v1/hr/inspection/summary',
      '/api/v1/hr/inspection/time-entries?from=2026-01-01',
      '/api/v1/health',
      '/api/v1/auth/me',
    ];

    for (const url of allowedGets) {
      let calledWithError: unknown = null;
      const req = {
        method: 'GET',
        originalUrl: url,
        user: {
          userId: 'inspector-1',
          email: 'inspector@itss.gob.es',
          role: 'INSPECTOR_LABORAL' as const,
        },
      } as unknown as Request;
      enforceInspectorReadOnly(req, {} as Response, (err?: unknown) => {
        calledWithError = err ?? null;
      });
      expect(calledWithError).toBeNull();
    }

    const inspectorToken = signAccessToken({
      sub: 'inspector-1',
      email: 'inspector@itss.gob.es',
      role: 'INSPECTOR_LABORAL',
    });

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({});
    expect(logoutRes.status).toBe(200);
  });
});
