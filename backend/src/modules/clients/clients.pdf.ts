import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

export interface ClientPdfPayload {
  id: string;
  clientType: string;
  firstName: string;
  lastName: string;
  dniNie: string | null;
  birthDate: Date | string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  postalCode: string | null;
  qrAccessToken: string;
  guardian?: {
    firstName: string;
    lastName: string;
    dniNie: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  guardianRelationship?: string | null;
  institutionName?: string | null;
  institutionCif?: string | null;
  contactPersonName?: string | null;
  medicalInfoProtected?: string | null;
  medicalConsentSignedAt?: Date | string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  iban?: string | null;
  sepaMandateRef?: string | null;
  sepaMandateSignedAt?: Date | string | null;
  memberships?: Array<{
    status: string;
    remainingSessions: number | null;
    startDate: Date | string;
    endDate: Date | string | null;
    plan: {
      name: string;
      type: string;
    };
  }>;
  latestSignature?: {
    signatureDataUrl: string | null;
    signedByName: string | null;
    signedAt: Date | string | null;
  } | null;
}

function formatDateEs(val: Date | string | null | undefined): string {
  if (!val) return '-';
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toISOString().slice(0, 10);
}

function decodeBase64Image(dataUrl: string | null | undefined): Buffer | null {
  if (!dataUrl) return null;
  const match = /^data:image\/(png|jpeg|jpg);base64,(.+)$/i.exec(dataUrl.trim());
  if (!match?.[2]) return null;
  return Buffer.from(match[2], 'base64');
}

/**
 * Genera el PDF imprimible de ficha del cliente con QR de acceso, bloques RGPD/Tutor/SEPA
 * y firma digital incrustada (si existe) o recuadro para firma manuscrita.
 */
export async function buildClientProfilePdfBuffer(client: ClientPdfPayload): Promise<Buffer> {
  const qrBuffer = await QRCode.toBuffer(client.qrAccessToken, {
    width: 140,
    margin: 1,
  });

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Cabecera corporativa ENTRENAR-T
    doc
      .rect(42, 40, 511, 56)
      .fill('#0F172A');
    doc
      .fillColor('#F97316')
      .fontSize(18)
      .font('Helvetica-Bold')
      .text('ENTRENAR-T', 56, 52);
    doc
      .fillColor('#FFFFFF')
      .fontSize(10)
      .font('Helvetica')
      .text('ERP Deportivo Integral | Ficha Oficial de Cliente y Consentimientos', 56, 74);

    // QR de acceso en esquina superior derecha
    doc.image(qrBuffer, 466, 108, { width: 84, height: 84 });
    doc
      .fillColor('#334155')
      .fontSize(8)
      .font('Helvetica-Bold')
      .text(client.qrAccessToken, 462, 195, { width: 92, align: 'center' });

    // Datos personales
    doc.fillColor('#0F172A').fontSize(13).font('Helvetica-Bold').text('1. Datos del Titular', 42, 110);
    doc.moveDown(0.3);
    doc.fontSize(10).font('Helvetica').fillColor('#1E293B');

    const lines: Array<[string, string]> = [
      ['Nombre completo', `${client.firstName} ${client.lastName}`],
      ['Tipo de ficha', client.clientType],
      ['DNI / NIE', client.dniNie ?? '-'],
      ['Fecha nacimiento', formatDateEs(client.birthDate)],
      ['Email', client.email ?? '-'],
      ['Teléfono', client.phone ?? '-'],
      [
        'Dirección',
        [client.address, client.postalCode, client.city].filter(Boolean).join(', ') || '-',
      ],
    ];

    for (const [label, value] of lines) {
      doc.font('Helvetica-Bold').text(`${label}: `, 42, doc.y, { continued: true, width: 405 });
      doc.font('Helvetica').text(value);
    }

    doc.y = Math.max(doc.y + 12, 220);

    // Tutor Legal (menores)
    if (client.guardian || client.clientType === 'MINOR') {
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#0F172A').text('2. Representación Legal / Tutor');
      doc.fontSize(10).font('Helvetica').fillColor('#1E293B');
      if (client.guardian) {
        doc.text(
          `Tutor: ${client.guardian.firstName} ${client.guardian.lastName} (${client.guardianRelationship ?? 'Tutor legal'}) | DNI: ${client.guardian.dniNie ?? '-'} | Tel: ${client.guardian.phone ?? '-'} | Email: ${client.guardian.email ?? '-'}`,
        );
      } else {
        doc.text('Menor pendiente de vincular ficha de tutor legal.');
      }
      doc.moveDown(0.6);
    }

    // Entidad / Institución
    if (client.institutionName || client.institutionCif || client.clientType === 'INSTITUTION') {
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#0F172A').text('Entidad / Institución');
      doc.fontSize(10).font('Helvetica').fillColor('#1E293B');
      doc.text(
        `Razón Social: ${client.institutionName ?? '-'} | CIF: ${client.institutionCif ?? '-'} | Contacto: ${client.contactPersonName ?? '-'}`,
      );
      doc.moveDown(0.6);
    }

    // Información médica RGPD Art. 9
    doc
      .fontSize(12)
      .font('Helvetica-Bold')
      .fillColor('#0F172A')
      .text('Protección de Datos y Salud (RGPD Art. 9)');
    doc.fontSize(9.5).font('Helvetica').fillColor('#334155');
    doc.text(
      client.medicalInfoProtected
        ? `Indicaciones médicas protegidas: ${client.medicalInfoProtected} (Consentimiento: ${formatDateEs(client.medicalConsentSignedAt)})`
        : 'Sin indicaciones médicas especiales registradas.',
    );
    if (client.emergencyContactName || client.emergencyContactPhone) {
      doc.text(
        `Contacto de emergencia: ${client.emergencyContactName ?? '-'} (${client.emergencyContactPhone ?? '-'})`,
      );
    }
    doc.moveDown(0.6);

    // Domiciliación SEPA
    if (client.iban || client.sepaMandateRef) {
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#0F172A').text('Mandato SEPA');
      doc.fontSize(9.5).font('Helvetica').fillColor('#1E293B');
      doc.text(
        `IBAN: ${client.iban ?? '-'} | Referencia Mandato: ${client.sepaMandateRef ?? '-'} | Fecha firma: ${formatDateEs(client.sepaMandateSignedAt)}`,
      );
      doc.moveDown(0.6);
    }

    // Membresías / Bonos
    if (client.memberships && client.memberships.length > 0) {
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#0F172A').text('Cuotas y Bonos Activos');
      doc.fontSize(9.5).font('Helvetica').fillColor('#1E293B');
      for (const m of client.memberships.slice(0, 5)) {
        const sessionsText =
          m.remainingSessions !== null ? ` | Sesiones restantes: ${m.remainingSessions}` : '';
        doc.text(
          `• ${m.plan.name} [${m.status}] — Desde ${formatDateEs(m.startDate)} hasta ${formatDateEs(m.endDate)}${sessionsText}`,
        );
      }
      doc.moveDown(0.8);
    }

    // Bloque de firma digital o manuscrita
    const sigBoxY = Math.min(Math.max(doc.y + 8, 570), 670);
    doc
      .rect(42, sigBoxY, 511, 110)
      .strokeColor('#CBD5E1')
      .lineWidth(1)
      .stroke();

    doc
      .fillColor('#0F172A')
      .fontSize(10)
      .font('Helvetica-Bold')
      .text('Firma del Titular o Representante Legal (Aceptación RGPD y Normativa ENTRENAR-T)', 54, sigBoxY + 10);

    const signatureBuf = decodeBase64Image(client.latestSignature?.signatureDataUrl);
    if (signatureBuf) {
      try {
        doc.image(signatureBuf, 56, sigBoxY + 28, { fit: [200, 56] });
      } catch {
        doc.fontSize(9).font('Helvetica').text('[Firma digital registrada]', 56, sigBoxY + 46);
      }
      doc
        .fontSize(8.5)
        .font('Helvetica')
        .fillColor('#475569')
        .text(
          `Firmado digitalmente por: ${client.latestSignature?.signedByName ?? `${client.firstName} ${client.lastName}`} | Fecha: ${formatDateEs(client.latestSignature?.signedAt)}`,
          54,
          sigBoxY + 90,
        );
    } else {
      doc
        .fontSize(8.5)
        .font('Helvetica')
        .fillColor('#64748B')
        .text('Firma manuscrita: _____________________________________   Fecha: ____/____/______', 54, sigBoxY + 76);
    }

    doc.end();
  });
}
