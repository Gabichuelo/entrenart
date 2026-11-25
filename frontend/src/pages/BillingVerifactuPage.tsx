import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  CreditCard,
  Download,
  FileCode2,
  FileSpreadsheet,
  Landmark,
  Lock,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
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
import { useAuth } from '@/context/AuthContext';
import {
  INVOICE_STATUS_LABELS,
  INVOICE_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@/data/demoSeed';
import { apiClient } from '@/lib/api';
import {
  downloadInvoicePdf,
  downloadInvoiceVerifactuXml,
  downloadSepaRemittanceXml,
} from '@/lib/invoicePdf';
import { cn, formatCurrency, formatLocalDateTime } from '@/lib/utils';
import type {
  ClientProfile,
  FiscalEventLog,
  Invoice,
  InvoiceSeries,
  InvoiceType,
  Payment,
  PaymentMethod,
  SepaRemittance,
  Service,
  Venue,
} from '@/types/erp';

type BillingTab = 'facturas' | 'cobros' | 'sepa' | 'auditoria';

interface InvoiceLineDraft {
  serviceId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
}

export function BillingVerifactuPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isClient = user?.role === 'CLIENTE';

  const initialTab = (searchParams.get('tab') as BillingTab) || 'facturas';
  const [activeTab, setActiveTab] = React.useState<BillingTab>(initialTab);

  const [venues, setVenues] = React.useState<Venue[]>([]);
  const [services, setServices] = React.useState<Service[]>([]);
  const [clients, setClients] = React.useState<ClientProfile[]>([]);
  const [series, setSeries] = React.useState<InvoiceSeries[]>([]);
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [payments, setPayments] = React.useState<Payment[]>([]);
  const [remittances, setRemittances] = React.useState<SepaRemittance[]>([]);
  const [fiscalEvents, setFiscalEvents] = React.useState<FiscalEventLog[]>([]);
  const [chainValid, setChainValid] = React.useState(true);
  const [loading, setLoading] = React.useState(true);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // Filters
  const [filterVenueId, setFilterVenueId] = React.useState('ALL');
  const [filterType, setFilterType] = React.useState<InvoiceType | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = React.useState('');

  // Create invoice modal
  const [newInvOpen, setNewInvOpen] = React.useState(false);
  const [invForm, setInvForm] = React.useState({
    invoiceType: 'ORDINARIA' as InvoiceType,
    clientId: '',
    venueId: '',
    recipientName: '',
    recipientNif: '',
    recipientAddress: '',
    dueDate: '',
    notes: '',
  });
  const [invLines, setInvLines] = React.useState<InvoiceLineDraft[]>([
    {
      serviceId: '',
      description: 'Cuota mensual de entrenamiento',
      quantity: 1,
      unitPrice: 65,
      discountPercent: 0,
      taxRate: 21,
    },
  ]);

  // Rectify modal
  const [rectifyTarget, setRectifyTarget] = React.useState<Invoice | null>(null);
  const [rectifyReason, setRectifyReason] = React.useState('');

  // Payment modal
  const [newPayOpen, setNewPayOpen] = React.useState(false);
  const [payForm, setPayForm] = React.useState({
    clientId: '',
    invoiceId: '',
    amount: 65,
    method: 'CARD' as PaymentMethod,
    reference: '',
    notes: '',
  });

  // SEPA selection
  const [selectedSepaIds, setSelectedSepaIds] = React.useState<string[]>([]);
  const [sepaExecDate, setSepaExecDate] = React.useState(() =>
    new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
  );

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalog, invList] = await Promise.all([
        apiClient.getCatalog(),
        apiClient.listInvoices(),
      ]);
      setVenues(catalog.venues);
      setServices(catalog.services);
      setInvoices(invList);

      if (!isClient) {
        const [serList, clientsList, payList, remList, fiscalRes] = await Promise.all([
          apiClient.listInvoiceSeries(),
          apiClient.listClients(),
          apiClient.listPayments(),
          apiClient.listSepaRemittances(),
          apiClient.listFiscalEvents(),
        ]);
        setSeries(serList);
        setClients(clientsList);
        setPayments(payList);
        setRemittances(remList);
        setFiscalEvents(fiscalRes.events);
        setChainValid(fiscalRes.chainValid);
        if (clientsList.length > 0 && !payForm.clientId) {
          setPayForm((p) => ({ ...p, clientId: clientsList[0].id }));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando facturación');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isClient]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  React.useEffect(() => {
    const t = searchParams.get('tab') as BillingTab | null;
    if (t && !isClient) setActiveTab(t);
  }, [searchParams, isClient]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await apiClient.createInvoice({
        invoiceType: invForm.invoiceType,
        clientId: invForm.clientId || null,
        venueId: invForm.venueId || null,
        recipientName: invForm.recipientName.trim() || 'Cliente General',
        recipientNif: invForm.recipientNif.trim() || null,
        recipientAddress: invForm.recipientAddress.trim() || null,
        dueDate: invForm.dueDate || null,
        notes: invForm.notes.trim() || null,
        lines: invLines.map((l) => ({
          ...l,
          serviceId: l.serviceId || null,
        })),
      });
      setNewInvOpen(false);
      setFeedback(
        `${INVOICE_TYPE_LABELS[created.invoiceType]} ${created.invoiceNumber} emitida con hash VERI*FACTU ${created.verifactuHash.slice(0, 12)}...`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al emitir documento');
    }
  };

  const handleRectify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rectifyTarget || !rectifyReason.trim()) return;
    const rect = await apiClient.rectifyInvoice(rectifyTarget.id, rectifyReason.trim());
    setRectifyTarget(null);
    setRectifyReason('');
    setFeedback(
      `Factura rectificativa ${rect.invoiceNumber} emitida e inmutablemente vinculada.`,
    );
    await loadAll();
  };

  const handleConvertQuote = async (quote: Invoice) => {
    const issued = await apiClient.convertQuoteToInvoice(quote.id);
    setFeedback(
      `Presupuesto ${quote.invoiceNumber} convertido en factura ordinaria ${issued.invoiceNumber}.`,
    );
    await loadAll();
  };

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.createPayment({
      clientId: payForm.clientId,
      invoiceId: payForm.invoiceId || null,
      amount: Number(payForm.amount),
      method: payForm.method,
      status: payForm.method === 'SEPA_DIRECT_DEBIT' ? 'PENDING' : 'PAID',
      reference: payForm.reference || null,
      notes: payForm.notes || null,
    });
    setNewPayOpen(false);
    setFeedback('Pago registrado correctamente.');
    await loadAll();
  };

  const handleGenerateSepa = async () => {
    if (selectedSepaIds.length === 0) return;
    const rem = await apiClient.createSepaRemittance({
      paymentIds: selectedSepaIds,
      executionDate: sepaExecDate,
    });
    setSelectedSepaIds([]);
    setFeedback(
      `Remesa SEPA ${rem.remittanceCode} generada (${rem.totalTransactions} recibos · ${formatCurrency(rem.totalAmount)}).`,
    );
    await loadAll();
  };

  const filteredInvoices = invoices.filter((inv) => {
    if (filterVenueId !== 'ALL' && inv.venueId !== filterVenueId) return false;
    if (filterType !== 'ALL' && inv.invoiceType !== filterType) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${inv.invoiceNumber} ${inv.recipientName} ${inv.recipientNif || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const pendingSepaPayments = payments.filter(
    (p) => p.method === 'SEPA_DIRECT_DEBIT' && p.status === 'PENDING' && !p.sepaRemittanceId,
  );
  const overdueOrPendingPayments = payments.filter(
    (p) => p.status === 'PENDING' || p.status === 'FAILED',
  );

  const getInvoicePaymentSummary = (inv: Invoice) => {
    const paidAmount = payments
      .filter((p) => p.invoiceId === inv.id && p.status === 'PAID')
      .reduce((acc, p) => acc + Number(p.amount), 0);
    const total = Number(inv.totalAmount);
    const pendingBalance = Math.max(0, Number((total - paidAmount).toFixed(2)));
    const statusLabel =
      pendingBalance <= 0.01
        ? 'Cobrada'
        : paidAmount > 0.009
          ? 'Cobro Parcial'
          : 'Pendiente de cobro';
    const statusVariant: 'success' | 'warning' | 'destructive' =
      pendingBalance <= 0.01
        ? 'success'
        : paidAmount > 0.009
          ? 'warning'
          : 'destructive';
    return { paidAmount, pendingBalance, statusLabel, statusVariant };
  };

  const openCollectPaymentModal = (inv?: Invoice, pendingBalance?: number) => {
    if (inv) {
      setPayForm({
        clientId: inv.clientId || clients[0]?.id || '',
        invoiceId: inv.id,
        amount:
          typeof pendingBalance === 'number' && pendingBalance > 0
            ? pendingBalance
            : Number(inv.totalAmount),
        method: 'CARD',
        reference: '',
        notes: `Cobro factura ${inv.invoiceNumber}`,
      });
    } else {
      setPayForm((p) => ({
        clientId: p.clientId || clients[0]?.id || '',
        invoiceId: '',
        amount: p.amount || 65,
        method: 'CARD',
        reference: '',
        notes: '',
      }));
    }
    setNewPayOpen(true);
  };

  const collectibleInvoices = invoices.filter((inv) => {
    if (
      (inv.invoiceType !== 'ORDINARIA' && inv.invoiceType !== 'SIMPLIFICADA') ||
      inv.status !== 'ISSUED'
    ) {
      return false;
    }
    const { pendingBalance } = getInvoicePaymentSummary(inv);
    return pendingBalance > 0.01 || (Boolean(payForm.clientId) && inv.clientId === payForm.clientId);
  });

  if (isClient) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Mis Facturas VERI*FACTU</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Descarga tus facturas oficiales con código QR tributario verificable ante la AEAT.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {filteredInvoices.length === 0 ? (
            <Card className="md:col-span-2">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No tienes facturas emitidas disponibles.
              </CardContent>
            </Card>
          ) : (
            filteredInvoices.map((inv) => (
              <Card key={inv.id}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="font-mono">
                      {inv.invoiceNumber}
                    </Badge>
                    <Badge variant="success">{INVOICE_STATUS_LABELS[inv.status]}</Badge>
                  </div>
                  <CardTitle className="pt-1 text-base">{formatCurrency(inv.totalAmount)}</CardTitle>
                  <CardDescription>
                    Fecha: {inv.issueDate.slice(0, 10)} · {inv.venue?.name || 'ENTRENAR-T'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={() => void downloadInvoicePdf(inv)}
                    className="gap-1.5"
                  >
                    <Download className="h-4 w-4" />
                    Descargar PDF + QR
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Facturación VERI*FACTU y Remesas SEPA
            </h1>
            <Badge variant="outline" className="gap-1 border-emerald-300 bg-emerald-50 text-emerald-800">
              <Lock className="h-3 w-3" />
              RD 1007/2023 Inmutable
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Emisión correlativa SHA-256 sin borrado posible, rectificativas, XML AEAT y SEPA pain.008.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border bg-card p-1">
          {[
            { id: 'facturas' as const, label: 'Facturas y Presupuestos', icon: FileSpreadsheet },
            { id: 'cobros' as const, label: 'Cobros y Morosidad', icon: Receipt },
            { id: 'sepa' as const, label: 'Remesas SEPA', icon: Landmark },
            { id: 'auditoria' as const, label: 'Auditoría VERI*FACTU', icon: ShieldCheck },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id);
                  setSearchParams({ tab: t.id }, { replace: true });
                }}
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

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* TAB 1: FACTURAS Y PRESUPUESTOS */}
      {activeTab === 'facturas' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <ExportButtons
                    filename="facturas-entrenar-t"
                    sheetName="Facturas"
                    title="Registro de Facturación VERI*FACTU"
                    columns={[
                      { header: 'Número', accessor: (r) => r.invoiceNumber },
                      { header: 'Tipo', accessor: (r) => INVOICE_TYPE_LABELS[r.invoiceType] },
                      { header: 'Fecha', accessor: (r) => r.issueDate.slice(0, 10) },
                      { header: 'Destinatario', accessor: (r) => r.recipientName },
                      { header: 'NIF', accessor: (r) => r.recipientNif || '' },
                      { header: 'Base', accessor: (r) => Number(r.subtotal) },
                      { header: 'IVA', accessor: (r) => Number(r.taxTotal) },
                      { header: 'Total', accessor: (r) => Number(r.totalAmount) },
                      { header: 'Estado', accessor: (r) => INVOICE_STATUS_LABELS[r.status] },
                      { header: 'Hash VERI*FACTU', accessor: (r) => r.verifactuHash },
                    ]}
                    rows={filteredInvoices}
                  />
                </div>

                <Button onClick={() => setNewInvOpen(true)} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  Nueva Factura / Ticket / Presupuesto
                </Button>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar nº factura, cliente o NIF..."
                    className="pl-9"
                  />
                </div>
                <Select
                  value={filterVenueId}
                  onChange={(e) => setFilterVenueId(e.target.value)}
                >
                  <option value="ALL">Todas las sedes</option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </Select>
                <Select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value as InvoiceType | 'ALL')}
                >
                  <option value="ALL">Todos los tipos</option>
                  <option value="ORDINARIA">Factura Ordinaria</option>
                  <option value="SIMPLIFICADA">Ticket / Simplificada</option>
                  <option value="RECTIFICATIVA">Factura Rectificativa</option>
                  <option value="PRESUPUESTO">Presupuesto</option>
                </Select>
              </div>
            </CardContent>
          </Card>

          <div className="rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-2.5 text-xs text-amber-950">
            <strong>Inmutabilidad fiscal garantizada:</strong> las facturas emitidas no se editan
            ni eliminan. Cualquier corrección genera una <strong>Factura Rectificativa</strong>{' '}
            encadenada por SHA-256.
          </div>

          {loading ? (
            <Card className="h-64 animate-pulse bg-muted/40" />
          ) : (
            <div className="space-y-3">
              {filteredInvoices.map((inv) => {
                const isIssuedCollectible =
                  (inv.invoiceType === 'ORDINARIA' || inv.invoiceType === 'SIMPLIFICADA') &&
                  inv.status === 'ISSUED';
                const paySummary = isIssuedCollectible ? getInvoicePaymentSummary(inv) : null;

                return (
                <Card key={inv.id} className="overflow-hidden">
                  <div
                    className="h-1 w-full"
                    style={{ backgroundColor: inv.venue?.colorHex || '#F97316' }}
                  />
                  <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono font-bold">
                          {inv.invoiceNumber}
                        </Badge>
                        <Badge variant="secondary">{INVOICE_TYPE_LABELS[inv.invoiceType]}</Badge>
                        <Badge
                          variant={
                            inv.status === 'ISSUED' || inv.status === 'ACCEPTED_QUOTE'
                              ? 'success'
                              : inv.status === 'RECTIFIED'
                                ? 'warning'
                                : 'outline'
                          }
                        >
                          {INVOICE_STATUS_LABELS[inv.status]}
                        </Badge>
                        {paySummary && (
                          <Badge variant={paySummary.statusVariant}>
                            {paySummary.statusLabel}
                          </Badge>
                        )}
                        {inv.venue && (
                          <span className="text-xs text-muted-foreground">{inv.venue.name}</span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-foreground">
                        {inv.recipientName}{' '}
                        {inv.recipientNif && (
                          <span className="font-mono text-xs text-muted-foreground">
                            ({inv.recipientNif})
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        Fecha: {inv.issueDate.slice(0, 10)} · Huella SHA-256:{' '}
                        {inv.verifactuHash.slice(0, 20)}...
                      </p>
                    </div>

                    <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                      <div className="text-left sm:text-right">
                        <p className="text-xs text-muted-foreground">
                          Base {formatCurrency(inv.subtotal)} + IVA {formatCurrency(inv.taxTotal)}
                        </p>
                        <p className="text-lg font-bold text-foreground">
                          {formatCurrency(inv.totalAmount)}
                        </p>
                        {paySummary && paySummary.pendingBalance > 0.01 && paySummary.paidAmount > 0 && (
                          <p className="text-[11px] font-medium text-amber-700">
                            Pendiente: {formatCurrency(paySummary.pendingBalance)}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {paySummary && paySummary.pendingBalance > 0.01 && (
                          <Button
                            size="sm"
                            onClick={() =>
                              openCollectPaymentModal(inv, paySummary.pendingBalance)
                            }
                            className="gap-1 text-xs"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Cobrar
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void downloadInvoicePdf(inv)}
                          className="gap-1 text-xs"
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF + QR
                        </Button>
                        {inv.invoiceType !== 'PRESUPUESTO' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void downloadInvoiceVerifactuXml(inv)}
                            className="gap-1 text-xs"
                          >
                            <FileCode2 className="h-3.5 w-3.5" />
                            XML AEAT
                          </Button>
                        )}
                        {inv.invoiceType === 'PRESUPUESTO' && inv.status === 'DRAFT' && (
                          <Button
                            size="sm"
                            onClick={() => handleConvertQuote(inv)}
                            className="gap-1 text-xs"
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                            Convertir a Factura
                          </Button>
                        )}
                        {(inv.invoiceType === 'ORDINARIA' || inv.invoiceType === 'SIMPLIFICADA') &&
                          inv.status === 'ISSUED' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setRectifyTarget(inv)}
                              className="gap-1 text-xs"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Emitir Rectificativa
                            </Button>
                          )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COBROS Y MOROSIDAD */}
      {activeTab === 'cobros' && (
        <div className="space-y-4">
          {overdueOrPendingPayments.length > 0 && (
            <Card className="border-amber-300 bg-amber-50/50">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                <div className="flex items-center gap-2 text-amber-950">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <span>
                    <strong>Alerta de cobros pendientes / morosidad:</strong>{' '}
                    {overdueOrPendingPayments.length} recibos pendientes por importe total de{' '}
                    <strong>
                      {formatCurrency(
                        overdueOrPendingPayments.reduce((acc, p) => acc + Number(p.amount), 0),
                      )}
                    </strong>
                    .
                  </span>
                </div>
                <Button size="sm" onClick={() => openCollectPaymentModal()} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  Registrar Cobro
                </Button>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Historial de Cobros ({payments.length})</CardTitle>
              </div>
              <Button size="sm" onClick={() => openCollectPaymentModal()} className="gap-1.5">
                <Plus className="h-4 w-4" />
                Registrar Cobro
              </Button>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Método</th>
                    <th className="px-4 py-3">Referencia</th>
                    <th className="px-4 py-3">Importe</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium">
                        {p.client ? `${p.client.firstName} ${p.client.lastName}` : p.clientId}
                      </td>
                      <td className="px-4 py-3">{PAYMENT_METHOD_LABELS[p.method]}</td>
                      <td className="px-4 py-3 font-mono">{p.reference || '-'}</td>
                      <td className="px-4 py-3 font-bold">{formatCurrency(p.amount)}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            p.status === 'PAID'
                              ? 'success'
                              : p.status === 'FAILED'
                                ? 'destructive'
                                : 'warning'
                          }
                        >
                          {PAYMENT_STATUS_LABELS[p.status]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {p.status !== 'PAID' && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={async () => {
                              await apiClient.updatePaymentStatus(p.id, 'PAID');
                              setFeedback('Cobro confirmado.');
                              await loadAll();
                            }}
                          >
                            Marcar Cobrado
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: REMESAS SEPA ISO 20022 */}
      {activeTab === 'sepa' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="text-base">
                Recibos SEPA Pendientes ({pendingSepaPayments.length})
              </CardTitle>
              <CardDescription>
                Selecciona los adeudos domiciliados para emitir un fichero XML ISO 20022 (pain.008.001.02).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {pendingSepaPayments.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No hay recibos SEPA pendientes de remesar.
                </p>
              ) : (
                <div className="space-y-2">
                  {pendingSepaPayments.map((p) => {
                    const checked = selectedSepaIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className="flex cursor-pointer items-center justify-between rounded-xl border p-3 text-xs hover:bg-muted/30"
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedSepaIds((prev) =>
                                e.target.checked
                                  ? [...prev, p.id]
                                  : prev.filter((id) => id !== p.id),
                              );
                            }}
                            className="h-4 w-4 accent-orange-500"
                          />
                          <div>
                            <p className="font-semibold text-foreground">
                              {p.client ? `${p.client.firstName} ${p.client.lastName}` : p.clientId}
                            </p>
                            <p className="font-mono text-[10px] text-muted-foreground">
                              IBAN: {p.client?.iban || 'Sin IBAN'} · Mandato:{' '}
                              {p.client?.sepaMandateRef || 'N/D'}
                            </p>
                          </div>
                        </div>
                        <span className="font-bold">{formatCurrency(p.amount)}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-1">
                  <Label className="text-xs">Fecha de ejecución</Label>
                  <Input
                    type="date"
                    value={sepaExecDate}
                    onChange={(e) => setSepaExecDate(e.target.value)}
                  />
                </div>
                <Button
                  disabled={selectedSepaIds.length === 0}
                  onClick={handleGenerateSepa}
                  className="gap-1.5"
                >
                  <Landmark className="h-4 w-4" />
                  Generar Remesa SEPA ({selectedSepaIds.length})
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="text-base">
                Remesas Emitidas ({remittances.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {remittances.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Genera una remesa desde los recibos pendientes para descargar su XML pain.008.
                </p>
              ) : (
                remittances.map((rem) => (
                  <div
                    key={rem.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                  >
                    <div>
                      <p className="font-mono font-bold text-foreground">{rem.remittanceCode}</p>
                      <p className="text-muted-foreground">
                        Ejecución: {rem.executionDate.slice(0, 10)} · {rem.totalTransactions}{' '}
                        operaciones · <strong>{formatCurrency(rem.totalAmount)}</strong>
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void downloadSepaRemittanceXml(rem)}
                      className="gap-1.5"
                    >
                      <FileCode2 className="h-3.5 w-3.5" />
                      XML pain.008
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: AUDITORÍA VERI*FACTU */}
      {activeTab === 'auditoria' && (
        <div className="space-y-4">
          <Card
            className={
              chainValid ? 'border-emerald-200 bg-emerald-50/40' : 'border-rose-200 bg-rose-50/40'
            }
          >
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck
                  className={cn('h-6 w-6', chainValid ? 'text-emerald-600' : 'text-rose-600')}
                />
                <div>
                  <p className="text-sm font-bold text-foreground">
                    {chainValid
                      ? 'Cadena Criptográfica VERI*FACTU Íntegra (SHA-256)'
                      : 'Inconsistencia detectada en cadena VERI*FACTU'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Encadenamiento correlativo sin saltos entre series fiscales y registro de eventos inmutables.
                  </p>
                </div>
              </div>
              <Badge variant={chainValid ? 'success' : 'destructive'}>
                {chainValid ? 'VERIFICADA' : 'ALERTA'}
              </Badge>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-4">
            {series.map((s) => (
              <Card key={s.id}>
                <CardHeader className="pb-2">
                  <Badge variant="outline" className="w-fit font-mono">
                    {s.code}
                  </Badge>
                  <CardTitle className="pt-1 text-sm">{s.name}</CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Próximo correlativo: <strong className="text-foreground">#{s.nextSequence}</strong>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Registro Inmutable FiscalEventLog ({fiscalEvents.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {fiscalEvents.map((ev) => (
                <div key={ev.id} className="rounded-xl border p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="outline">{ev.eventType}</Badge>
                    <span className="text-muted-foreground">
                      {formatLocalDateTime(ev.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                    EventHash: {ev.eventHash}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL NUEVA FACTURA / TICKET / PRESUPUESTO */}
      <Dialog open={newInvOpen} onOpenChange={setNewInvOpen}>
        <DialogContent onClose={() => setNewInvOpen(false)} className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Emitir Documento VERI*FACTU</DialogTitle>
            <DialogDescription>
              Asignación correlativa automática, cálculo de IVA y sellado criptográfico SHA-256.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateInvoice} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Tipo</Label>
                <Select
                  value={invForm.invoiceType}
                  onChange={(e) =>
                    setInvForm((p) => ({ ...p, invoiceType: e.target.value as InvoiceType }))
                  }
                >
                  <option value="ORDINARIA">Factura Ordinaria (F2026)</option>
                  <option value="SIMPLIFICADA">Ticket / Simplificada (FS2026)</option>
                  <option value="PRESUPUESTO">Presupuesto (P2026)</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Sede</Label>
                <Select
                  value={invForm.venueId}
                  onChange={(e) => setInvForm((p) => ({ ...p, venueId: e.target.value }))}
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
                <Label className="text-xs">Cliente CRM (autocompleta)</Label>
                <Select
                  value={invForm.clientId}
                  onChange={(e) => {
                    const c = clients.find((item) => item.id === e.target.value);
                    setInvForm((p) => ({
                      ...p,
                      clientId: e.target.value,
                      recipientName: c
                        ? c.institutionName || `${c.firstName} ${c.lastName}`
                        : p.recipientName,
                      recipientNif: c ? c.institutionCif || c.dniNie || '' : p.recipientNif,
                      recipientAddress: c?.address || p.recipientAddress,
                    }));
                  }}
                >
                  <option value="">Manual</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.firstName} {c.lastName}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Razón social / Nombre destinatario *</Label>
                <Input
                  required
                  value={invForm.recipientName}
                  onChange={(e) => setInvForm((p) => ({ ...p, recipientName: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">NIF / CIF / DNI</Label>
                <Input
                  value={invForm.recipientNif}
                  onChange={(e) => setInvForm((p) => ({ ...p, recipientNif: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Líneas de concepto</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setInvLines((prev) => [
                      ...prev,
                      {
                        serviceId: '',
                        description: '',
                        quantity: 1,
                        unitPrice: 40,
                        discountPercent: 0,
                        taxRate: 21,
                      },
                    ])
                  }
                >
                  + Añadir línea
                </Button>
              </div>

              <div className="hidden px-2.5 text-[11px] font-medium text-muted-foreground sm:grid sm:grid-cols-12 sm:gap-2">
                <span className="sm:col-span-5">Descripción</span>
                <span className="sm:col-span-2">Servicio</span>
                <span className="sm:col-span-2">Cant.</span>
                <span className="sm:col-span-2">Precio €</span>
                <span className="sm:col-span-1" />
              </div>

              {invLines.map((line, idx) => (
                <div key={idx} className="grid gap-2 rounded-xl border bg-muted/20 p-2.5 sm:grid-cols-12 sm:items-end">
                  <div className="space-y-1 sm:col-span-5 sm:space-y-0">
                    <Label className="text-[11px] text-muted-foreground sm:hidden">
                      Descripción
                    </Label>
                    <Input
                      required
                      placeholder="Descripción"
                      value={line.description}
                      onChange={(e) =>
                        setInvLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)),
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2 sm:space-y-0">
                    <Label className="text-[11px] text-muted-foreground sm:hidden">Servicio</Label>
                    <Select
                      className="h-10"
                      value={line.serviceId}
                      onChange={(e) => {
                        const svc = services.find((s) => s.id === e.target.value);
                        setInvLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? {
                                  ...l,
                                  serviceId: e.target.value,
                                  description: svc ? svc.name : l.description,
                                  unitPrice: svc ? Number(svc.basePrice) : l.unitPrice,
                                  taxRate: svc ? Number(svc.taxRate) : l.taxRate,
                                }
                              : l,
                          ),
                        );
                      }}
                    >
                      <option value="">Servicio...</option>
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2 sm:space-y-0">
                    <Label className="text-[11px] text-muted-foreground sm:hidden">Cant.</Label>
                    <Input
                      type="number"
                      min={1}
                      value={line.quantity}
                      onChange={(e) =>
                        setInvLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, quantity: Number(e.target.value) } : l,
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2 sm:space-y-0">
                    <Label className="text-[11px] text-muted-foreground sm:hidden">Precio €</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={line.unitPrice}
                      onChange={(e) =>
                        setInvLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, unitPrice: Number(e.target.value) } : l,
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="flex items-center justify-end sm:col-span-1">
                    {invLines.length > 1 && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          setInvLines((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        <Trash2 className="h-4 w-4 text-rose-600" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setNewInvOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Emitir y Sellar VERI*FACTU</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL EMITIR RECTIFICATIVA */}
      <Dialog
        open={Boolean(rectifyTarget)}
        onOpenChange={(open) => !open && setRectifyTarget(null)}
      >
        <DialogContent onClose={() => setRectifyTarget(null)} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Emitir Factura Rectificativa</DialogTitle>
            <DialogDescription>
              Rectifica la factura {rectifyTarget?.invoiceNumber} manteniendo la trazabilidad AEAT.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRectify} className="mt-4 space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Motivo de rectificación *</Label>
              <textarea
                rows={3}
                required
                value={rectifyReason}
                onChange={(e) => setRectifyReason(e.target.value)}
                placeholder="Ej: Error en tarifa aplicada o devolución de cuota"
                className="w-full rounded-lg border border-input p-2.5 text-sm"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRectifyTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit">Emitir Rectificativa</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL REGISTRAR COBRO */}
      <Dialog open={newPayOpen} onOpenChange={setNewPayOpen}>
        <DialogContent onClose={() => setNewPayOpen(false)} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar Cobro</DialogTitle>
            <DialogDescription>Asocia un pago manual o recibo SEPA a un cliente.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePayment} className="mt-4 space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Factura asociada (opcional)</Label>
              <Select
                value={payForm.invoiceId}
                onChange={(e) => {
                  const invId = e.target.value;
                  const inv = invoices.find((item) => item.id === invId);
                  if (!inv) {
                    setPayForm((p) => ({ ...p, invoiceId: '' }));
                    return;
                  }
                  const { pendingBalance } = getInvoicePaymentSummary(inv);
                  setPayForm((p) => ({
                    ...p,
                    invoiceId: inv.id,
                    clientId: inv.clientId || p.clientId,
                    amount: pendingBalance > 0.01 ? pendingBalance : Number(inv.totalAmount),
                    notes: p.notes || `Cobro factura ${inv.invoiceNumber}`,
                  }));
                }}
              >
                <option value="">Sin factura asociada (cobro libre)</option>
                {collectibleInvoices.map((inv) => {
                  const { pendingBalance } = getInvoicePaymentSummary(inv);
                  return (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} — {inv.recipientName} (Pend.:{' '}
                      {formatCurrency(pendingBalance)})
                    </option>
                  );
                })}
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Cliente</Label>
              <Select
                value={payForm.clientId}
                onChange={(e) => setPayForm((p) => ({ ...p, clientId: e.target.value }))}
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.firstName} {c.lastName}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Importe (€)</Label>
                <Input
                  type="number"
                  step="0.01"
                  required
                  value={payForm.amount}
                  onChange={(e) => setPayForm((p) => ({ ...p, amount: Number(e.target.value) }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Método</Label>
                <Select
                  value={payForm.method}
                  onChange={(e) =>
                    setPayForm((p) => ({ ...p, method: e.target.value as PaymentMethod }))
                  }
                >
                  {Object.entries(PAYMENT_METHOD_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Referencia</Label>
              <Input
                value={payForm.reference}
                onChange={(e) => setPayForm((p) => ({ ...p, reference: e.target.value }))}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setNewPayOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Guardar Cobro</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
