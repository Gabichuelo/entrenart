import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

export interface InvoicePdfPayload {
  invoiceNumber: string;
  invoiceType: string;
  status: string;
  issueDate: Date | string;
  dueDate?: Date | string | null;
  issuerName: string;
  issuerNif: string;
  issuerAddress: string;
  recipientName: string;
  recipientNif?: string | null;
  recipientAddress?: string | null;
  subtotal: number | string;
  taxTotal: number | string;
  totalAmount: number | string;
  currency?: string;
  notes?: string | null;
  verifactuPrevHash?: string | null;
  verifactuHash: string;
  verifactuTimestamp: Date | string;
  verifactuQrPayload: string;
  lines: Array<{
    description: string;
    quantity: number | string;
    unitPrice: number | string;
    discountPercent: number | string;
    taxRate: number | string;
    subtotal: number | string;
    taxAmount: number | string;
    totalAmount: number | string;
  }>;
}

function formatDate(d: Date | string | null | undefined): string {
  if (!d) return '-';
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return '-';
  return dt.toISOString().slice(0, 10);
}

/**
 * Genera el PDF fiscal de factura/presupuesto con QR tributario VERI*FACTU y huella SHA-256.
 */
export async function buildInvoicePdfBuffer(invoice: InvoicePdfPayload): Promise<Buffer> {
  const qrBuffer = await QRCode.toBuffer(invoice.verifactuQrPayload, {
    width: 150,
    margin: 1,
  });

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Cabecera corporativa
    doc.rect(40, 38, 515, 62).fill('#0F172A');
    doc
      .fillColor('#F97316')
      .fontSize(17)
      .font('Helvetica-Bold')
      .text(invoice.issuerName, 54, 48);
    doc
      .fillColor('#E2E8F0')
      .fontSize(9)
      .font('Helvetica')
      .text(`NIF: ${invoice.issuerNif} · ${invoice.issuerAddress}`, 54, 70);
    doc
      .fillColor('#FFFFFF')
      .fontSize(11)
      .font('Helvetica-Bold')
      .text(`${invoice.invoiceType} · ${invoice.invoiceNumber}`, 360, 50, {
        width: 182,
        align: 'right',
      });
    doc
      .fillColor('#94A3B8')
      .fontSize(8.5)
      .font('Helvetica')
      .text(`Fecha expedición: ${formatDate(invoice.issueDate)}`, 360, 68, {
        width: 182,
        align: 'right',
      });

    // Bloque Receptor + QR VERI*FACTU
    const isQuote = invoice.invoiceType === 'PRESUPUESTO';
    if (!isQuote) {
      doc.image(qrBuffer, 456, 114, { width: 92, height: 92 });
      doc
        .fillColor('#334155')
        .fontSize(7)
        .font('Helvetica-Bold')
        .text('QR Tributario AEAT', 452, 208, { width: 100, align: 'center' });
    }

    doc.fillColor('#0F172A').fontSize(10.5).font('Helvetica-Bold').text('Datos del Destinatario', 40, 118);
    doc.fontSize(9.5).font('Helvetica').fillColor('#1E293B');
    doc.text(invoice.recipientName, 40, 136);
    if (invoice.recipientNif) {
      doc.text(`NIF/CIF: ${invoice.recipientNif}`);
    }
    if (invoice.recipientAddress) {
      doc.text(invoice.recipientAddress, { width: 390 });
    }
    if (invoice.dueDate) {
      doc.text(`Vencimiento: ${formatDate(invoice.dueDate)}`);
    }

    // Tabla de conceptos
    let y = 230;
    doc.rect(40, y, 515, 22).fill('#F1F5F9');
    doc.fillColor('#0F172A').fontSize(8.5).font('Helvetica-Bold');
    doc.text('Concepto', 48, y + 7, { width: 220 });
    doc.text('Cant.', 272, y + 7, { width: 40, align: 'right' });
    doc.text('Precio', 316, y + 7, { width: 55, align: 'right' });
    doc.text('Dto%', 375, y + 7, { width: 35, align: 'right' });
    doc.text('IVA%', 414, y + 7, { width: 35, align: 'right' });
    doc.text('Base', 453, y + 7, { width: 45, align: 'right' });
    doc.text('Total', 502, y + 7, { width: 47, align: 'right' });

    y += 28;
    doc.font('Helvetica').fontSize(8.5).fillColor('#1E293B');
    for (const line of invoice.lines) {
      doc.text(line.description, 48, y, { width: 220 });
      doc.text(Number(line.quantity).toFixed(2), 272, y, { width: 40, align: 'right' });
      doc.text(`${Number(line.unitPrice).toFixed(2)}`, 316, y, { width: 55, align: 'right' });
      doc.text(`${Number(line.discountPercent).toFixed(0)}%`, 375, y, { width: 35, align: 'right' });
      doc.text(`${Number(line.taxRate).toFixed(0)}%`, 414, y, { width: 35, align: 'right' });
      doc.text(`${Number(line.subtotal).toFixed(2)}`, 453, y, { width: 45, align: 'right' });
      doc.text(`${Number(line.totalAmount).toFixed(2)}`, 502, y, { width: 47, align: 'right' });
      y += 20;
    }

    // Totales
    y = Math.max(y + 14, 420);
    doc.moveTo(350, y).lineTo(555, y).strokeColor('#CBD5E1').stroke();
    y += 8;
    doc.fontSize(9.5).font('Helvetica').fillColor('#334155');
    doc.text('Base Imponible:', 350, y, { width: 110 });
    doc.text(`${Number(invoice.subtotal).toFixed(2)} ${invoice.currency ?? 'EUR'}`, 465, y, {
      width: 90,
      align: 'right',
    });
    y += 16;
    doc.text('Cuota IVA:', 350, y, { width: 110 });
    doc.text(`${Number(invoice.taxTotal).toFixed(2)} ${invoice.currency ?? 'EUR'}`, 465, y, {
      width: 90,
      align: 'right',
    });
    y += 18;
    doc.fontSize(12).font('Helvetica-Bold').fillColor('#0F172A');
    doc.text('TOTAL:', 350, y, { width: 110 });
    doc.text(`${Number(invoice.totalAmount).toFixed(2)} ${invoice.currency ?? 'EUR'}`, 465, y, {
      width: 90,
      align: 'right',
    });

    if (invoice.notes) {
      y += 32;
      doc.fontSize(8.5).font('Helvetica').fillColor('#475569').text(`Notas: ${invoice.notes}`, 40, y, {
        width: 515,
      });
    }

    // Pie verificable VERI*FACTU
    const footerY = 695;
    doc.rect(40, footerY, 515, 72).fill('#F8FAFC');
    doc
      .fillColor('#0F172A')
      .fontSize(8.5)
      .font('Helvetica-Bold')
      .text(
        isQuote
          ? 'Documento informativo de Presupuesto — Sin validez fiscal hasta conversión a factura'
          : 'Factura verificable en la sede electrónica de la AEAT · Sistema VERI*FACTU RD 1007/2023',
        50,
        footerY + 10,
      );
    doc
      .fillColor('#475569')
      .fontSize(7.5)
      .font('Helvetica')
      .text(`Huella SHA-256: ${invoice.verifactuHash}`, 50, footerY + 26, { width: 495 });
    doc.text(
      `Huella Anterior: ${invoice.verifactuPrevHash ?? 'GENESIS (Primer registro)'} | Timestamp: ${
        invoice.verifactuTimestamp instanceof Date
          ? invoice.verifactuTimestamp.toISOString()
          : invoice.verifactuTimestamp
      }`,
      50,
      footerY + 40,
      { width: 495 },
    );

    doc.end();
  });
}
