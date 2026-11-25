import crypto from 'node:crypto';
import { env } from '../config/env';

export interface VerifactuHashInput {
  issuerNif: string;
  seriesCode: string;
  sequenceNumber: number;
  issueDateIso: string;
  invoiceType: string;
  taxAmount: number | string;
  totalAmount: number | string;
  previousHash: string | null;
  timestampIso: string;
}

export interface VerifactuHashResult {
  hash: string;
  canonicalInput: string;
}

function formatAmount(amount: number | string): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num)) {
    throw new Error(`Importe VERI*FACTU inválido: ${String(amount)}`);
  }
  return num.toFixed(2);
}

/**
 * Calcula la huella SHA-256 encadenada conforme al Reglamento VERI*FACTU
 * (RD 1007/2023 y Orden HAC/1177/2024).
 * Función pura y determinista: ante idéntica entrada produce idéntico hash hexadecimal.
 */
export function computeVerifactuHash(input: VerifactuHashInput): VerifactuHashResult {
  const invoiceNumber = `${input.seriesCode.trim()}-${input.sequenceNumber}`;
  const normalizedDate = input.issueDateIso.slice(0, 10);
  const taxStr = formatAmount(input.taxAmount);
  const totalStr = formatAmount(input.totalAmount);
  const prevHash = (input.previousHash ?? '').trim();

  const canonicalInput = [
    `IDEmisorFactura=${input.issuerNif.trim().toUpperCase()}`,
    `NumSerieFactura=${invoiceNumber}`,
    `FechaExpedicionFactura=${normalizedDate}`,
    `TipoFactura=${input.invoiceType.trim().toUpperCase()}`,
    `CuotaTotal=${taxStr}`,
    `ImporteTotal=${totalStr}`,
    `Huella=${prevHash}`,
    `FechaHoraHusoGenRegistro=${input.timestampIso.trim()}`,
  ].join('&');

  const hash = crypto.createHash('sha256').update(canonicalInput, 'utf8').digest('hex').toUpperCase();

  return { hash, canonicalInput };
}

export interface VerifactuChainRecord extends VerifactuHashInput {
  hash: string;
}

export function verifyVerifactuChain(records: VerifactuChainRecord[]): {
  valid: boolean;
  brokenAtIndex?: number;
  reason?: string;
} {
  for (let i = 0; i < records.length; i += 1) {
    const current = records[i];
    if (!current) continue;

    if (i === 0 && current.previousHash !== null && current.previousHash !== '') {
      return {
        valid: false,
        brokenAtIndex: i,
        reason: 'El registro génesis no debe tener previousHash previo',
      };
    }

    if (i > 0) {
      const prev = records[i - 1];
      if (!prev || current.previousHash !== prev.hash) {
        return {
          valid: false,
          brokenAtIndex: i,
          reason: `Ruptura de encadenamiento en índice ${i}: previousHash no coincide con hash anterior`,
        };
      }
    }

    const expected = computeVerifactuHash(current);
    if (expected.hash !== current.hash) {
      return {
        valid: false,
        brokenAtIndex: i,
        reason: `Hash manipulado o inválido en índice ${i}`,
      };
    }
  }

  return { valid: true };
}

export function buildVerifactuQrUrl(params: {
  nif?: string;
  seriesCode: string;
  sequenceNumber: number;
  issueDateIso: string;
  totalAmount: number | string;
  baseUrl?: string;
}): string {
  const base = params.baseUrl ?? env.VERIFACTU_BASE_QR_URL;
  const url = new URL(base);
  url.searchParams.set('nif', (params.nif ?? env.VERIFACTU_ISSUER_NIF).trim().toUpperCase());
  url.searchParams.set('numserie', `${params.seriesCode.trim()}-${params.sequenceNumber}`);
  url.searchParams.set('fecha', params.issueDateIso.slice(0, 10));
  url.searchParams.set('importe', formatAmount(params.totalAmount));
  return url.toString();
}
