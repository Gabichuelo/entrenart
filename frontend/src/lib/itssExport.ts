import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { TIME_ENTRY_TYPE_LABELS } from '@/data/demoSeed';
import { getStoredTokens, isDemoModeActive } from '@/lib/api';
import { formatLocalDateTime } from '@/lib/utils';
import type { ItssInspectionRecords } from '@/types/erp';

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

function buildLocalPdf(records: ItssInspectionRecords, agreementName: string): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 44;

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setTextColor(249, 115, 22);
  doc.setFontSize(16);
  doc.text('ENTRENAR-T | REGISTRO HORARIO INMUTABLE ITSS', 36, 36);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9.5);
  doc.text(
    'Informe Oficial conforme a RDL 8/2019 · Conservación Legal 4 Años · Cadena Criptográfica SHA-256',
    36,
    56,
  );
  doc.text(`Generado: ${new Date().toLocaleString('es-ES')}`, 36, 70);

  y = 108;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Empresa: ENTRENAR-T Gestión Deportiva S.L. (CIF: B44000000)', 36, y);
  y += 15;
  doc.setFont('helvetica', 'normal');
  doc.text(`Convenio Colectivo: ${agreementName}`, 36, y, { maxWidth: pageWidth - 72 });
  y += 18;
  doc.text(
    `Verificación Cadena SHA-256: ${records.chainVerification.valid ? 'ÍNTEGRA' : 'ALERTA'} (${records.chainVerification.totalChecked} registros) · Total Horas: ${records.totals.totalWorkedHours.toFixed(2)}h · Rectificaciones Pendientes: ${records.totals.pendingRectifications}`,
    36,
    y,
    { maxWidth: pageWidth - 72 },
  );
  y += 22;

  doc.setDrawColor(203, 213, 225);
  doc.line(36, y, pageWidth - 36, y);
  y += 18;

  doc.setFont('helvetica', 'bold');
  doc.text('Resumen de Plantilla', 36, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  for (const emp of records.employees) {
    const empName = emp.user ? `${emp.user.firstName} ${emp.user.lastName}` : emp.fullName || '';
    doc.text(
      `• ${emp.employeeCode} — ${empName} (${emp.dniNie}) · ${emp.jobTitle} · ${emp.weeklyHours}h/sem`,
      40,
      y,
      { maxWidth: pageWidth - 80 },
    );
    y += 14;
  }

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Registro Íntegro de Fichajes (Inmutable)', 36, y);
  y += 16;
  doc.setFontSize(8);

  for (const entry of records.timeEntries.slice(0, 35)) {
    if (y > 760) {
      doc.addPage();
      y = 44;
    }
    const empName = entry.employee
      ? `${entry.employee.employeeCode} ${entry.employee.user.firstName}`
      : entry.employeeId;
    const line = `${entry.workDate} | ${new Date(entry.serverTimestamp).toLocaleTimeString('es-ES')} | ${empName} | ${TIME_ENTRY_TYPE_LABELS[entry.entryType]} | ${entry.venue?.name || 'Sede N/D'} | Hash:${entry.integrityHash.slice(0, 12)}...`;
    doc.setFont('helvetica', 'normal');
    doc.text(line, 36, y, { maxWidth: pageWidth - 72 });
    y += 13;
  }

  if (records.rectifications.length > 0) {
    if (y > 720) {
      doc.addPage();
      y = 44;
    }
    y += 12;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Solicitudes de Rectificación (Append-Only)', 36, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    for (const r of records.rectifications) {
      doc.text(
        `• [${r.status}] ${formatLocalDateTime(r.requestedTimestamp)} | ${r.reason} | Hash:${r.integrityHash.slice(0, 12)}...`,
        36,
        y,
        { maxWidth: pageWidth - 72 },
      );
      y += 14;
    }
  }

  doc.save(`inspeccion-itss-entrenar-t-${new Date().toISOString().slice(0, 10)}.pdf`);
}

function buildLocalCsv(records: ItssInspectionRecords): void {
  const headers = [
    'ID_Fichaje',
    'Fecha',
    'Hora_Servidor_ISO',
    'Codigo_Empleado',
    'Trabajador',
    'Tipo_Evento',
    'Metodo',
    'Sede',
    'Hash_Integridad',
    'Hash_Anterior',
    'Notas',
  ];
  const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = records.timeEntries.map((e) => [
    e.id,
    e.workDate,
    e.serverTimestamp,
    e.employee?.employeeCode || '',
    e.employee ? `${e.employee.user.firstName} ${e.employee.user.lastName}` : e.employeeId,
    TIME_ENTRY_TYPE_LABELS[e.entryType] || e.entryType,
    e.method,
    e.venue?.name || '',
    e.integrityHash,
    e.prevEntryHash || 'GENESIS',
    e.notes || '',
  ]);
  const csv = '\uFEFF' + [headers, ...rows].map((row) => row.map(escape).join(';')).join('\r\n');
  triggerBlobDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    `inspeccion-itss-entrenar-t-${new Date().toISOString().slice(0, 10)}.csv`,
  );
}

function buildLocalXlsx(records: ItssInspectionRecords, agreementName: string): void {
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    { Campo: 'Empresa', Valor: 'ENTRENAR-T Gestión Deportiva S.L. (B44000000)' },
    { Campo: 'Normativa', Valor: 'RDL 8/2019 — Registro Horario Inmutable' },
    { Campo: 'Convenio Colectivo', Valor: agreementName },
    { Campo: 'Cadena SHA-256', Valor: records.chainVerification.valid ? 'ÍNTEGRA' : 'CON INCIDENCIAS' },
    { Campo: 'Total Registros', Valor: records.totals.totalEntries },
    { Campo: 'Total Horas Trabajadas', Valor: Number(records.totals.totalWorkedHours.toFixed(2)) },
    { Campo: 'Rectificaciones Pendientes', Valor: records.totals.pendingRectifications },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Resumen');

  const entriesRows = records.timeEntries.map((e) => ({
    ID: e.id,
    Fecha: e.workDate,
    Timestamp_Servidor: e.serverTimestamp,
    Empleado: e.employee ? `${e.employee.employeeCode} - ${e.employee.user.firstName} ${e.employee.user.lastName}` : e.employeeId,
    Evento: TIME_ENTRY_TYPE_LABELS[e.entryType] || e.entryType,
    Metodo: e.method,
    Sede: e.venue?.name || '',
    Hash_SHA256: e.integrityHash,
    Hash_Previo: e.prevEntryHash || 'GENESIS',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(entriesRows), 'Fichajes_Inmutables');

  const rectRows = records.rectifications.map((r) => ({
    ID: r.id,
    Fichaje_Original: r.originalEntryId,
    Fecha_Solicitada: r.requestedTimestamp,
    Tipo_Solicitado: r.requestedEntryType,
    Motivo: r.reason,
    Estado: r.status,
    Hash_SHA256: r.integrityHash,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rectRows), 'Rectificaciones');

  const auditRows = records.auditLogs.map((a) => ({
    ID: a.id,
    Fecha: a.createdAt,
    Rol: a.actorRole || '',
    Accion: a.action,
    Entidad: a.entityType,
    Entidad_ID: a.entityId,
    IP: a.ipAddress || '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(auditRows), 'Auditoria');

  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  triggerBlobDownload(
    new Blob([arrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `inspeccion-itss-entrenar-t-${new Date().toISOString().slice(0, 10)}.xlsx`,
  );
}

export async function downloadItssExport(
  format: 'pdf' | 'csv' | 'xlsx',
  records: ItssInspectionRecords,
  agreementName: string,
  filters?: { employeeId?: string; from?: string; to?: string },
): Promise<void> {
  if (!isDemoModeActive()) {
    const { accessToken } = getStoredTokens();
    const qs = new URLSearchParams({ format });
    if (filters?.employeeId && filters.employeeId !== 'ALL') {
      qs.set('employeeId', filters.employeeId);
    }
    if (filters?.from) qs.set('from', filters.from);
    if (filters?.to) qs.set('to', filters.to);

    try {
      const response = await fetch(`${API_BASE_URL}/hr/inspection/export?${qs.toString()}`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (response.ok) {
        const blob = await response.blob();
        triggerBlobDownload(
          blob,
          `inspeccion-itss-entrenar-t-${new Date().toISOString().slice(0, 10)}.${format}`,
        );
        return;
      }
    } catch {
      // Fallback to local export
    }
  }

  if (format === 'pdf') {
    buildLocalPdf(records, agreementName);
  } else if (format === 'csv') {
    buildLocalCsv(records);
  } else {
    buildLocalXlsx(records, agreementName);
  }
}
