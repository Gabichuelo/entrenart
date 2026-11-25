import { describe, expect, it } from 'vitest';
import {
  buildVerifactuQrUrl,
  computeVerifactuHash,
  verifyVerifactuChain,
} from '../shared/verifactu';

describe('VERI*FACTU RD 1007/2023 - Encadenamiento SHA-256', () => {
  it('produce un hash SHA-256 de 64 caracteres determinista', () => {
    const input = {
      issuerNif: 'B12345678',
      seriesCode: 'F2026',
      sequenceNumber: 1,
      issueDateIso: '2026-04-01',
      invoiceType: 'ORDINARIA',
      taxAmount: 10.5,
      totalAmount: 60.5,
      previousHash: null,
      timestampIso: '2026-04-01T10:15:30.000Z',
    };

    const first = computeVerifactuHash(input);
    const second = computeVerifactuHash({ ...input, taxAmount: '10.50', totalAmount: '60.50' });

    expect(first.hash).toMatch(/^[A-F0-9]{64}$/);
    expect(first.hash).toBe(second.hash);
    expect(first.canonicalInput).toContain('IDEmisorFactura=B12345678');
    expect(first.canonicalInput).toContain('NumSerieFactura=F2026-1');
    expect(first.canonicalInput).toContain('Huella=');
  });

  it('encadena múltiples facturas y detecta manipulaciones o roturas de cadena', () => {
    const f1Input = {
      issuerNif: 'B12345678',
      seriesCode: 'F2026',
      sequenceNumber: 1,
      issueDateIso: '2026-04-01',
      invoiceType: 'ORDINARIA',
      taxAmount: 21.0,
      totalAmount: 121.0,
      previousHash: null,
      timestampIso: '2026-04-01T09:00:00.000Z',
    };
    const f1 = computeVerifactuHash(f1Input);

    const f2Input = {
      issuerNif: 'B12345678',
      seriesCode: 'F2026',
      sequenceNumber: 2,
      issueDateIso: '2026-04-02',
      invoiceType: 'SIMPLIFICADA',
      taxAmount: 4.2,
      totalAmount: 24.2,
      previousHash: f1.hash,
      timestampIso: '2026-04-02T11:30:00.000Z',
    };
    const f2 = computeVerifactuHash(f2Input);

    const f3Input = {
      issuerNif: 'B12345678',
      seriesCode: 'F2026',
      sequenceNumber: 3,
      issueDateIso: '2026-04-03',
      invoiceType: 'RECTIFICATIVA',
      taxAmount: -4.2,
      totalAmount: -24.2,
      previousHash: f2.hash,
      timestampIso: '2026-04-03T14:00:00.000Z',
    };
    const f3 = computeVerifactuHash(f3Input);

    expect(f1.hash).not.toBe(f2.hash);
    expect(f2.hash).not.toBe(f3.hash);

    const validResult = verifyVerifactuChain([
      { ...f1Input, hash: f1.hash },
      { ...f2Input, hash: f2.hash },
      { ...f3Input, hash: f3.hash },
    ]);
    expect(validResult).toEqual({ valid: true });

    const tamperedResult = verifyVerifactuChain([
      { ...f1Input, hash: f1.hash },
      { ...f2Input, totalAmount: 999.99, hash: f2.hash },
      { ...f3Input, hash: f3.hash },
    ]);
    expect(tamperedResult.valid).toBe(false);
    expect(tamperedResult.brokenAtIndex).toBe(1);
  });

  it('construye la URL QR de cotejo AEAT con parámetros estándar', () => {
    const qrUrl = buildVerifactuQrUrl({
      nif: 'b12345678',
      seriesCode: 'F2026',
      sequenceNumber: 42,
      issueDateIso: '2026-04-15T12:00:00Z',
      totalAmount: 145.5,
    });

    const parsed = new URL(qrUrl);
    expect(parsed.searchParams.get('nif')).toBe('B12345678');
    expect(parsed.searchParams.get('numserie')).toBe('F2026-42');
    expect(parsed.searchParams.get('fecha')).toBe('2026-04-15');
    expect(parsed.searchParams.get('importe')).toBe('145.50');
  });
});
