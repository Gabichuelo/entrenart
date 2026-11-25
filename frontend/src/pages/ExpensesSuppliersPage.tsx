import * as React from 'react';
import {
  Building2,
  Camera,
  CheckCircle2,
  Plus,
  Receipt,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { ExportButtons } from '@/components/shared/ExportButtons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { EXPENSE_CATEGORY_LABELS } from '@/data/demoSeed';
import { apiClient } from '@/lib/api';
import { cn, formatCurrency } from '@/lib/utils';
import type {
  ExecutiveAnalytics,
  Expense,
  ExpenseCategory,
  Service,
  Supplier,
  Venue,
} from '@/types/erp';

type ExpensesTab = 'gastos' | 'rentabilidad' | 'proveedores';

export function ExpensesSuppliersPage() {
  const [activeTab, setActiveTab] = React.useState<ExpensesTab>('gastos');
  const [venues, setVenues] = React.useState<Venue[]>([]);
  const [services, setServices] = React.useState<Service[]>([]);
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [expenses, setExpenses] = React.useState<Expense[]>([]);
  const [analytics, setAnalytics] = React.useState<ExecutiveAnalytics | null>(null);
  const [filterVenueId, setFilterVenueId] = React.useState('ALL');
  const [filterCategory, setFilterCategory] = React.useState<ExpenseCategory | 'ALL'>('ALL');
  const [feedback, setFeedback] = React.useState<string | null>(null);

  // Expense modal
  const [expOpen, setExpOpen] = React.useState(false);
  const [expForm, setExpForm] = React.useState({
    venueId: '',
    serviceId: '',
    supplierId: '',
    category: 'MATERIAL_DEPORTIVO' as ExpenseCategory,
    invoiceReference: '',
    description: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    subtotal: 100,
    taxRate: 21,
    irpfRate: 0,
    isPaid: true,
    receiptUrl: '',
  });

  // Supplier modal
  const [supOpen, setSupOpen] = React.useState(false);
  const [supForm, setSupForm] = React.useState({
    id: '',
    name: '',
    nif: '',
    email: '',
    phone: '',
    defaultCategory: 'MATERIAL_DEPORTIVO' as ExpenseCategory,
  });

  const loadAll = React.useCallback(async () => {
    const [catalog, supList, expList, execRes] = await Promise.all([
      apiClient.getCatalog(),
      apiClient.listSuppliers(),
      apiClient.listExpenses(),
      apiClient.getExecutiveAnalytics(),
    ]);
    setVenues(catalog.venues);
    setServices(catalog.services);
    setSuppliers(supList);
    setExpenses(expList);
    setAnalytics(execRes);
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const computedExpTax = Number(((expForm.subtotal * expForm.taxRate) / 100).toFixed(2));
  const computedExpIrpf = Number(((expForm.subtotal * expForm.irpfRate) / 100).toFixed(2));
  const computedExpTotal = Number(
    (expForm.subtotal + computedExpTax - computedExpIrpf).toFixed(2),
  );

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.createExpense({
      venueId: expForm.venueId || null,
      serviceId: expForm.serviceId || null,
      supplierId: expForm.supplierId || null,
      category: expForm.category,
      invoiceReference: expForm.invoiceReference || null,
      description: expForm.description,
      expenseDate: expForm.expenseDate,
      subtotal: Number(expForm.subtotal),
      taxRate: Number(expForm.taxRate),
      irpfRate: Number(expForm.irpfRate),
      isPaid: expForm.isPaid,
      receiptUrl: expForm.receiptUrl || null,
    });
    setExpOpen(false);
    setExpForm((p) => ({ ...p, description: '', invoiceReference: '', receiptUrl: '' }));
    setFeedback('Gasto registrado e imputado correctamente.');
    await loadAll();
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.saveSupplier({
      id: supForm.id || undefined,
      name: supForm.name,
      nif: supForm.nif,
      email: supForm.email || null,
      phone: supForm.phone || null,
      defaultCategory: supForm.defaultCategory,
    });
    setSupOpen(false);
    setSupForm({
      id: '',
      name: '',
      nif: '',
      email: '',
      phone: '',
      defaultCategory: 'MATERIAL_DEPORTIVO',
    });
    setFeedback('Proveedor guardado.');
    await loadAll();
  };

  const filteredExpenses = expenses.filter((e) => {
    if (filterVenueId !== 'ALL' && e.venueId !== filterVenueId) return false;
    if (filterCategory !== 'ALL' && e.category !== filterCategory) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Gastos, Proveedores y Rentabilidad Multi-Sede
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Imputación por sede, liquidación trimestral IVA / IRPF (T1–T4) y control de proveedores.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border bg-card p-1">
          {[
            { id: 'gastos' as const, label: 'Gastos por Sede', icon: Receipt },
            { id: 'rentabilidad' as const, label: 'Rentabilidad y Trimestres', icon: TrendingUp },
            { id: 'proveedores' as const, label: 'Proveedores', icon: Truck },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
                  activeTab === t.id
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {feedback}
          </span>
          <button
            type="button"
            className="text-xs font-semibold underline"
            onClick={() => setFeedback(null)}
          >
            Ocultar
          </button>
        </div>
      )}

      {/* TAB 1: GASTOS POR SEDE */}
      {activeTab === 'gastos' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <ExportButtons
                  filename="gastos-entrenar-t"
                  sheetName="Gastos"
                  title="Registro de Gastos Multi-Sede"
                  columns={[
                    { header: 'Fecha', accessor: (r) => r.expenseDate.slice(0, 10) },
                    { header: 'Sede', accessor: (r) => r.venue?.name || 'General' },
                    { header: 'Proveedor', accessor: (r) => r.supplier?.name || '-' },
                    { header: 'Categoría', accessor: (r) => EXPENSE_CATEGORY_LABELS[r.category] },
                    { header: 'Descripción', accessor: (r) => r.description },
                    { header: 'Base', accessor: (r) => Number(r.subtotal) },
                    { header: 'IVA', accessor: (r) => Number(r.taxAmount) },
                    { header: 'IRPF', accessor: (r) => Number(r.irpfAmount) },
                    { header: 'Total', accessor: (r) => Number(r.totalAmount) },
                  ]}
                  rows={filteredExpenses}
                />

                <Button onClick={() => setExpOpen(true)} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  Nuevo Gasto
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Select value={filterVenueId} onChange={(e) => setFilterVenueId(e.target.value)}>
                  <option value="ALL">Todas las sedes</option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </Select>
                <Select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value as ExpenseCategory | 'ALL')}
                >
                  <option value="ALL">Todas las categorías</option>
                  {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <div className="space-y-3 p-3 md:hidden">
                {filteredExpenses.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No hay gastos con los filtros seleccionados.
                  </p>
                ) : (
                  filteredExpenses.map((e) => (
                    <div key={e.id} className="space-y-2 rounded-xl border p-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground">{e.description}</p>
                          <p className="text-muted-foreground">
                            {e.supplier?.name || 'Sin proveedor'} ·{' '}
                            {EXPENSE_CATEGORY_LABELS[e.category]}
                          </p>
                        </div>
                        <Badge variant={e.isPaid ? 'success' : 'warning'} className="shrink-0">
                          {e.isPaid ? 'Pagado' : 'Pendiente'}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span className="whitespace-nowrap font-mono">
                          {e.expenseDate.slice(0, 10)}
                        </span>
                        {e.venue ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: e.venue.colorHex }}
                            />
                            <span className="truncate">{e.venue.name}</span>
                          </span>
                        ) : (
                          <span>General</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between border-t pt-2">
                        <span className="text-[11px] text-muted-foreground">
                          Base {formatCurrency(e.subtotal)} · IVA {Number(e.taxRate)}%
                          {Number(e.irpfRate) > 0 ? ` · IRPF -${Number(e.irpfRate)}%` : ''}
                        </span>
                        <span className="text-sm font-bold text-foreground">
                          {formatCurrency(e.totalAmount)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-muted/40 uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Fecha</th>
                      <th className="px-4 py-3">Concepto / Proveedor</th>
                      <th className="px-4 py-3">Sede</th>
                      <th className="px-4 py-3">Base / IVA / IRPF</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredExpenses.map((e) => (
                      <tr key={e.id} className="hover:bg-muted/20">
                        <td className="whitespace-nowrap px-4 py-3 font-mono">
                          {e.expenseDate.slice(0, 10)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">{e.description}</p>
                          <p className="text-muted-foreground">
                            {e.supplier?.name || 'Sin proveedor'} ·{' '}
                            {EXPENSE_CATEGORY_LABELS[e.category]}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          {e.venue ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: e.venue.colorHex }}
                              />
                              {e.venue.name}
                            </span>
                          ) : (
                            'General'
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {formatCurrency(e.subtotal)} · IVA {Number(e.taxRate)}%
                          {Number(e.irpfRate) > 0 ? ` · IRPF -${Number(e.irpfRate)}%` : ''}
                        </td>
                        <td className="px-4 py-3 font-bold">{formatCurrency(e.totalAmount)}</td>
                        <td className="px-4 py-3">
                          <Badge variant={e.isPaid ? 'success' : 'warning'}>
                            {e.isPaid ? 'Pagado' : 'Pendiente'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: RENTABILIDAD Y TRIMESTRES (IVA / IRPF) */}
      {activeTab === 'rentabilidad' && analytics && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4 text-orange-500" />
                Rentabilidad por Sede ({analytics.year})
              </CardTitle>
              <CardDescription>Ingresos facturados vs gastos imputados en cada centro.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {analytics.venueProfitability.map((row) => (
                <div key={row.venueId} className="rounded-xl border p-3 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold text-foreground">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: row.colorHex }}
                      />
                      {row.venueName}
                    </span>
                    <span className="font-bold">
                      Margen neto: {formatCurrency(row.netMargin)} ({row.marginPercent}%)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                    <span>Ingresos: {formatCurrency(row.revenue)}</span>
                    <span className="text-right">Gastos: {formatCurrency(row.expenses)}</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">
                  Resumen Trimestral IVA e IRPF (T1–T4 {analytics.year})
                </CardTitle>
                <CardDescription>
                  Estimación Modelo 303 (IVA repercutido vs soportado) y Modelo 111/115 (IRPF).
                </CardDescription>
              </div>
              <ExportButtons
                filename={`impuestos-trimestrales-${analytics.year}`}
                sheetName="Trimestres_IVA_IRPF"
                title={`Resumen Trimestral IVA e IRPF ${analytics.year}`}
                columns={[
                  { header: 'Trimestre', accessor: (r) => r.quarter },
                  { header: 'Base Facturada', accessor: (r) => r.invoicedSubtotal },
                  { header: 'IVA Repercutido', accessor: (r) => r.outputVat },
                  { header: 'Base Gastos', accessor: (r) => r.deductibleExpensesSubtotal },
                  { header: 'IVA Soportado', accessor: (r) => r.inputVat },
                  { header: 'Resultado IVA', accessor: (r) => r.netVatResult },
                  { header: 'IRPF Retenido', accessor: (r) => r.irpfWithheld },
                ]}
                rows={analytics.quarterlyTaxes}
              />
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Trimestre</th>
                    <th className="px-4 py-3">Base Facturada</th>
                    <th className="px-4 py-3">IVA Repercutido</th>
                    <th className="px-4 py-3">IVA Soportado</th>
                    <th className="px-4 py-3">Resultado Neto IVA</th>
                    <th className="px-4 py-3">IRPF Retenido</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {analytics.quarterlyTaxes.map((q) => (
                    <tr key={q.quarter}>
                      <td className="px-4 py-3 font-bold">{q.quarter}</td>
                      <td className="px-4 py-3">{formatCurrency(q.invoicedSubtotal)}</td>
                      <td className="px-4 py-3">{formatCurrency(q.outputVat)}</td>
                      <td className="px-4 py-3">{formatCurrency(q.inputVat)}</td>
                      <td className="px-4 py-3 font-bold">{formatCurrency(q.netVatResult)}</td>
                      <td className="px-4 py-3">{formatCurrency(q.irpfWithheld)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: PROVEEDORES */}
      {activeTab === 'proveedores' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => setSupOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Nuevo Proveedor
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {suppliers.map((s) => (
              <Card key={s.id}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="font-mono">
                      {s.nif}
                    </Badge>
                    {s.defaultCategory && (
                      <Badge variant="secondary">{EXPENSE_CATEGORY_LABELS[s.defaultCategory]}</Badge>
                    )}
                  </div>
                  <CardTitle className="pt-1 text-base">{s.name}</CardTitle>
                  <CardDescription>
                    {s.email || 'Sin email'} {s.phone ? `· ${s.phone}` : ''}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* MODAL NUEVO GASTO */}
      <Dialog open={expOpen} onOpenChange={setExpOpen}>
        <DialogContent onClose={() => setExpOpen(false)} className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Registrar Gasto</DialogTitle>
            <DialogDescription>
              Imputa el gasto a una sede/servicio con cálculo automático de IVA e IRPF.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateExpense} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Sede</Label>
                <Select
                  value={expForm.venueId}
                  onChange={(e) => setExpForm((p) => ({ ...p, venueId: e.target.value }))}
                >
                  <option value="">General</option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Servicio (opc.)</Label>
                <Select
                  value={expForm.serviceId}
                  onChange={(e) => setExpForm((p) => ({ ...p, serviceId: e.target.value }))}
                >
                  <option value="">General sede</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Proveedor</Label>
                <Select
                  value={expForm.supplierId}
                  onChange={(e) => setExpForm((p) => ({ ...p, supplierId: e.target.value }))}
                >
                  <option value="">Sin especificar</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Categoría</Label>
                <Select
                  value={expForm.category}
                  onChange={(e) =>
                    setExpForm((p) => ({ ...p, category: e.target.value as ExpenseCategory }))
                  }
                >
                  {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Descripción *</Label>
                <Input
                  required
                  value={expForm.description}
                  onChange={(e) => setExpForm((p) => ({ ...p, description: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fecha</Label>
                <Input
                  type="date"
                  required
                  value={expForm.expenseDate}
                  onChange={(e) => setExpForm((p) => ({ ...p, expenseDate: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Base (€)</Label>
                <Input
                  type="number"
                  step="0.01"
                  required
                  value={expForm.subtotal}
                  onChange={(e) => setExpForm((p) => ({ ...p, subtotal: Number(e.target.value) }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">IVA (%)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={expForm.taxRate}
                  onChange={(e) => setExpForm((p) => ({ ...p, taxRate: Number(e.target.value) }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">IRPF (%)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={expForm.irpfRate}
                  onChange={(e) => setExpForm((p) => ({ ...p, irpfRate: Number(e.target.value) }))}
                />
              </div>
            </div>

            <div className="rounded-xl bg-muted/40 p-3 text-xs font-semibold">
              IVA: {formatCurrency(computedExpTax)} · IRPF: -{formatCurrency(computedExpIrpf)} ·
              Total: {formatCurrency(computedExpTotal)}
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground hover:bg-muted/30">
              <Camera className="h-4 w-4 text-orange-600" />
              <span>{expForm.receiptUrl ? 'Ticket adjuntado' : 'Escanear o adjuntar ticket'}</span>
              <input
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      setExpForm((p) => ({ ...p, receiptUrl: reader.result as string }));
                    }
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>

            <DialogFooter>
              <Button variant="outline" onClick={() => setExpOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Guardar Gasto</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL PROVEEDOR */}
      <Dialog open={supOpen} onOpenChange={setSupOpen}>
        <DialogContent onClose={() => setSupOpen(false)} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nuevo Proveedor</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveSupplier} className="mt-4 space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Nombre / Razón social *</Label>
              <Input
                required
                value={supForm.name}
                onChange={(e) => setSupForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">NIF / CIF *</Label>
                <Input
                  required
                  value={supForm.nif}
                  onChange={(e) => setSupForm((p) => ({ ...p, nif: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Email</Label>
                <Input
                  type="email"
                  value={supForm.email}
                  onChange={(e) => setSupForm((p) => ({ ...p, email: e.target.value }))}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setSupOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Guardar Proveedor</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
