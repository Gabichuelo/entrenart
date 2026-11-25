import PDFDocument from 'pdfkit';
import * as XLSX from 'xlsx';

export interface ItssExportEmployee {
  id: string;
  employeeCode: string;
  fullName: string;
  dniNie: string;
  jobTitle: string;
  contractType: string;
  weeklyHours: number;
  totalWorkedMinutes: number;
  entriesCount: number;
}

export interface ItssExportTimeEntry {
  id: string;
  employeeCode: string;
  employeeName: string;
  dniNie: string;
  workDate: string;
  serverTimestamp: string;
  entryType: string;
  method: string;
  venueName: string;
  ipAddress: string;
  prevEntryHash: string;
  integrityHash: string;
}

export interface ItssExportRectification {
  id: string;
  originalEntryId: string;
  employeeName: string;
  requestedTimestamp: string;
  requestedEntryType: string;
  reason: string;
  status: string;
  reviewedAt: string;
  integrityHash: string;
  createdAt: string;
}

export interface ItssExportAuditLog {
  id: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
}

export interface ItssExportReport {
  generatedAt: string;
  companyName: string;
  legalStandard: string;
  filters: {
    employeeId?: string;
    from?: string;
    to?: string;
    venueId?: string;
  };
  agreement: {
    code: string;
    name: string;
    year: number;
    maxAnnualHours: number;
    maxWeeklyHours: number;
  } | null;
  chainVerification: {
    valid: boolean;
    totalChecked: number;
    brokenEntryId?: string;
    reason?: string;
  };
  employees: ItssExportEmployee[];
  timeEntries: ItssExportTimeEntry[];
  rectifications: ItssExportRectification[];
  auditLogs: ItssExportAuditLog[];
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatMinutesAsHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

/**
 * Genera el informe oficial PDF conforme al RDL 8/2019 para Inspección de Trabajo (ITSS).
 */
export async function buildItssPdfBuffer(report: ItssExportReport): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Cabecera oficial ITSS
    doc.rect(36, 36, 523, 62).fill('#0F172A');
    doc
      .fillColor('#F97316')
      .fontSize(15)
      .font('Helvetica-Bold')
      .text(report.companyName, 48, 48);
    doc
      .fillColor('#FFFFFF')
      .fontSize(10)
      .font('Helvetica')
      .text(`INFORME OFICIAL DE REGISTRO HORARIO (${report.legalStandard})`, 48, 68);
    doc
      .fillColor('#CBD5E1')
      .fontSize(8)
      .text(`Generado: ${report.generatedAt.slice(0, 19).replace('T', ' ')} UTC`, 48, 82);

    // Sello de integridad criptográfica
    const sealY = 108;
    doc
      .rect(36, sealY, 523, 44)
      .fill(report.chainVerification.valid ? '#ECFDF5' : '#FEF2F2');
    doc
      .fillColor(report.chainVerification.valid ? '#065F46' : '#991B1B')
      .fontSize(9.5)
      .font('Helvetica-Bold')
      .text(
        report.chainVerification.valid
          ? `SELLO DE INTEGRIDAD SHA-256 VERIFICADO (${report.chainVerification.totalChecked} registros encadenados sin manipulación)`
          : `ALERTA DE INTEGRIDAD EN CADENA SHA-256: ${report.chainVerification.reason ?? 'Revisar registros'}`,
        46,
        sealY + 9,
      );
    doc
      .fillColor('#334155')
      .fontSize(8.5)
      .font('Helvetica')
      .text(
        report.agreement
          ? `Convenio aplicable: ${report.agreement.name} (${report.agreement.year}) · Jornada máx: ${report.agreement.maxWeeklyHours}h/sem (${report.agreement.maxAnnualHours}h/año)`
          : 'Convenio colectivo: Sin convenio activo vinculado',
        46,
        sealY + 25,
      );

    // Resumen por trabajador
    doc.y = sealY + 58;
    doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text('1. Resumen por Trabajador');
    doc.moveDown(0.3);
    doc.fontSize(8.5).font('Helvetica').fillColor('#1E293B');

    if (report.employees.length === 0) {
      doc.text('Sin trabajadores coincidentes con los filtros seleccionados.');
    } else {
      for (const emp of report.employees) {
        doc.text(
          `• [${emp.employeeCode}] ${emp.fullName} (DNI: ${emp.dniNie}) — ${emp.jobTitle} (${emp.weeklyHours}h/sem) | Fichajes: ${emp.entriesCount} | Cómputo neto: ${formatMinutesAsHours(emp.totalWorkedMinutes)}`,
        );
      }
    }

    doc.moveDown(0.7);
    doc
      .fillColor('#0F172A')
      .fontSize(11)
      .font('Helvetica-Bold')
      .text(`2. Registro Horario Íntegro e Inmutable (${report.timeEntries.length} eventos)`);
    doc.moveDown(0.3);
    doc.fontSize(7.5).font('Helvetica').fillColor('#1E293B');

    if (report.timeEntries.length === 0) {
      doc.text('Sin registros horarios en el periodo consultado.');
    } else {
      for (const entry of report.timeEntries.slice(0, 120)) {
        const tsShort = entry.serverTimestamp.slice(0, 19).replace('T', ' ');
        const hashShort = entry.integrityHash.slice(0, 16);
        const prevShort = entry.prevEntryHash ? entry.prevEntryHash.slice(0, 10) : 'GENESIS';
        doc.text(
          `${tsShort} | ${entry.employeeName} | ${entry.entryType} | ${entry.method} | ${entry.venueName || '-'} | Hash:${hashShort}... (Prev:${prevShort})`,
        );
      }
      if (report.timeEntries.length > 120) {
        doc.text(`... (${report.timeEntries.length - 120} registros adicionales incluidos en CSV/XLSX)`);
      }
    }

    doc.moveDown(0.7);
    doc
      .fillColor('#0F172A')
      .fontSize(11)
      .font('Helvetica-Bold')
      .text(`3. Solicitudes de Rectificación Append-Only (${report.rectifications.length})`);
    doc.moveDown(0.3);
    doc.fontSize(7.8).font('Helvetica').fillColor('#1E293B');

    if (report.rectifications.length === 0) {
      doc.text('No constan rectificaciones solicitadas sobre los fichajes del periodo.');
    } else {
      for (const rect of report.rectifications.slice(0, 50)) {
        doc.text(
          `• [${rect.status}] ${rect.employeeName} · Tipo: ${rect.requestedEntryType} (${rect.requestedTimestamp.slice(0, 16).replace('T', ' ')}) · Motivo: ${rect.reason} · Hash: ${rect.integrityHash.slice(0, 14)}...`,
        );
      }
    }

    doc.end();
  });
}

/**
 * Genera exportación CSV con BOM UTF-8 compatible con Excel España y herramientas ITSS.
 */
export function buildItssCsv(report: ItssExportReport): string {
  const headers = [
    'TipoRegistro',
    'ID',
    'CodigoEmpleado',
    'Trabajador',
    'DNI_NIE',
    'FechaTrabajo',
    'TimestampServidorUTC',
    'TipoEvento',
    'Metodo',
    'Sede',
    'IP',
    'EstadoRectificacion',
    'MotivoRectificacion',
    'HashAnteriorSHA256',
    'HashIntegridadSHA256',
  ];

  const rows: string[][] = [headers];

  for (const e of report.timeEntries) {
    rows.push([
      'TIME_ENTRY',
      e.id,
      e.employeeCode,
      e.employeeName,
      e.dniNie,
      e.workDate,
      e.serverTimestamp,
      e.entryType,
      e.method,
      e.venueName,
      e.ipAddress,
      '',
      '',
      e.prevEntryHash,
      e.integrityHash,
    ]);
  }

  for (const r of report.rectifications) {
    rows.push([
      'RECTIFICATION',
      r.id,
      '',
      r.employeeName,
      '',
      r.createdAt.slice(0, 10),
      r.requestedTimestamp,
      r.requestedEntryType,
      'APPEND_ONLY',
      '',
      '',
      r.status,
      r.reason,
      r.originalEntryId,
      r.integrityHash,
    ]);
  }

  const csvBody = rows.map((row) => row.map(escapeCsvCell).join(';')).join('\r\n');
  return `\uFEFF${csvBody}`;
}

/**
 * Genera libro Excel (.xlsx) multi-hoja para Inspección de Trabajo.
 */
export function buildItssXlsxBuffer(report: ItssExportReport): Buffer {
  const workbook = XLSX.utils.book_new();

  const resumenRows = report.employees.map((e) => ({
    Codigo: e.employeeCode,
    Trabajador: e.fullName,
    DNI_NIE: e.dniNie,
    Puesto: e.jobTitle,
    Contrato: e.contractType,
    HorasSemanales: e.weeklyHours,
    TotalFichajes: e.entriesCount,
    MinutosNetosTrabajados: e.totalWorkedMinutes,
    HorasNetasFormateadas: formatMinutesAsHours(e.totalWorkedMinutes),
  }));
  const resumenSheet = XLSX.utils.json_to_sheet(
    resumenRows.length > 0
      ? resumenRows
      : [{ Info: 'Sin trabajadores para los filtros indicados' }],
  );
  XLSX.utils.book_append_sheet(workbook, resumenSheet, 'Resumen');

  const entriesRows = report.timeEntries.map((e) => ({
    ID: e.id,
    CodigoEmpleado: e.employeeCode,
    Trabajador: e.employeeName,
    DNI_NIE: e.dniNie,
    FechaTrabajo: e.workDate,
    TimestampServidorUTC: e.serverTimestamp,
    TipoEvento: e.entryType,
    Metodo: e.method,
    Sede: e.venueName,
    IP: e.ipAddress,
    HashAnteriorSHA256: e.prevEntryHash,
    HashIntegridadSHA256: e.integrityHash,
  }));
  const entriesSheet = XLSX.utils.json_to_sheet(
    entriesRows.length > 0 ? entriesRows : [{ Info: 'Sin fichajes en el periodo' }],
  );
  XLSX.utils.book_append_sheet(workbook, entriesSheet, 'Fichajes_Inmutables');

  const rectRows = report.rectifications.map((r) => ({
    ID: r.id,
    FichajeOriginalID: r.originalEntryId,
    Trabajador: r.employeeName,
    HoraSolicitada: r.requestedTimestamp,
    TipoEvento: r.requestedEntryType,
    Motivo: r.reason,
    Estado: r.status,
    FechaRevision: r.reviewedAt,
    HashIntegridadSHA256: r.integrityHash,
    FechaSolicitud: r.createdAt,
  }));
  const rectSheet = XLSX.utils.json_to_sheet(
    rectRows.length > 0 ? rectRows : [{ Info: 'Sin rectificaciones en el periodo' }],
  );
  XLSX.utils.book_append_sheet(workbook, rectSheet, 'Rectificaciones');

  const auditRows = report.auditLogs.map((a) => ({
    ID: a.id,
    RolActor: a.actorRole,
    Accion: a.action,
    Entidad: a.entityType,
    EntidadID: a.entityId,
    FechaUTC: a.createdAt,
  }));
  const auditSheet = XLSX.utils.json_to_sheet(
    auditRows.length > 0 ? auditRows : [{ Info: 'Sin eventos de auditoría en el periodo' }],
  );
  XLSX.utils.book_append_sheet(workbook, auditSheet, 'Auditoria');

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return Buffer.from(buffer);
}
