import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import {
  evaluateBirthdayClients,
  evaluateExpiringHrCerts,
  evaluateExpiringMemberships,
  evaluateInactiveClients,
  evaluateOpenShifts,
  evaluateOverduePayments,
  evaluateStaleDemands,
  evaluateUpcomingClassReminders,
} from '../modules/notifications/automations.logic';
import { deliverNotificationDemo } from '../modules/notifications/notifications.dispatcher';
import { signAccessToken } from '../shared/jwt';

const app = createApp();

describe('Fase 6: Piloto Automático del Gimnasio y Notificaciones Demo (Email/WhatsApp)', () => {
  it('deliverNotificationDemo entrega en modo sandbox Email y WhatsApp con enlace wa.me', () => {
    const emailRes = deliverNotificationDemo({
      channel: 'EMAIL',
      recipientName: 'Carlos Ruiz',
      recipientEmail: 'carlos@entrenar-t.es',
      subject: 'Bienvenido a ENTRENAR-T',
      body: 'Tu código QR es ENT-1234',
    });

    expect(emailRes.status).toBe('DEMO_EMAIL_DELIVERED');
    expect(emailRes.provider).toBe('SMTP_SANDBOX');
    expect(emailRes.deliveryMode).toBe('DEMO_SANDBOX');
    expect(emailRes.whatsappUrl).toBeNull();

    const waRes = deliverNotificationDemo({
      channel: 'WHATSAPP',
      recipientName: 'Carlos Ruiz',
      recipientPhone: '612 345 678',
      body: 'Recordatorio de clase hoy a las 18:00',
    });

    expect(waRes.status).toBe('DEMO_WHATSAPP_DELIVERED');
    expect(waRes.provider).toBe('WHATSAPP_SANDBOX');
    expect(waRes.whatsappUrl).toBe(
      'https://wa.me/34612345678?text=Recordatorio%20de%20clase%20hoy%20a%20las%2018%3A00',
    );
  });

  it('evalúa correctamente las 8 reglas puras del piloto automático', () => {
    const now = new Date('2026-05-10T10:00:00.000Z');

    // 1. Clases próximas (24h)
    const reminders = evaluateUpcomingClassReminders(
      [
        {
          id: 's-1',
          title: 'Pilates Mañana',
          startsAt: new Date('2026-05-11T08:00:00.000Z'), // +22h
          isCancelled: false,
          venue: { id: 'v1', name: 'San Julián' },
          service: { id: 'sv1', name: 'Pilates' },
          bookings: [
            {
              id: 'b-1',
              status: 'RESERVADA',
              client: {
                id: 'c-1',
                firstName: 'Ana',
                lastName: 'López',
                email: 'ana@test.es',
                phone: '600111222',
              },
            },
            {
              id: 'b-2',
              status: 'CANCELADA_A_TIEMPO',
              client: {
                id: 'c-2',
                firstName: 'Luis',
                lastName: 'Gil',
                email: 'luis@test.es',
                phone: '600333444',
              },
            },
          ],
        },
        {
          id: 's-2',
          title: 'Clase lejana',
          startsAt: new Date('2026-05-15T10:00:00.000Z'), // +5 días
          isCancelled: false,
          venue: { id: 'v1', name: 'San Julián' },
          service: { id: 'sv1', name: 'Pilates' },
          bookings: [],
        },
      ],
      now,
      24,
    );
    expect(reminders).toHaveLength(1);
    expect(reminders[0]!.clientId).toBe('c-1');

    // 2. Membresías próximas a caducar o con pocas sesiones
    const memberships = evaluateExpiringMemberships(
      [
        {
          id: 'm-1',
          status: 'ACTIVA',
          endDate: new Date('2026-05-14T00:00:00.000Z'),
          remainingSessions: 1,
          plan: { name: 'Bono 10', serviceId: 'sv1' },
          client: {
            id: 'c-1',
            firstName: 'Ana',
            lastName: 'López',
            email: 'ana@test.es',
            phone: '600111222',
            qrAccessToken: 'ENT-ANA1',
          },
        },
        {
          id: 'm-2',
          status: 'ACTIVA',
          endDate: new Date('2026-07-01T00:00:00.000Z'),
          remainingSessions: 8,
          plan: { name: 'Trimestral', serviceId: 'sv1' },
          client: {
            id: 'c-2',
            firstName: 'Luis',
            lastName: 'Gil',
            email: 'luis@test.es',
            phone: '600333444',
            qrAccessToken: 'ENT-LUIS',
          },
        },
      ],
      now,
      7,
      2,
    );
    expect(memberships).toHaveLength(1);
    expect(memberships[0]!.membershipId).toBe('m-1');

    // 3. Pagos vencidos / morosidad
    const overdue = evaluateOverduePayments(
      [
        {
          id: 'p-1',
          amount: 55,
          status: 'PENDING',
          createdAt: new Date('2026-05-01T10:00:00.000Z'),
          invoice: { invoiceNumber: 'F2026-1', dueDate: new Date('2026-05-05T00:00:00.000Z') },
          client: {
            id: 'c-1',
            firstName: 'Ana',
            lastName: 'López',
            email: 'ana@test.es',
            phone: '600111222',
          },
        },
        {
          id: 'p-2',
          amount: 45,
          status: 'PAID',
          createdAt: new Date('2026-05-01T10:00:00.000Z'),
          client: {
            id: 'c-2',
            firstName: 'Luis',
            lastName: 'Gil',
            email: 'luis@test.es',
            phone: '600333444',
          },
        },
      ],
      now,
      1,
    );
    expect(overdue).toHaveLength(1);
    expect(overdue[0]!.amount).toBe('55.00 €');

    // 4. Clientes inactivos (> 14 días)
    const inactive = evaluateInactiveClients(
      [
        {
          id: 'c-old',
          firstName: 'Marta',
          lastName: 'Vega',
          email: 'marta@test.es',
          phone: '600555666',
          qrAccessToken: 'ENT-MARTA',
          isActive: true,
          createdAt: new Date('2026-03-01T10:00:00.000Z'),
          accessCheckIns: [{ checkedInAt: new Date('2026-04-10T10:00:00.000Z') }],
        },
        {
          id: 'c-active',
          firstName: 'Pablo',
          lastName: 'Sanz',
          email: 'pablo@test.es',
          phone: '600777888',
          qrAccessToken: 'ENT-PABLO',
          isActive: true,
          createdAt: new Date('2026-03-01T10:00:00.000Z'),
          accessCheckIns: [{ checkedInAt: new Date('2026-05-08T10:00:00.000Z') }],
        },
      ],
      now,
      14,
    );
    expect(inactive).toHaveLength(1);
    expect(inactive[0]!.clientId).toBe('c-old');

    // 5. Cumpleaños en ventana de 7 días
    const birthdays = evaluateBirthdayClients(
      [
        {
          id: 'c-bday',
          firstName: 'Sofía',
          lastName: 'Marín',
          email: 'sofia@test.es',
          phone: '611222333',
          birthDate: '1995-05-12',
          qrAccessToken: 'ENT-SOFIA',
          isActive: true,
        },
        {
          id: 'c-other',
          firstName: 'Hugo',
          lastName: 'Díaz',
          email: 'hugo@test.es',
          phone: '611444555',
          birthDate: '1990-11-20',
          qrAccessToken: 'ENT-HUGO',
          isActive: true,
        },
      ],
      now,
      7,
    );
    expect(birthdays).toHaveLength(1);
    expect(birthdays[0]!.daysUntilBirthday).toBe(2);

    // 6. Demandas estancadas (> 48h)
    const staleDemands = evaluateStaleDemands(
      [
        {
          id: 'dem-1',
          status: 'CONSULTA',
          applicantFirstName: 'Elena',
          applicantLastName: 'Navarro',
          applicantEmail: 'elena@test.es',
          applicantPhone: '622111222',
          submittedAt: new Date('2026-05-06T10:00:00.000Z'),
          updatedAt: new Date('2026-05-06T10:00:00.000Z'),
          service: { id: 'sv1', name: 'Natación Niños' },
          venue: { id: 'v1', name: 'Piscina Los Planos' },
        },
      ],
      now,
      48,
    );
    expect(staleDemands).toHaveLength(1);

    // 7. Certificados RRHH próximos a caducar (30 días)
    const hrCerts = evaluateExpiringHrCerts(
      [
        {
          id: 'doc-1',
          title: 'Certificado Delitos Sexuales',
          category: 'SEX_OFFENDER_CERT',
          expiresAt: new Date('2026-05-25T00:00:00.000Z'),
          employee: {
            id: 'emp-1',
            user: {
              firstName: 'Carlos',
              lastName: 'Monitor',
              email: 'monitor@entrenar-t.es',
              phone: '633111222',
            },
          },
        },
      ],
      now,
      30,
    );
    expect(hrCerts).toHaveLength(1);
    expect(hrCerts[0]!.isExpired).toBe(false);

    // 8. Turnos abiertos sin salida (> 8h)
    const openShifts = evaluateOpenShifts(
      [
        {
          id: 'te-1',
          employeeId: 'emp-1',
          serverTimestamp: new Date('2026-05-10T00:30:00.000Z'),
          entryType: 'CLOCK_IN',
          employee: {
            id: 'emp-1',
            user: {
              firstName: 'Carlos',
              lastName: 'Monitor',
              email: 'monitor@entrenar-t.es',
              phone: '633111222',
            },
            primaryVenue: { name: 'ENTRENAR-T' },
          },
        },
      ],
      now,
      8,
    );
    expect(openShifts).toHaveLength(1);
    expect(openShifts[0]!.openHours).toBe(9.5);
  });

  it('bloquea con 403 al rol INSPECTOR_LABORAL en todas las rutas de Piloto Automático', async () => {
    const inspectorToken = signAccessToken({
      sub: 'inspector-1',
      email: 'inspector@itss.gob.es',
      role: 'INSPECTOR_LABORAL',
    });

    const checks = [
      request(app)
        .get('/api/v1/notifications/summary')
        .set('Authorization', `Bearer ${inspectorToken}`),
      request(app)
        .get('/api/v1/notifications/automations')
        .set('Authorization', `Bearer ${inspectorToken}`),
      request(app)
        .post('/api/v1/notifications/automations/run')
        .set('Authorization', `Bearer ${inspectorToken}`)
        .send({ forceDemo: true }),
      request(app)
        .post('/api/v1/notifications/test')
        .set('Authorization', `Bearer ${inspectorToken}`)
        .send({ channel: 'EMAIL', body: 'test' }),
    ];

    const responses = await Promise.all(checks);
    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('INSPECTOR_SCOPE_RESTRICTED');
    }
  });
});
