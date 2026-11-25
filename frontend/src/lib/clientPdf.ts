import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { getStoredTokens, isDemoModeActive } from '@/lib/api';
import type { ClientProfile } from '@/types/erp';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1'
).replace(/\/+$/, '');

async function buildClientPdfLocally(client: ClientProfile): Promise<void> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 48;

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setTextColor(249, 115, 22);
  doc.setFontSize(18);
  doc.text('ENTRENAR-T', 40, 38);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.text('Ficha Oficial de Cliente, Consentimientos RGPD y Acceso QR', 40, 58);

  y = 112;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(14);
  doc.text(`${client.firstName} ${client.lastName}`, 40, y);

  // QR on top right
  try {
    const qrDataUrl = await QRCode.toDataURL(client.qrAccessToken, { width: 140, margin: 1 });
    doc.addImage(qrDataUrl, 'PNG', pageWidth - 135, 96, 95, 95);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(client.qrAccessToken, pageWidth - 135, 198);
  } catch {
    // Ignore QR render errors
  }

  y += 22;
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  const rows: Array<[string, string]> = [
    ['Tipo de ficha', client.clientType],
    ['DNI / NIE / CIF', client.dniNie || client.institutionCif || 'No aportado'],
    ['Fecha de nacimiento', client.birthDate ? String(client.birthDate).slice(0, 10) : 'No indicada'],
    ['Email', client.email || 'No indicado'],
    ['Teléfono', client.phone || 'No indicado'],
    ['Dirección', [client.address, client.postalCode, client.city].filter(Boolean).join(', ') || 'No indicada'],
  ];

  for (const [label, value] of rows) {
    doc.setFont('helvetica', 'bold');
    doc.text(`${label}:`, 40, y);
    doc.setFont('helvetica', 'normal');
    doc.text(value, 160, y, { maxWidth: 280 });
    y += 18;
  }

  if (client.guardian) {
    y += 8;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Tutor Legal Vinculado (Menor):', 40, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(
      `${client.guardian.firstName} ${client.guardian.lastName} · DNI: ${client.guardian.dniNie || '-'} · Tel: ${client.guardian.phone || '-'}`,
      40,
      y,
      { maxWidth: pageWidth - 80 },
    );
    y += 20;
  }

  if (client.institutionName) {
    y += 8;
    doc.setFont('helvetica', 'bold');
    doc.text('Entidad / Institución:', 40, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.text(
      `${client.institutionName} (CIF: ${client.institutionCif || '-'}) · Contacto: ${client.contactPersonName || '-'}`,
      40,
      y,
      { maxWidth: pageWidth - 80 },
    );
    y += 20;
  }

  y += 10;
  doc.setDrawColor(226, 232, 240);
  doc.line(40, y, pageWidth - 40, y);
  y += 20;

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Protección de Datos y Consentimiento Médico RGPD (Art. 9)', 40, y);
  y += 15;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'ENTRENAR-T Gestión Deportiva S.L. trata sus datos para la gestión deportiva, control de acceso, seguridad en la actividad y facturación conforme al RGPD (UE) 2016/679 y LOPDGDD 3/2018.',
    40,
    y,
    { maxWidth: pageWidth - 80 },
  );
  y += 32;

  if (client.medicalInfoProtected) {
    doc.setFont('helvetica', 'bold');
    doc.text('Observaciones médicas protegidas:', 40, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.text(client.medicalInfoProtected, 40, y, { maxWidth: pageWidth - 80 });
    y += 28;
  }

  if (client.iban || client.sepaMandateRef) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Domiciliación Bancaria / Mandato SEPA:', 40, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(
      `IBAN: ${client.iban || 'Pendiente'} · Ref. Mandato: ${client.sepaMandateRef || 'Pendiente'}`,
      40,
      y,
    );
    y += 24;
  }

  // Signature block
  y = Math.max(y + 12, 560);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Firma del titular / tutor legal:', 40, y);
  y += 10;

  const signedDoc = client.documents?.find((d) => Boolean(d.signatureDataUrl));
  if (signedDoc?.signatureDataUrl) {
    try {
      doc.addImage(signedDoc.signatureDataUrl, 'PNG', 40, y, 210, 80);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(
        `Firmado digitalmente por ${signedDoc.signedByName || client.firstName} el ${(signedDoc.signedAt || signedDoc.createdAt).slice(0, 10)}`,
        40,
        y + 94,
      );
    } catch {
      doc.rect(40, y, 220, 80);
    }
  } else {
    doc.rect(40, y, 220, 80);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('Espacio para firma manuscrita y fecha en recepción', 48, y + 70);
  }

  doc.save(`ficha-${client.firstName.toLowerCase()}-${client.lastName.toLowerCase()}.pdf`);
}

export async function downloadClientProfilePdf(client: ClientProfile): Promise<void> {
  if (!isDemoModeActive()) {
    const { accessToken } = getStoredTokens();
    try {
      const response = await fetch(`${API_BASE_URL}/clients/${client.id}/pdf`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (response.ok) {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ficha-${client.firstName.toLowerCase()}-${client.lastName.toLowerCase()}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        return;
      }
    } catch {
      // Fallback to local jsPDF generator when API is unavailable
    }
  }

  await buildClientPdfLocally(client);
}
