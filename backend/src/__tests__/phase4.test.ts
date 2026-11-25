import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import {
  buildItssCsv,
  buildItssPdfBuffer,
  buildItssXlsxBuffer,
  type ItssExportReport,
} from '../modules/hr/hr.export';
import {
  computeRectificationHash,
  computeTimeEntryHash,
  computeWorkedMinutes,
  countWorkingDaysExcludingHolidays,
  validateClockTransition,
  validateLeaveAgainstAgreement,
  verifyTimeEntryChain,
} from '../modules/hr/hr.logic';
import { signAccessToken } from '../shared/jwt';

const app = createApp();

describe('Fase 4: Fichaje Inmutable ITSS, Convenio, Permisos y Exportación', () => {
  it('encadena hashes SHA-256 de TimeEntry y detecta cualquier manipulación', () => {
    const h1 = computeTimeEntryHash({
      employeeId: 'emp-1',
      workDateIso: '2026-05-05',
      serverTimestampIso: '2026-05-05T08:00:00.000Z',
      entryType: 'CLOCK_IN',
      method: 'WEB_PORTAL',
      venueId: 'venue-1',
      prevEntryHash: null,
    });
    const h2 = computeTimeEntryHash({
      employeeId: 'emp-1',
      workDateIso: '2026-05-05',
      serverTimestampIso: '2026-05-05T14:00:00.000Z',
      entryType: 'CLOCK_OUT',
      method: 'WEB_PORTAL',
      venueId: 'venue-1',
      prevEntryHash: h1,
    });

    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    expect(h2).toMatch(/^[a-f0-9]{64}$/);

    const entries = [
      {
        id: 'te-1',
        employeeId: 'emp-1',
        workDate: '2026-05-05',
        serverTimestamp: '2026-05-05T08:00:00.000Z',
        entryType: 'CLOCK_IN',
        method: 'WEB_PORTAL',
        venueId: 'venue-1',
        prevEntryHash: null,
        integrityHash: h1,
      },
      {
        id: 'te-2',
        employeeId: 'emp-1',
        workDate: '2026-05-05',
        serverTimestamp: '2026-05-05T14:00:00.000Z',
        entryType: 'CLOCK_OUT',
        method: 'WEB_PORTAL',
        venueId: 'venue-1',
        prevEntryHash: h1,
        integrityHash: h2,
      },
    ];

    expect(verifyTimeEntryChain(entries).valid).toBe(true);

    const tampered = [
      entries[0]!,
      { ...entries[1]!, serverTimestamp: '2026-05-05T16:00:00.000Z' },
    ];
    const tamperedCheck = verifyTimeEntryChain(tampered);
    expect(tamperedCheck.valid).toBe(false);
    expect(tamperedCheck.brokenEntryId).toBe('te-2');

    const rectHash = computeRectificationHash({
      originalEntryId: 'te-2',
      employeeId: 'emp-1',
      requestedTimestampIso: '2026-05-05T14:30:00.000Z',
      requestedEntryType: 'CLOCK_OUT',
      reason: 'Salida real tras cierre de instalación',
      requestedByUserId: 'user-1',
      createdAtIso: '2026-05-05T15:00:00.000Z',
    });
    expect(rectHash).toMatch(/^[A-F0-9]{64}$/);
  });

  it('valida transiciones de estado de fichaje y calcula minutos netos descontando pausas', () => {
    expect(validateClockTransition([], 'CLOCK_IN').valid).toBe(true);
    expect(validateClockTransition([], 'PAUSE_START').valid).toBe(false);
    expect(validateClockTransition([{ entryType: 'CLOCK_IN' }], 'PAUSE_START').valid).toBe(true);
    expect(validateClockTransition([{ entryType: 'CLOCK_IN' }], 'CLOCK_OUT').valid).toBe(true);
    expect(
      validateClockTransition(
        [{ entryType: 'CLOCK_IN' }, { entryType: 'PAUSE_START' }],
        'CLOCK_OUT',
      ).valid,
    ).toBe(false);
    expect(
      validateClockTransition(
        [{ entryType: 'CLOCK_IN' }, { entryType: 'PAUSE_START' }],
        'PAUSE_END',
      ).valid,
    ).toBe(true);

    const worked = computeWorkedMinutes([
      { entryType: 'CLOCK_IN', serverTimestamp: '2026-05-05T08:00:00.000Z' },
      { entryType: 'PAUSE_START', serverTimestamp: '2026-05-05T10:00:00.000Z' },
      { entryType: 'PAUSE_END', serverTimestamp: '2026-05-05T10:30:00.000Z' },
      { entryType: 'CLOCK_OUT', serverTimestamp: '2026-05-05T12:30:00.000Z' },
    ]);

    expect(worked.currentState).toBe('FINISHED');
    expect(worked.workedMinutes).toBe(240); // 4 horas netas (08-10 + 10:30-12:30)
    expect(worked.pausedMinutes).toBe(30);
  });

  it('calcula días laborables excluyendo fines de semana y festivos y valida permisos contra convenio', () => {
    // Del lunes 2026-05-04 al domingo 2026-05-10 = 5 laborables; si 2026-05-06 es festivo = 4 días
    const days = countWorkingDaysExcludingHolidays('2026-05-04', '2026-05-10', ['2026-05-06']);
    expect(days).toBe(4);

    const agreement = {
      annualVacationDays: 30,
      personalDays: 2,
      rulesJson: { paidLeaveLimits: { VACACIONES: 30, ASUNTOS_PROPIOS: 2, HOSPITALIZACION: 5 } },
    };

    const okVac = validateLeaveAgainstAgreement({
      leaveType: 'VACACIONES',
      requestedDays: 5,
      usedDaysInYear: 10,
      agreement,
    });
    expect(okVac.valid).toBe(true);
    expect(okVac.remainingDaysAfter).toBe(15);

    const exceeded = validateLeaveAgainstAgreement({
      leaveType: 'ASUNTOS_PROPIOS',
      requestedDays: 2,
      usedDaysInYear: 1,
      agreement,
    });
    expect(exceeded.valid).toBe(false);
    expect(exceeded.remainingDaysAfter).toBe(-1);
  });

  it('genera exportaciones oficiales ITSS en PDF (%PDF-), CSV (BOM UTF-8) y XLSX (PK zip)', async () => {
    const sampleReport: ItssExportReport = {
      generatedAt: '2026-05-05T18:00:00.000Z',
      companyName: 'ENTRENAR-T | ERP Deportivo Integral',
      legalStandard: 'RDL 8/2019 - Registro Horario Inmutable',
      filters: {},
      agreement: {
        code: 'CONV-DEP-2026',
        name: 'Convenio Estatal Instalaciones Deportivas 2026',
        year: 2026,
        maxAnnualHours: 1750,
        maxWeeklyHours: 40,
      },
      chainVerification: { valid: true, totalChecked: 1 },
      employees: [
        {
          id: 'emp-1',
          employeeCode: 'EMP-001',
          fullName: 'Carlos Monitor',
          dniNie: '12345678A',
          jobTitle: 'Entrenador Principal',
          contractType: 'INDEFINIDO',
          weeklyHours: 40,
          totalWorkedMinutes: 240,
          entriesCount: 1,
        },
      ],
      timeEntries: [
        {
          id: 'te-1',
          employeeCode: 'EMP-001',
          employeeName: 'Carlos Monitor',
          dniNie: '12345678A',
          workDate: '2026-05-05',
          serverTimestamp: '2026-05-05T08:00:00.000Z',
          entryType: 'CLOCK_IN',
          method: 'WEB_PORTAL',
          venueName: 'ENTRENAR-T',
          ipAddress: '127.0.0.1',
          prevEntryHash: '',
          integrityHash: 'A'.repeat(64),
        },
      ],
      rectifications: [],
      auditLogs: [],
    };

    const pdf = await buildItssPdfBuffer(sampleReport);
    expect(pdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    const csv = buildItssCsv(sampleReport);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('TIME_ENTRY');
    expect(csv).toContain('Carlos Monitor');

    const xlsx = buildItssXlsxBuffer(sampleReport);
    expect(Buffer.isBuffer(xlsx)).toBe(true);
    expect(xlsx.subarray(0, 2).toString('utf8')).toBe('PK');
  });

  it('bloquea con 403 al rol INSPECTOR_LABORAL en mutaciones de inspección y rutas fuera del portal ITSS', async () => {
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

    const clockAttempt = await request(app)
      .post('/api/v1/hr/time-entries/clock')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({ entryType: 'CLOCK_IN' });
    expect(clockAttempt.status).toBe(403);
    expect(clockAttempt.body.error.code).toBe('INSPECTOR_SCOPE_RESTRICTED');

    const employeesAttempt = await request(app)
      .get('/api/v1/hr/employees')
      .set('Authorization', `Bearer ${inspectorToken}`);
    expect(employeesAttempt.status).toBe(403);
    expect(employeesAttempt.body.error.code).toBe('INSPECTOR_SCOPE_RESTRICTED');

    const agreementAttempt = await request(app)
      .patch('/api/v1/hr/agreement/test-id')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({ annualVacationDays: 35 });
    expect(agreementAttempt.status).toBe(403);
    expect(agreementAttempt.body.error.code).toBe('INSPECTOR_SCOPE_RESTRICTED');
  });
});
