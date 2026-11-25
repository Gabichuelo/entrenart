import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  exportRowsToCsv,
  exportRowsToPdf,
  exportRowsToXlsx,
  type ExportColumn,
} from '@/lib/tableExport';

interface ExportButtonsProps<T> {
  filename: string;
  sheetName: string;
  title: string;
  subtitle?: string;
  columns: ExportColumn<T>[];
  rows: T[];
  disabled?: boolean;
}

export function ExportButtons<T>({
  filename,
  sheetName,
  title,
  subtitle = 'ENTRENAR-T Gestión Deportiva S.L.',
  columns,
  rows,
  disabled = false,
}: ExportButtonsProps<T>) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || rows.length === 0}
        onClick={() => exportRowsToXlsx(filename, sheetName, columns, rows)}
        className="h-8 gap-1 px-2.5 text-xs"
      >
        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
        Excel (.xlsx)
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || rows.length === 0}
        onClick={() => exportRowsToCsv(filename, columns, rows)}
        className="h-8 gap-1 px-2.5 text-xs"
      >
        <Download className="h-3.5 w-3.5 text-sky-600" />
        CSV
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || rows.length === 0}
        onClick={() => exportRowsToPdf(filename, title, subtitle, columns, rows)}
        className="h-8 gap-1 px-2.5 text-xs"
      >
        <FileText className="h-3.5 w-3.5 text-rose-600" />
        PDF
      </Button>
    </div>
  );
}
