import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';

export interface ExportColumn<T> {
  header: string;
  accessor: (row: T) => string | number | boolean | null | undefined;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportRowsToXlsx<T>(
  filename: string,
  sheetName: string,
  columns: ExportColumn<T>[],
  rows: T[],
): void {
  const data = rows.map((row) => {
    const obj: Record<string, string | number> = {};
    for (const col of columns) {
      const val = col.accessor(row);
      obj[col.header] =
        val === null || val === undefined
          ? ''
          : typeof val === 'boolean'
            ? val
              ? 'Sí'
              : 'No'
            : val;
    }
    return obj;
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  triggerDownload(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`,
  );
}

export function exportRowsToCsv<T>(
  filename: string,
  columns: ExportColumn<T>[],
  rows: T[],
): void {
  const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const headers = columns.map((c) => c.header);
  const body = rows.map((row) =>
    columns.map((c) => {
      const val = c.accessor(row);
      if (val === null || val === undefined) return '';
      if (typeof val === 'boolean') return val ? 'Sí' : 'No';
      return val;
    }),
  );
  const csv =
    '\uFEFF' + [headers, ...body].map((r) => r.map(escape).join(';')).join('\r\n');
  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    filename.endsWith('.csv') ? filename : `${filename}.csv`,
  );
}

export function exportRowsToPdf<T>(
  filename: string,
  title: string,
  subtitle: string,
  columns: ExportColumn<T>[],
  rows: T[],
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 40;

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 72, 'F');
  doc.setTextColor(249, 115, 22);
  doc.setFontSize(14);
  doc.text(`ENTRENAR-T | ${title}`, 36, 32);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9);
  doc.text(`${subtitle} · Generado: ${new Date().toLocaleString('es-ES')}`, 36, 52);

  y = 96;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(columns.map((c) => c.header).join('  |  '), 36, y, {
    maxWidth: pageWidth - 72,
  });
  y += 10;
  doc.setDrawColor(203, 213, 225);
  doc.line(36, y, pageWidth - 36, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  for (const row of rows) {
    if (y > 540) {
      doc.addPage();
      y = 40;
    }
    const line = columns
      .map((c) => {
        const val = c.accessor(row);
        if (val === null || val === undefined) return '-';
        if (typeof val === 'boolean') return val ? 'Sí' : 'No';
        return String(val);
      })
      .join('  |  ');
    doc.text(line, 36, y, { maxWidth: pageWidth - 72 });
    y += 15;
  }

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
