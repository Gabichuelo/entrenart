import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import {
  computeWaitlistPromotion,
  evaluateCancellationPolicy,
  expandGroupSessions,
} from '../modules/bookings/bookings.logic';
import { signAccessToken } from '../shared/jwt';

const app = createApp();

describe('Fase 3: Calendario, Reservas, Lista de Espera y Vista Monitor', () => {
  it('evaluateCancellationPolicy distingue CANCELADA_A_TIEMPO y CANCELADA_TARDIA', () => {
    const startsAt = new Date('2026-05-10T18:00:00.000Z');
    const onTimeNow = new Date('2026-05-09T17:59:59.000Z');
    const exactBoundaryNow = new Date('2026-05-09T18:00:00.000Z');
    const lateNow = new Date('2026-05-10T12:00:00.000Z');

    expect(evaluateCancellationPolicy(startsAt, onTimeNow, 24)).toBe('CANCELADA_A_TIEMPO');
    expect(evaluateCancellationPolicy(startsAt, exactBoundaryNow, 24)).toBe('CANCELADA_A_TIEMPO');
    expect(evaluateCancellationPolicy(startsAt, lateNow, 24)).toBe('CANCELADA_TARDIA');
  });

  it('computeWaitlistPromotion promociona FIFO por waitlistPosition/createdAt y renumera al resto', () => {
    const plan = computeWaitlistPromotion([
      {
        id: 'b-confirmed',
        status: 'RESERVADA',
        waitlistPosition: null,
        createdAt: new Date('2026-05-01T08:00:00Z'),
      },
      {
        id: 'b-wait-2',
        status: 'LISTA_ESPERA',
        waitlistPosition: 2,
        createdAt: new Date('2026-05-01T09:00:00Z'),
      },
      {
        id: 'b-wait-1',
        status: 'LISTA_ESPERA',
        waitlistPosition: 1,
        createdAt: new Date('2026-05-01T09:30:00Z'),
      },
      {
        id: 'b-wait-3',
        status: 'LISTA_ESPERA',
        waitlistPosition: 3,
        createdAt: new Date('2026-05-01T10:00:00Z'),
      },
    ]);

    expect(plan.promotedId).toBe('b-wait-1');
    expect(plan.reindexed).toEqual([
      { id: 'b-wait-2', waitlistPosition: 1 },
      { id: 'b-wait-3', waitlistPosition: 2 },
    ]);

    expect(computeWaitlistPromotion([])).toEqual({ promotedId: null, reindexed: [] });
  });

  it('expandGroupSessions genera sesiones semanales respetando día ISO y vigencia', () => {
    // 2026-05-04 es Lunes (dayOfWeek = 1)
    const windows = expandGroupSessions(
      {
        dayOfWeek: 3, // Miércoles
        startTime: '17:30',
        endTime: '18:30',
        validFrom: new Date(2026, 4, 1),
        validUntil: new Date(2026, 4, 25),
      },
      new Date(2026, 4, 4),
      4,
    );

    // Miércoles dentro de [4..25 mayo 2026]: 6, 13, 20 mayo
    expect(windows).toHaveLength(3);
    expect(windows[0]!.startsAt.getDate()).toBe(6);
    expect(windows[0]!.startsAt.getHours()).toBe(17);
    expect(windows[0]!.startsAt.getMinutes()).toBe(30);
    expect(windows[0]!.endsAt.getHours()).toBe(18);
    expect(windows[1]!.startsAt.getDate()).toBe(13);
    expect(windows[2]!.startsAt.getDate()).toBe(20);
  });

  it('valida con Zod creación de sesión, reserva y asistencia', async () => {
    const adminToken = signAccessToken({
      sub: 'admin-1',
      email: 'recepcion@entrenar-t.es',
      role: 'ADMIN_RECEPCION',
    });

    const badSession = await request(app)
      .post('/api/v1/bookings/sessions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        venueId: 'v-1',
        serviceId: 's-1',
        title: 'Clase Prueba',
        startsAt: '2026-05-10T18:00:00Z',
        endsAt: '2026-05-10T17:00:00Z',
        capacity: 10,
      });
    expect(badSession.status).toBe(400);

    const badBooking = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(badBooking.status).toBe(400);

    const badAttendance = await request(app)
      .patch('/api/v1/bookings/b-1/attendance')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'LISTA_ESPERA' });
    expect(badAttendance.status).toBe(400);
  });

  it('bloquea con 403 al rol INSPECTOR_LABORAL en todas las rutas de /api/v1/bookings/**', async () => {
    const inspectorToken = signAccessToken({
      sub: 'inspector-1',
      email: 'inspector@itss.gob.es',
      role: 'INSPECTOR_LABORAL',
    });

    const checks = [
      request(app)
        .get('/api/v1/bookings/sessions')
        .set('Authorization', `Bearer ${inspectorToken}`),
      request(app)
        .get('/api/v1/bookings/monitor/today')
        .set('Authorization', `Bearer ${inspectorToken}`),
      request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${inspectorToken}`)
        .send({ sessionId: 's-1', clientId: 'c-1' }),
      request(app)
        .patch('/api/v1/bookings/test-id/attendance')
        .set('Authorization', `Bearer ${inspectorToken}`)
        .send({ status: 'ASISTIDA' }),
    ];

    const responses = await Promise.all(checks);
    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('INSPECTOR_SCOPE_RESTRICTED');
    }
  });
});
