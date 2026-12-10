import * as React from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { TIME_ENTRY_TYPE_LABELS } from '@/data/demoSeed';
import { apiClient } from '@/lib/api';
import { downloadItssExport } from '@/lib/itssExport';
import { cn, formatLocalDateTime } from '@/lib/utils';
import type {
  InspectionSummary,
  ItssInspectionRecords,
  Venue,
} from '@/types/erp';

export function InspectionItssPage() {
  const [summary, setSummary] = React.useState<InspectionSummary | null>(null);
  const [records, setRecords] = React.useState<ItssInspectionRecords | null>(null);
  const [venues, setVenues] = React.useState<Venue[]>([]);
  const [activeTab, setActiveTab] = React.useState<'registros' | 'auditoria'>('registros');

  const [filterEmployeeId, setFilterEmployeeId] = React.useState('ALL');
  const [filterVenueId, setFilterVenueId] = React.useState('ALL');
  const [filterFrom, setFilterFrom] = React.useState('');
  const [filterTo, setFilterTo] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [exporting, setExporting] = React.useState<string | null>(null);

  const loadInspection = React.useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, recRes, catRes] = await Promise.all([
        apiClient.getInspectionSummary(),
        apiClient.getInspectionRecords({
          employeeId: filterEmployeeId,
          venueId: filterVenueId,
          from: filterFrom || undefined,
          to: filterTo || undefined,
        }),
        apiClient.getCatalog().catch(() => ({ venues: [], services: [], demoMode: true })),
      ]);
      setSummary(sumRes.summary);
      setRecords(recRes);
      setVenues(catRes.venues);
    } finally {
      setLoading(false);
    }
  }, [filterEmployeeId, filterVenueId, filterFrom, filterTo]);

  React.useEffect(() => {
    void loadInspection();
  }, [loadInspection]);

  const handleExport = async (format: 'pdf' | 'csv' | 'xlsx') => {
    if (!records) return;
    setExporting(format);
    try {
      await downloadItssExport(
        format,
        records,
        summary?.collectiveAgreement || 'Convenio Estatal Instalaciones Deportivas 2026',
        {
          employeeId: filterEmployeeId,
          from: filterFrom || undefined,
          to: filterTo || undefined,
        },
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Inspección Laboral (ITSS) — Solo Lectura
            </h1>
            <Badge variant="warning" className="gap-1 border-amber-300 bg-amber-50 text-amber-900">
              <Lock className="h-3 w-3" />
              Acceso Auditado RDL 8/2019
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Registro diario de jornada inmutable, trazas de rectificación append-only y exportación
            oficial verificable.
          </p>
        </div>

        {/* Botones de Exportación Inmediata */}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!records || exporting !== null}
            onClick={() => void handleExport('pdf')}
            className="gap-1.5"
          >
            <FileText className="h-4 w-4 text-rose-600" />
            {exporting === 'pdf' ? 'Generando...' : 'PDF Oficial'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!records || exporting !== null}
            onClick={() => void handleExport('xlsx')}
            className="gap-1.5"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            {exporting === 'xlsx' ? 'Generando...' : 'Excel .xlsx'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!records || exporting !== null}
            onClick={() => void handleExport('csv')}
            className="gap-1.5"
          >
            <Download className="h-4 w-4 text-sky-600" />
            {exporting === 'csv' ? 'Generando...' : 'CSV'}
          </Button>
        </div>
      </div>

      {/* Legal & SHA-256 Chain Verification Banner */}
      {summary && records && (
        <Card className="border-amber-200 bg-amber-50/40">
          <CardContent className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Empresa / CIF</p>
              <p className="mt-0.5 text-sm font-bold text-foreground">{summary.companyName}</p>
              <p className="text-xs text-muted-foreground">
                {summary.cif} · Conservación {summary.retentionYears} años
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Integridad Cadena SHA-256</p>
              <div className="mt-1 flex items-center gap-1.5">
                {(records.chainVerification?.valid ?? true) ? (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Cadena Íntegra ({records.chainVerification?.totalChecked ?? 0})
                  </Badge>
                ) : (
                  <Badge variant="destructive" className="gap-1">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Incidencia detectada
                  </Badge>
                )}
              </div>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Horas Registradas</p>
              <p className="mt-0.5 text-xl font-bold text-foreground">
                {Number(records.totals?.totalWorkedHours ?? 0).toFixed(2)} h
              </p>
              <p className="text-xs text-muted-foreground">
                {records.totals?.totalEntries ?? 0} eventos de fichaje
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Rectificaciones Pendientes</p>
              <p className="mt-0.5 text-xl font-bold text-foreground">
                {records.totals?.pendingRectifications ?? 0}
              </p>
              <p className="text-xs text-muted-foreground">Trazabilidad append-only</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filtros */}
      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Trabajador</Label>
            <Select
              value={filterEmployeeId}
              onChange={(e) => setFilterEmployeeId(e.target.value)}
            >
              <option value="ALL">Toda la plantilla</option>
              {(records?.employees || []).map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employeeCode} —{' '}
                  {emp.user ? `${emp.user.firstName} ${emp.user.lastName}` : emp.fullName || ''}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Sede</Label>
            <Select value={filterVenueId} onChange={(e) => setFilterVenueId(e.target.value)}>
              <option value="ALL">Todas las sedes</option>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Desde fecha</Label>
            <Input
              type="date"
              value={filterFrom}
              onChange={(e) => setFilterFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Hasta fecha</Label>
            <Input type="date" value={filterTo} onChange={(e) => setFilterTo(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('registros')}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold',
            activeTab === 'registros'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'bg-card text-muted-foreground hover:bg-muted',
          )}
        >
          <ShieldCheck className="h-4 w-4" />
          Registro Horario Íntegro
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('auditoria')}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold',
            activeTab === 'auditoria'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'bg-card text-muted-foreground hover:bg-muted',
          )}
        >
          <History className="h-4 w-4" />
          Trazas de Auditoría ({records?.auditLogs.length || 0})
        </button>
      </div>

      {loading || !records ? (
        <Card className="h-64 animate-pulse bg-muted/40" />
      ) : activeTab === 'registros' ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Registro Inmutable de Fichajes ({records.timeEntries.length})
              </CardTitle>
              <CardDescription>
                Cada fila contiene sello temporal del servidor y hash criptográfico encadenado.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Hora Servidor</th>
                    <th className="px-4 py-3">Trabajador</th>
                    <th className="px-4 py-3">Evento</th>
                    <th className="px-4 py-3">Sede</th>
                    <th className="px-4 py-3">Hash SHA-256</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {records.timeEntries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-muted/20">
                      <td className="px-4 py-2.5 font-mono">{entry.workDate}</td>
                      <td className="px-4 py-2.5 font-mono">
                        {new Date(entry.serverTimestamp).toLocaleTimeString('es-ES')}
                      </td>
                      <td className="px-4 py-2.5">
                        {entry.employee
                          ? `${entry.employee.employeeCode} · ${entry.employee.user.firstName} ${entry.employee.user.lastName}`
                          : entry.employeeId}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant="outline">
                          {TIME_ENTRY_TYPE_LABELS[entry.entryType] || entry.entryType}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {entry.venue?.name || 'No especificada'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[10px] text-muted-foreground">
                        {entry.integrityHash.slice(0, 18)}...
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Rectificaciones Append-Only ({records.rectifications.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {records.rectifications.length === 0 ? (
                <p className="text-xs text-muted-foreground">No constan rectificaciones.</p>
              ) : (
                records.rectifications.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{r.reason}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        Solicitado: {formatLocalDateTime(r.requestedTimestamp)} · Hash:{' '}
                        {r.integrityHash.slice(0, 14)}...
                      </p>
                    </div>
                    <Badge
                      variant={
                        r.status === 'APPROVED'
                          ? 'success'
                          : r.status === 'REJECTED'
                            ? 'destructive'
                            : 'warning'
                      }
                    >
                      {r.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Trazas de Auditoría Inmutables</CardTitle>
            <CardDescription>Eventos de auditoría laboral y rectificaciones registradas.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {records.auditLogs.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Sin eventos en este rango.
              </p>
            ) : (
              records.auditLogs.map((log) => (
                <div key={log.id} className="rounded-xl border p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{log.action}</Badge>
                      <span className="font-mono text-muted-foreground">
                        {log.entityType} ({log.entityId})
                      </span>
                    </div>
                    <span className="text-muted-foreground">
                      {formatLocalDateTime(log.createdAt)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
