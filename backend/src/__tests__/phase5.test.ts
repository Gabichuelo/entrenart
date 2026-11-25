import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import {
  buildSepaPain008Xml,
  buildVerifactuAeatXml,
  calculateInvoiceLinesAndTotals,
  computeQuarterlyTaxSummary,
  computeVenueProfitability,
} from '../modules/billing/billing.logic';
import { buildInvoicePdfBuffer } from '../modules/billing/billing.pdf';
import { signAccessToken } from '../shared/jwt';

const app = createApp();

describe('Fase 5: Facturación VERI*FACTU, SEPA ISO 20022, Gastos, Analítica e Inmutabilidad', () => {
  it('calculateInvoiceLinesAndTotals calcula descuentos, IVA y totales redondeados a 2 decimales', () => {
    const result = calculateInvoiceLinesAndTotals([
      {
        description: 'Cuota Mensual ENTRENAR-T',
        quantity: 1,
        unitPrice: 75,
        discountPercent: 10,
        taxRate: 21,
      },
      {
        description: 'Curso Natación Niños',
        quantity: 2,
        unitPrice: 40,
        discountPercent: 0,
        taxRate: 21,
      },
    ]);

    expect(result.lines[0]!.subtotal).toBe(67.5);
    expect(result.lines[0]!.taxAmount).toBe(14.18);
    expect(result.lines[1]!.subtotal).toBe(80);
    expect(result.subtotal).toBe(147.5);
    expect(result.taxTotal).toBe(30.98);
    expect(result.totalAmount).toBe(178.48);
  });

  it('buildVerifactuAeatXml genera RegistroAlta válido conforme a RD 1007/2023', () => {
    const xml = buildVerifactuAeatXml({
      invoiceNumber: 'F2026-0001',
      invoiceType: 'ORDINARIA',
      issueDate: '2026-05-01',
      issuerName: 'ENTRENAR-T SERVICIOS DEPORTIVOS S.L.',
      issuerNif: 'B12345678',
      recipientName: 'Carlos Cliente',
      recipientNif: '12345678Z',
      subtotal: 100,
      taxTotal: 21,
      totalAmount: 121,
      verifactuPrevHash: null,
      verifactuHash: 'A'.repeat(64),
      verifactuTimestamp: '2026-05-01T10:00:00.000Z',
      verifactuQrPayload: 'https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?nif=B12345678',
    });

    expect(xml).toContain('<RegistroAlta>');
    expect(xml).toContain('<IDEmisorFactura>B12345678</IDEmisorFactura>');
    expect(xml).toContain('<NumSerieFactura>F2026-0001</NumSerieFactura>');
    expect(xml).toContain('<PrimerRegistro>S</PrimerRegistro>');
    expect(xml).toContain(`<Huella>${'A'.repeat(64)}</Huella>`);
  });

  it('buildSepaPain008Xml genera remesa ISO 20022 pain.008.001.02 con IBANs, mandatos y CtrlSum', () => {
    const xml = buildSepaPain008Xml({
      remittanceCode: 'REM-20260505-01',
      creditorName: 'ENTRENAR-T SERVICIOS DEPORTIVOS SL',
      creditorIban: 'ES9121000418450200051332',
      executionDate: '2026-05-10',
      transactions: [
        {
          endToEndId: 'F2026-0001',
          amount: 75.5,
          mandateId: 'MNDT-2026-001',
          mandateSignedDate: '2026-02-01',
          debtorName: 'Lucía Pérez',
          debtorIban: 'ES76 2077 0024 0031 0257 5766',
          concept: 'Cuota Mayo ENTRENAR-T',
        },
        {
          endToEndId: 'F2026-0002',
          amount: 45,
          mandateId: 'MNDT-2026-002',
          mandateSignedDate: '2026-03-10',
          debtorName: 'Club Atlético Teruel',
          debtorIban: 'ES6621000418401234567891',
          concept: 'Evento Deportivo',
        },
      ],
    });

    expect(xml).toContain('urn:iso:std:iso:20022:tech:xsd:pain.008.001.02');
    expect(xml).toContain('<NbOfTxs>2</NbOfTxs>');
    expect(xml).toContain('<CtrlSum>120.50</CtrlSum>');
    expect(xml).toContain('<MndtId>MNDT-2026-001</MndtId>');
    expect(xml).toContain('<IBAN>ES7620770024003102575766</IBAN>');
  });

  it('computeQuarterlyTaxSummary y computeVenueProfitability calculan trimestres IVA/IRPF y márgenes por sede', () => {
    const quarters = computeQuarterlyTaxSummary(
      [
        {
          invoiceType: 'ORDINARIA',
          status: 'ISSUED',
          issueDate: '2026-02-15',
          subtotal: 1000,
          taxTotal: 210,
        },
        {
          invoiceType: 'PRESUPUESTO',
          status: 'DRAFT',
          issueDate: '2026-02-20',
          subtotal: 5000,
          taxTotal: 1050,
        },
      ],
      [
        {
          expenseDate: '2026-02-20',
          subtotal: 400,
          taxAmount: 84,
          irpfAmount: 60,
        },
      ],
      2026,
    );

    expect(quarters[0]!.label).toBe('T1');
    expect(quarters[0]!.salesSubtotal).toBe(1000);
    expect(quarters[0]!.vatOutput).toBe(210);
    expect(quarters[0]!.vatInput).toBe(84);
    expect(quarters[0]!.vatNetResult).toBe(126);
    expect(quarters[0]!.irpfWithheld).toBe(60);

    const prof = computeVenueProfitability(
      [
        { id: 'v1', code: 'ENTRENAR_T', name: 'ENTRENAR-T', colorHex: '#F97316' },
        { id: 'v2', code: 'PISCINA_LOS_PLANOS', name: 'Los Planos', colorHex: '#0EA5E9' },
      ],
      [
        { venueId: 'v1', invoiceType: 'ORDINARIA', status: 'ISSUED', totalAmount: 1210 },
      ],
      [{ venueId: 'v1', totalAmount: 424 }],
    );
    expect(prof[0]!.netMargin).toBe(786);
    expect(prof[0]!.marginPercent).toBe(64.96);
    expect(prof[1]!.netMargin).toBe(0);
  });

  it('buildInvoicePdfBuffer genera PDF fiscal válido (%PDF-) con QR VERI*FACTU', async () => {
    const pdf = await buildInvoicePdfBuffer({
      invoiceNumber: 'F2026-0001',
      invoiceType: 'ORDINARIA',
      status: 'ISSUED',
      issueDate: '2026-05-01',
      issuerName: 'ENTRENAR-T SERVICIOS DEPORTIVOS S.L.',
      issuerNif: 'B12345678',
      issuerAddress: 'Av. Sagunto 45, Teruel',
      recipientName: 'Carlos Cliente',
      recipientNif: '12345678Z',
      subtotal: 100,
      taxTotal: 21,
      totalAmount: 121,
      verifactuPrevHash: null,
      verifactuHash: 'B'.repeat(64),
      verifactuTimestamp: '2026-05-01T10:00:00.000Z',
      verifactuQrPayload: 'https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?nif=B12345678',
      lines: [
        {
          description: 'Cuota Mensual',
          quantity: 1,
          unitPrice: 100,
          discountPercent: 0,
          taxRate: 21,
          subtotal: 100,
          taxAmount: 21,
          totalAmount: 121,
        },
      ],
    });

    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });

  it('inmutabilidad fiscal: PATCH/PUT/DELETE sobre /api/v1/billing/invoices/:id devuelve 403 INVOICE_IMMUTABLE incluso para SUPER_ADMIN', async () => {
    const superAdminToken = signAccessToken({
      sub: 'admin-1',
      email: 'direccion@entrenar-t.es',
      role: 'SUPER_ADMIN',
    });

    const patchRes = await request(app)
      .patch('/api/v1/billing/invoices/test-id')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ totalAmount: 0 });
    expect(patchRes.status).toBe(403);
    expect(patchRes.body.error.code).toBe('INVOICE_IMMUTABLE');

    const putRes = await request(app)
      .put('/api/v1/billing/invoices/test-id')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({});
    expect(putRes.status).toBe(403);
    expect(putRes.body.error.code).toBe('INVOICE_IMMUTABLE');

    const delRes = await request(app)
      .delete('/api/v1/billing/invoices/test-id')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(delRes.status).toBe(403);
    expect(delRes.body.error.code).toBe('INVOICE_IMMUTABLE');
  });

  it('bloquea con 403 al rol INSPECTOR_LABORAL en todas las rutas de facturación, gastos, SEPA y analítica', async () => {
    const inspectorToken = signAccessToken({
      sub: 'inspector-1',
      email: 'inspector@itss.gob.es',
      role: 'INSPECTOR_LABORAL',
    });

    const checks = [
      request(app)
        .get('/api/v1/billing/invoices')
        .set('Authorization', `Bearer ${inspectorToken}`),
      request(app)
        .get('/api/v1/billing/expenses')
        .set('Authorization', `Bearer ${inspectorToken}`),
      request(app)
        .get('/api/v1/billing/sepa-remittances')
        .set('Authorization', `Bearer ${inspectorToken}`),
      request(app)
        .get('/api/v1/billing/analytics/executive')
        .set('Authorization', `Bearer ${inspectorToken}`),
    ];

    const responses = await Promise.all(checks);
    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('INSPECTOR_SCOPE_RESTRICTED');
    }
  });
});
