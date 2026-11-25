import QRCode from 'qrcode';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { buildClientProfilePdfBuffer } from '../modules/clients/clients.pdf';
import { extractBirthDateFromSubmission } from '../modules/forms/forms.service';
import {
  buildWhatsAppUrl,
  renderNotificationTemplate,
} from '../modules/notifications/notifications.renderer';
import { signAccessToken } from '../shared/jwt';

const app = createApp();

const SAMPLE_TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('Fase 2: Plantillas, WhatsApp, QR, PDF, Validación Zod y RBAC', () => {
  it('renderNotificationTemplate sustituye variables {{...}} y limpia las ausentes', () => {
    const rendered = renderNotificationTemplate(
      'Hola {{applicantFirstName}}, te esperamos en {{ serviceName }} ({{venueName}}). Faltan: {{missingFields}}',
      {
        applicantFirstName: 'Lucía',
        serviceName: 'Cursos de Natación para Niños',
        venueName: 'Piscina Los Planos',
      },
    );

    expect(rendered).toBe(
      'Hola Lucía, te esperamos en Cursos de Natación para Niños (Piscina Los Planos). Faltan: ',
    );
  });

  it('buildWhatsAppUrl normaliza teléfonos españoles y codifica el texto', () => {
    const urlEs = buildWhatsAppUrl('612 345 678', 'Hola ENTRENAR-T!');
    expect(urlEs).toBe('https://wa.me/34612345678?text=Hola%20ENTRENAR-T!');

    const urlIntl = buildWhatsAppUrl('+34 699-11-22-33', 'Confirmado');
    expect(urlIntl).toBe('https://wa.me/34699112233?text=Confirmado');

    const urlNoPhone = buildWhatsAppUrl(null, 'Aviso');
    expect(urlNoPhone).toBe('https://wa.me/?text=Aviso');
  });

  it('genera QR PNG válido y PDF de ficha de cliente con bloque RGPD, tutor, SEPA y firma incrustada', async () => {
    const qrDataUrl = await QRCode.toDataURL('http://localhost:5173/f/los-planos-natacion-ninos');
    expect(qrDataUrl.startsWith('data:image/png;base64,')).toBe(true);

    const pdfBuffer = await buildClientProfilePdfBuffer({
      id: 'client-minor-1',
      clientType: 'MINOR',
      firstName: 'Mateo',
      lastName: 'García Pérez',
      dniNie: null,
      birthDate: '2018-05-12',
      email: 'tutor@entrenar-t.es',
      phone: '600112233',
      address: 'C/ Mayor 10',
      city: 'Teruel',
      postalCode: '44001',
      qrAccessToken: 'ENT-MATEO001',
      guardian: {
        firstName: 'Laura',
        lastName: 'Pérez',
        dniNie: '18445566A',
        phone: '600112233',
        email: 'tutor@entrenar-t.es',
      },
      guardianRelationship: 'Madre / Tutora legal',
      medicalInfoProtected: 'Alergia leve al cloro intenso',
      medicalConsentSignedAt: '2026-04-01T10:00:00.000Z',
      emergencyContactName: 'Laura Pérez',
      emergencyContactPhone: '600112233',
      iban: 'ES9121000418450200051332',
      sepaMandateRef: 'SEPA-2026-001',
      sepaMandateSignedAt: '2026-04-01T10:00:00.000Z',
      memberships: [
        {
          status: 'ACTIVA',
          remainingSessions: 8,
          startDate: '2026-04-01',
          endDate: '2026-06-30',
          plan: { name: 'Curso Trimestral Natación Niños', type: 'CURSO_TEMPORADA' },
        },
      ],
      latestSignature: {
        signatureDataUrl: SAMPLE_TINY_PNG_DATA_URL,
        signedByName: 'Laura Pérez',
        signedAt: '2026-04-01T10:05:00.000Z',
      },
    });

    expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
    expect(pdfBuffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(pdfBuffer.length).toBeGreaterThan(1000);
  });

  it('valida con Zod el formulario público, transición de demandas y alta/check-in de clientes', async () => {
    const publicInvalid = await request(app)
      .post('/api/v1/forms/public/los-planos-natacion-ninos/submit')
      .send({
        applicantFirstName: '',
        applicantEmail: 'no-es-email',
      });
    expect(publicInvalid.status).toBe(400);
    expect(publicInvalid.body.error.code).toBe('BAD_REQUEST');

    const adminToken = signAccessToken({
      sub: 'admin-1',
      email: 'recepcion@entrenar-t.es',
      role: 'ADMIN_RECEPCION',
    });

    const invalidStatus = await request(app)
      .patch('/api/v1/forms/submissions/dem-1/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ESTADO_INEXISTENTE' });
    expect(invalidStatus.status).toBe(400);

    const invalidClient = await request(app)
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ firstName: '', clientType: 'INVALID' });
    expect(invalidClient.status).toBe(400);

    const invalidCheckIn = await request(app)
      .post('/api/v1/clients/check-in')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ venueId: 'venue-1' });
    expect(invalidCheckIn.status).toBe(400);

    const workerToken = signAccessToken({
      sub: 'worker-1',
      email: 'monitor@entrenar-t.es',
      role: 'TRABAJADOR',
    });
    const workerCreateClient = await request(app)
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${workerToken}`)
      .send({
        clientType: 'INDIVIDUAL',
        firstName: 'Carlos',
        lastName: 'Ruiz',
      });
    expect(workerCreateClient.status).toBe(403);
    expect(workerCreateClient.body.error.code).toBe('INSUFFICIENT_ROLE');
  });

  it('bloquea con 403 al rol INSPECTOR_LABORAL en todas las rutas de Fase 2 (forms, clients, notifications)', async () => {
    const inspectorToken = signAccessToken({
      sub: 'inspector-1',
      email: 'inspector@itss.gob.es',
      role: 'INSPECTOR_LABORAL',
    });

    const checks = [
      request(app)
        .get('/api/v1/forms/submissions')
        .set('Authorization', `Bearer ${inspectorToken}`),
      request(app)
        .get('/api/v1/clients')
        .set('Authorization', `Bearer ${inspectorToken}`),
      request(app)
        .get('/api/v1/clients/plans')
        .set('Authorization', `Bearer ${inspectorToken}`),
      request(app)
        .get('/api/v1/notifications/templates')
        .set('Authorization', `Bearer ${inspectorToken}`),
      request(app)
        .post('/api/v1/notifications/send')
        .set('Authorization', `Bearer ${inspectorToken}`)
        .send({ channel: 'WHATSAPP', customBody: 'test' }),
      request(app)
        .post('/api/v1/clients/check-in')
        .set('Authorization', `Bearer ${inspectorToken}`)
        .send({ qrAccessToken: 'ENT-123', venueId: 'v-1' }),
    ];

    const responses = await Promise.all(checks);
    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('INSPECTOR_SCOPE_RESTRICTED');
    }
  });

  it('extractBirthDateFromSubmission extrae childBirthDate o birthDate de answersJson cuando no llega explícito', () => {
    const fromChild = extractBirthDateFromSubmission(undefined, { childBirthDate: '2018-06-14' });
    expect(fromChild?.toISOString().slice(0, 10)).toBe('2018-06-14');

    const fromGeneric = extractBirthDateFromSubmission(null, {
      birthDate: '1994-11-03T00:00:00.000Z',
    });
    expect(fromGeneric?.toISOString().slice(0, 10)).toBe('1994-11-03');

    const explicitWins = extractBirthDateFromSubmission('2015-01-20', {
      childBirthDate: '2018-06-14',
    });
    expect(explicitWins?.toISOString().slice(0, 10)).toBe('2015-01-20');

    expect(extractBirthDateFromSubmission(undefined, { childBirthDate: 'no-fecha' })).toBeNull();
  });
});
