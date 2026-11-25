import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { getStoredTokens, isDemoModeActive } from '@/lib/api';
import { formatCurrency, formatLocalDateTime } from '@/lib/utils';
import type { Invoice, SepaRemittance } from '@/types/erp';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1'
).replace(/\/+$/, '');

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildLocalVerifactuXml(invoice: Invoice): string {
  const issueDateEs = invoice.issueDate.slice(0, 10).split('-').reverse().join('-');
  const tipo =
    invoice.invoiceType === 'SIMPLIFICADA'
      ? 'F2'
      : invoice.invoiceType === 'RECTIFICATIVA'
        ? 'R1'
        : 'F1';
  return `<?xml version="1.0" encoding="UTF-8"?>
<RegistroFacturacionAlta xmlns="https://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/tike/cont/ws/SuministroLR.xsd">
  <IDVersion>1.0</IDVersion>
  <IDFactura>
    <IDEmisorFactura>${invoice.issuerNif}</IDEmisorFactura>
    <NumSerieFactura>${invoice.invoiceNumber}</NumSerieFactura>
    <FechaExpedicionFactura>${issueDateEs}</FechaExpedicionFactura>
  </IDFactura>
  <NombreRazonEmisor>${invoice.issuerName}</NombreRazonEmisor>
  <TipoFactura>${tipo}</TipoFactura>
  <Destinatarios>
    <IDDestinatario>
      <NombreRazon>${invoice.recipientName}</NombreRazon>
      <NIF>${invoice.recipientNif || ''}</NIF>
    </IDDestinatario>
  </Destinatarios>
  <CuotaTotal>${Number(invoice.taxTotal).toFixed(2)}</CuotaTotal>
  <ImporteTotal>${Number(invoice.totalAmount).toFixed(2)}</ImporteTotal>
  <Encadenamiento>
    <RegistroAnterior>${invoice.verifactuPrevHash || 'GENESIS'}</RegistroAnterior>
  </Encadenamiento>
  <Huella>${invoice.verifactuHash}</Huella>
  <FechaHoraHusoGenRegistro>${invoice.verifactuTimestamp}</FechaHoraHusoGenRegistro>
</RegistroFacturacionAlta>`;
}

export function buildLocalSepaPain008Xml(remittance: SepaRemittance): string {
  if (remittance.xmlContent) return remittance.xmlContent;
  const txList = remittance.payments || [];
  const txsXml = txList
    .map(
      (p, idx) => `      <DrctDbtTxInf>
        <PmtId><EndToEndId>${remittance.remittanceCode}-${idx + 1}</EndToEndId></PmtId>
        <InstdAmt Ccy="EUR">${Number(p.amount).toFixed(2)}</InstdAmt>
        <DrctDbtTx>
          <MndtRltdInf>
            <MndtId>${p.client?.sepaMandateRef || `MNDT-${p.clientId}`}</MndtId>
            <DtOfSgntr>${remittance.executionDate.slice(0, 10)}</DtOfSgntr>
          </MndtRltdInf>
        </DrctDbtTx>
        <Dbtr><Nm>${p.client ? `${p.client.firstName} ${p.client.lastName}` : 'Cliente'}</Nm></Dbtr>
        <DbtrAcct><Id><IBAN>${p.client?.iban || ''}</IBAN></Id></DbtrAcct>
      </DrctDbtTxInf>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.02">
  <CstmrDrctDbtInitn>
    <GrpHdr>
      <MsgId>${remittance.remittanceCode}</MsgId>
      <CreDtTm>${new Date().toISOString()}</CreDtTm>
      <NbOfTxs>${remittance.totalTransactions}</NbOfTxs>
      <CtrlSum>${Number(remittance.totalAmount).toFixed(2)}</CtrlSum>
      <InitgPty><Nm>${remittance.creditorName}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${remittance.remittanceCode}-PMT</PmtInfId>
      <PmtMtd>DD</PmtMtd>
      <ReqdColltnDt>${remittance.executionDate.slice(0, 10)}</ReqdColltnDt>
      <Cdtr><Nm>${remittance.creditorName}</Nm></Cdtr>
      <CdtrAcct><Id><IBAN>${remittance.creditorIban}</IBAN></Id></CdtrAcct>
${txsXml}
    </PmtInf>
  </CstmrDrctDbtInitn>
</Document>`;
}

async function buildLocalInvoicePdf(invoice: Invoice): Promise<void> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 44;

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setTextColor(249, 115, 22);
  doc.setFontSize(17);
  doc.text('ENTRENAR-T', 36, 36);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.text(`${invoice.invoiceType} · ${invoice.invoiceNumber}`, 36, 56);
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Expedición: ${formatLocalDateTime(invoice.issueDate)} · Estado: ${invoice.status}`,
    36,
    72,
  );

  // QR Tributario VERI*FACTU
  try {
    const qrDataUrl = await QRCode.toDataURL(invoice.verifactuQrPayload, {
      width: 150,
      margin: 1,
    });
    doc.addImage(qrDataUrl, 'PNG', pageWidth - 134, 98, 96, 96);
  } catch {
    // Ignore QR failure
  }

  y = 112;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Emisor:', 36, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${invoice.issuerName} (${invoice.issuerNif})`, 36, y + 14);
  doc.text(invoice.issuerAddress, 36, y + 28, { maxWidth: 380 });

  y += 56;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Destinatario / Cliente:', 36, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `${invoice.recipientName}${invoice.recipientNif ? ` (${invoice.recipientNif})` : ''}`,
    36,
    y + 14,
  );
  if (invoice.recipientAddress) {
    doc.text(invoice.recipientAddress, 36, y + 28, { maxWidth: 380 });
  }

  y += 54;
  doc.setDrawColor(203, 213, 225);
  doc.line(36, y, pageWidth - 36, y);
  y += 18;

  // Líneas
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Concepto', 36, y);
  doc.text('Cant.', 300, y);
  doc.text('P. Unit', 345, y);
  doc.text('IVA', 415, y);
  doc.text('Total', 485, y);
  y += 10;
  doc.line(36, y, pageWidth - 36, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  for (const line of invoice.lines || []) {
    doc.text(line.description, 36, y, { maxWidth: 250 });
    doc.text(String(line.quantity), 300, y);
    doc.text(formatCurrency(line.unitPrice), 345, y);
    doc.text(`${Number(line.taxRate)}%`, 415, y);
    doc.text(formatCurrency(line.totalAmount), 485, y);
    y += 20;
  }

  y += 10;
  doc.line(320, y, pageWidth - 36, y);
  y += 18;
  doc.setFontSize(10);
  doc.text(`Base imponible: ${formatCurrency(invoice.subtotal)}`, 340, y);
  y += 16;
  doc.text(`Cuota IVA: ${formatCurrency(invoice.taxTotal)}`, 340, y);
  y += 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`TOTAL: ${formatCurrency(invoice.totalAmount)}`, 340, y);

  // VERI*FACTU Footer
  y = Math.max(y + 52, 680);
  doc.setDrawColor(249, 115, 22);
  doc.line(36, y, pageWidth - 36, y);
  y += 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(
    'Factura verificable en la sede electrónica de la AEAT · Sistema VERI*FACTU RD 1007/2023',
    36,
    y,
  );
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Huella SHA-256: ${invoice.verifactuHash}`, 36, y, { maxWidth: pageWidth - 72 });
  y += 12;
  doc.text(`Encadenamiento previo: ${invoice.verifactuPrevHash || 'GENESIS'}`, 36, y, {
    maxWidth: pageWidth - 72,
  });

  doc.save(`${invoice.invoiceNumber}.pdf`);
}

export async function downloadInvoicePdf(invoice: Invoice): Promise<void> {
  if (!isDemoModeActive()) {
    const { accessToken } = getStoredTokens();
    try {
      const res = await fetch(`${API_BASE_URL}/billing/invoices/${invoice.id}/pdf`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (res.ok) {
        const blob = await res.blob();
        triggerBlobDownload(blob, `${invoice.invoiceNumber}.pdf`);
        return;
      }
    } catch {
      // Fallback local
    }
  }
  await buildLocalInvoicePdf(invoice);
}

export async function downloadInvoiceVerifactuXml(invoice: Invoice): Promise<void> {
  if (!isDemoModeActive()) {
    const { accessToken } = getStoredTokens();
    try {
      const res = await fetch(`${API_BASE_URL}/billing/invoices/${invoice.id}/verifactu-xml`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (res.ok) {
        const blob = await res.blob();
        triggerBlobDownload(blob, `verifactu-${invoice.invoiceNumber}.xml`);
        return;
      }
    } catch {
      // Fallback local
    }
  }
  const xml = buildLocalVerifactuXml(invoice);
  triggerBlobDownload(
    new Blob([xml], { type: 'application/xml;charset=utf-8' }),
    `verifactu-${invoice.invoiceNumber}.xml`,
  );
}

export async function downloadSepaRemittanceXml(remittance: SepaRemittance): Promise<void> {
  if (!isDemoModeActive()) {
    const { accessToken } = getStoredTokens();
    try {
      const res = await fetch(`${API_BASE_URL}/billing/sepa-remittances/${remittance.id}/xml`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (res.ok) {
        const blob = await res.blob();
        triggerBlobDownload(blob, `${remittance.remittanceCode}-pain008.xml`);
        return;
      }
    } catch {
      // Fallback local
    }
  }
  const xml = buildLocalSepaPain008Xml(remittance);
  triggerBlobDownload(
    new Blob([xml], { type: 'application/xml;charset=utf-8' }),
    `${remittance.remittanceCode}-pain008.xml`,
  );
}
