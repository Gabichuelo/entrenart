import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Baby,
  Building2,
  Camera,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileText,
  HeartPulse,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  ScanLine,
  Search,
  ShieldAlert,
  Ticket,
  User,
  UserPlus,
} from 'lucide-react';
import { ExportButtons } from '@/components/shared/ExportButtons';
import { QrCodeModal } from '@/components/shared/QrCodeModal';
import { SignaturePad } from '@/components/shared/SignaturePad';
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
import { apiClient } from '@/lib/api';
import { downloadClientProfilePdf } from '@/lib/clientPdf';
import { cn, formatCurrency, formatLocalDateTime, slugify } from '@/lib/utils';
import type {
  ClientDocument,
  ClientProfile,
  ClientType,
  DocumentCategory,
  MembershipPlan,
  Venue,
} from '@/types/erp';

const CLIENT_TYPE_META: Record<ClientType, { label: string; badgeClass: string }> = {
  INDIVIDUAL: {
    label: 'Individual',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
  },
  MINOR: {
    label: 'Menor + Tutor',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  SPECIAL_NEEDS: {
    label: 'Pob. Especiales (RGPD)',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  INSTITUTION: {
    label: 'Entidad / Institución',
    badgeClass: 'bg-violet-100 text-violet-800 border-violet-200',
  },
};

type DetailTab = 'ficha' | 'firma' | 'membresias' | 'qr';

interface ClientFormState {
  id?: string;
  clientType: ClientType;
  firstName: string;
  lastName: string;
  dniNie: string;
  birthDate: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  guardianId: string;
  guardianRelationship: string;
  institutionName: string;
  institutionCif: string;
  contactPersonName: string;
  medicalInfoProtected: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  iban: string;
  sepaMandateRef: string;
  notes: string;
  isActive: boolean;
}

const EMPTY_CLIENT_FORM: ClientFormState = {
  clientType: 'INDIVIDUAL',
  firstName: '',
  lastName: '',
  dniNie: '',
  birthDate: '',
  email: '',
  phone: '',
  address: '',
  city: 'Teruel',
  postalCode: '',
  guardianId: '',
  guardianRelationship: 'Padre / Madre / Tutor Legal',
  institutionName: '',
  institutionCif: '',
  contactPersonName: '',
  medicalInfoProtected: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  iban: '',
  sepaMandateRef: '',
  notes: '',
  isActive: true,
};

export function CrmClientsPage() {
  const [searchParams] = useSearchParams();
  const [clients, setClients] = React.useState<ClientProfile[]>([]);
  const [plans, setPlans] = React.useState<MembershipPlan[]>([]);
  const [venues, setVenues] = React.useState<Venue[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = React.useState('');
  const [filterType, setFilterType] = React.useState<ClientType | 'ALL'>('ALL');
  const [filterActive, setFilterActive] = React.useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  // Selected Client 360
  const [selectedClient, setSelectedClient] = React.useState<ClientProfile | null>(null);
  const [detailTab, setDetailTab] = React.useState<DetailTab>('ficha');
  const [clientQrDataUrl, setClientQrDataUrl] = React.useState<string>('');
  const [qrModalOpen, setQrModalOpen] = React.useState(false);

  // Create/Edit Client Dialog
  const [formDialogOpen, setFormDialogOpen] = React.useState(false);
  const [clientForm, setClientForm] = React.useState<ClientFormState>(EMPTY_CLIENT_FORM);
  const [savingClient, setSavingClient] = React.useState(false);

  // Document & Signature state
  const [docCategory, setDocCategory] = React.useState<DocumentCategory>('ALTA_INSCRIPCION');
  const [docTitle, setDocTitle] = React.useState('Ficha Alta / Consentimiento ENTRENAR-T');
  const [signerName, setSignerName] = React.useState('');
  const [previewDoc, setPreviewDoc] = React.useState<ClientDocument | null>(null);

  // Membership assign / freeze state
  const [selectedPlanId, setSelectedPlanId] = React.useState('');
  const [freezeTargetId, setFreezeTargetId] = React.useState<string | null>(null);
  const [freezeUntil, setFreezeUntil] = React.useState('');
  const [freezeReason, setFreezeReason] = React.useState('');

  // Quick QR Check-in Modal
  const [checkInOpen, setCheckInOpen] = React.useState(false);
  const [checkInToken, setCheckInToken] = React.useState('');
  const [checkInClientId, setCheckInClientId] = React.useState('');
  const [checkInVenueId, setCheckInVenueId] = React.useState('');
  const [checkInResult, setCheckInResult] = React.useState<{
    granted: boolean;
    message: string;
  } | null>(null);

  const loadData = React.useCallback(async (keepSelectedId?: string) => {
    setLoading(true);
    try {
      const [clientsList, plansList, catalog] = await Promise.all([
        apiClient.listClients(),
        apiClient.listMembershipPlans(),
        apiClient.getCatalog(),
      ]);
      setClients(clientsList);
      setPlans(plansList);
      setVenues(catalog.venues);
      if (plansList.length > 0 && !selectedPlanId) {
        setSelectedPlanId(plansList[0].id);
      }
      if (catalog.venues.length > 0 && !checkInVenueId) {
        setCheckInVenueId(catalog.venues[0].id);
      }
      const targetId = keepSelectedId || searchParams.get('clientId');
      if (targetId) {
        const match = clientsList.find((c) => c.id === targetId);
        if (match) setSelectedClient(match);
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  React.useEffect(() => {
    const targetId = searchParams.get('clientId');
    if (targetId && clients.length > 0) {
      const match = clients.find((c) => c.id === targetId);
      if (match) setSelectedClient(match);
    }
  }, [searchParams, clients]);

  const handleDownloadClientDoc = (doc: ClientDocument) => {
    const safeName = slugify(doc.title || 'documento-cliente') || 'documento-cliente';
    const dataSource = doc.fileUrl || doc.signatureDataUrl;
    if (dataSource) {
      const link = document.createElement('a');
      link.href = dataSource;
      const ext = dataSource.startsWith('data:image/')
        ? 'png'
        : dataSource.startsWith('data:application/pdf')
          ? 'pdf'
          : 'dat';
      link.download = `${safeName}.${ext}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    const summaryText = [
      'ENTRENAR-T — Expediente Documental CRM',
      `Documento: ${doc.title}`,
      `Categoría: ${doc.category}`,
      `Origen: ${doc.source}`,
      `Estado: ${doc.status}`,
      doc.signedByName ? `Firmado por: ${doc.signedByName}` : null,
      doc.signedAt ? `Fecha firma: ${formatLocalDateTime(doc.signedAt)}` : null,
      doc.notes ? `Notas: ${doc.notes}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    const blob = new Blob([summaryText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  React.useEffect(() => {
    if (!selectedClient?.qrAccessToken) {
      setClientQrDataUrl('');
      return;
    }
    QRCode.toDataURL(selectedClient.qrAccessToken, { width: 240, margin: 2 })
      .then(setClientQrDataUrl)
      .catch(() => setClientQrDataUrl(''));
    setSignerName(`${selectedClient.firstName} ${selectedClient.lastName}`);
  }, [selectedClient]);

  const openCreateClient = () => {
    setClientForm(EMPTY_CLIENT_FORM);
    setFormDialogOpen(true);
  };

  const openEditClient = (c: ClientProfile) => {
    setClientForm({
      id: c.id,
      clientType: c.clientType,
      firstName: c.firstName,
      lastName: c.lastName,
      dniNie: c.dniNie || '',
      birthDate: c.birthDate ? c.birthDate.slice(0, 10) : '',
      email: c.email || '',
      phone: c.phone || '',
      address: c.address || '',
      city: c.city || '',
      postalCode: c.postalCode || '',
      guardianId: c.guardianId || '',
      guardianRelationship: c.guardianRelationship || 'Padre / Madre / Tutor Legal',
      institutionName: c.institutionName || '',
      institutionCif: c.institutionCif || '',
      contactPersonName: c.contactPersonName || '',
      medicalInfoProtected: c.medicalInfoProtected || '',
      emergencyContactName: c.emergencyContactName || '',
      emergencyContactPhone: c.emergencyContactPhone || '',
      iban: c.iban || '',
      sepaMandateRef: c.sepaMandateRef || '',
      notes: c.notes || '',
      isActive: c.isActive,
    });
    setFormDialogOpen(true);
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingClient(true);
    setError(null);
    try {
      const saved = await apiClient.saveClient({
        id: clientForm.id,
        clientType: clientForm.clientType,
        firstName: clientForm.firstName.trim(),
        lastName: clientForm.lastName.trim(),
        dniNie: clientForm.dniNie.trim() || null,
        birthDate: clientForm.birthDate || null,
        email: clientForm.email.trim() || null,
        phone: clientForm.phone.trim() || null,
        address: clientForm.address.trim() || null,
        city: clientForm.city.trim() || null,
        postalCode: clientForm.postalCode.trim() || null,
        guardianId: clientForm.clientType === 'MINOR' ? clientForm.guardianId || null : null,
        guardianRelationship:
          clientForm.clientType === 'MINOR' ? clientForm.guardianRelationship.trim() || null : null,
        institutionName:
          clientForm.clientType === 'INSTITUTION' ? clientForm.institutionName.trim() || null : null,
        institutionCif:
          clientForm.clientType === 'INSTITUTION'
            ? clientForm.institutionCif.trim().toUpperCase() || null
            : null,
        contactPersonName:
          clientForm.clientType === 'INSTITUTION' ? clientForm.contactPersonName.trim() || null : null,
        medicalInfoProtected: clientForm.medicalInfoProtected.trim() || null,
        emergencyContactName: clientForm.emergencyContactName.trim() || null,
        emergencyContactPhone: clientForm.emergencyContactPhone.trim() || null,
        iban: clientForm.iban.trim() || null,
        sepaMandateRef: clientForm.sepaMandateRef.trim() || null,
        notes: clientForm.notes.trim() || null,
        isActive: clientForm.isActive,
      });
      setFormDialogOpen(false);
      setFeedback(`Ficha CRM de ${saved.firstName} ${saved.lastName} guardada correctamente.`);
      await loadData(saved.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cliente');
    } finally {
      setSavingClient(false);
    }
  };

  const handleSaveSignature = async (signatureDataUrl: string) => {
    if (!selectedClient) return;
    await apiClient.addClientDocument(selectedClient.id, {
      title: docTitle.trim() || 'Firma Digital ENTRENAR-T',
      category: docCategory,
      source: 'DIGITAL_SIGNATURE_CANVAS',
      status: 'FIRMADO',
      signatureDataUrl,
      signedByName: signerName.trim() || `${selectedClient.firstName} ${selectedClient.lastName}`,
    });
    setFeedback('Firma digital guardada en el expediente documental del cliente.');
    await loadData(selectedClient.id);
  };

  const handlePaperUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedClient) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      await apiClient.addClientDocument(selectedClient.id, {
        title: `${docTitle.trim() || 'Ficha escaneada'} (${file.name})`,
        category: docCategory,
        source: 'SCANNED_PAPER',
        status: 'PENDIENTE',
        fileUrl: dataUrl,
        notes: `Archivo escaneado: ${file.name}`,
      });
      setFeedback(`Documento "${file.name}" adjuntado como papel escaneado.`);
      await loadData(selectedClient.id);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleVerifyDocument = async (docId: string, status: 'VERIFICADO' | 'RECHAZADO') => {
    if (!selectedClient) return;
    await apiClient.verifyClientDocument(selectedClient.id, docId, status);
    setFeedback(`Documento marcado como ${status}.`);
    await loadData(selectedClient.id);
  };

  const handleAssignMembership = async () => {
    if (!selectedClient || !selectedPlanId) return;
    await apiClient.assignClientMembership(selectedClient.id, {
      planId: selectedPlanId,
    });
    setFeedback('Cuota / bono asignado al cliente.');
    await loadData(selectedClient.id);
  };

  const handleDecrementSession = async (membershipId: string) => {
    if (!selectedClient) return;
    await apiClient.updateClientMembership(selectedClient.id, membershipId, {
      decrementSession: true,
    });
    setFeedback('Se ha descontado 1 sesión del bono.');
    await loadData(selectedClient.id);
  };

  const handleFreezeMembership = async (membershipId: string) => {
    if (!selectedClient) return;
    await apiClient.updateClientMembership(selectedClient.id, membershipId, {
      status: 'CONGELADA',
      frozenFrom: new Date().toISOString().slice(0, 10),
      frozenUntil: freezeUntil || null,
      freezeReason: freezeReason || 'Solicitud del cliente',
    });
    setFreezeTargetId(null);
    setFreezeUntil('');
    setFreezeReason('');
    setFeedback('Cuota congelada temporalmente.');
    await loadData(selectedClient.id);
  };

  const handleReactivateMembership = async (membershipId: string) => {
    if (!selectedClient) return;
    await apiClient.updateClientMembership(selectedClient.id, membershipId, {
      status: 'ACTIVA',
      frozenFrom: null,
      frozenUntil: null,
      freezeReason: null,
    });
    setFeedback('Cuota reactivada.');
    await loadData(selectedClient.id);
  };

  const handleQuickCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCheckInResult(null);
    try {
      const res = await apiClient.performCheckIn({
        qrAccessToken: checkInToken.trim() || undefined,
        clientId: checkInClientId || undefined,
        venueId: checkInVenueId,
      });
      setCheckInResult({ granted: res.granted, message: res.message });
      await loadData(res.client.id);
    } catch (err) {
      setCheckInResult({
        granted: false,
        message: err instanceof Error ? err.message : 'Error validando acceso QR',
      });
    }
  };

  const filteredClients = clients.filter((c) => {
    if (filterType !== 'ALL' && c.clientType !== filterType) return false;
    if (filterActive === 'ACTIVE' && !c.isActive) return false;
    if (filterActive === 'INACTIVE' && c.isActive) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${c.firstName} ${c.lastName} ${c.dniNie || ''} ${c.email || ''} ${c.phone || ''} ${c.institutionName || ''} ${c.institutionCif || ''} ${c.qrAccessToken}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const potentialGuardians = clients.filter((c) => c.clientType === 'INDIVIDUAL');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            CRM Deportivo, Documentación y Cuotas
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Fichas 360°, menores vinculados a tutores, datos médicos RGPD Art. 9, firma digital,
            PDF imprimible y check-in QR.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons
            filename="clientes-crm-entrenar-t"
            sheetName="Clientes_CRM"
            title="Listado de Clientes CRM"
            columns={[
              { header: 'Nombre', accessor: (r) => `${r.firstName} ${r.lastName}` },
              { header: 'Tipo', accessor: (r) => CLIENT_TYPE_META[r.clientType].label },
              { header: 'DNI/CIF', accessor: (r) => r.dniNie || r.institutionCif || '' },
              { header: 'Email', accessor: (r) => r.email || '' },
              { header: 'Teléfono', accessor: (r) => r.phone || '' },
              { header: 'Token QR', accessor: (r) => r.qrAccessToken },
              { header: 'Activo', accessor: (r) => r.isActive },
            ]}
            rows={filteredClients}
          />
          <Button
            variant="outline"
            onClick={() => {
              setCheckInResult(null);
              setCheckInToken('');
              setCheckInOpen(true);
            }}
            className="gap-1.5"
          >
            <ScanLine className="h-4 w-4 text-orange-600" />
            Check-in Rápido QR
          </Button>
          <Button onClick={openCreateClient} className="gap-1.5">
            <UserPlus className="h-4 w-4" />
            Nuevo Cliente
          </Button>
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

      {/* Search & Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre, DNI/NIE, teléfono, email, CIF o token QR..."
              className="pl-9"
            />
          </div>
          <Select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as ClientType | 'ALL')}
          >
            <option value="ALL">Todos los tipos</option>
            <option value="INDIVIDUAL">Individual</option>
            <option value="MINOR">Menores</option>
            <option value="SPECIAL_NEEDS">Poblaciones Especiales</option>
            <option value="INSTITUTION">Entidades / Instituciones</option>
          </Select>
          <Select
            value={filterActive}
            onChange={(e) => setFilterActive(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
          >
            <option value="ALL">Todos los estados</option>
            <option value="ACTIVE">Solo activos</option>
            <option value="INACTIVE">Inactivos</option>
          </Select>
        </CardContent>
      </Card>

      {/* Split Layout: Client List + 360 Detail */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Clients List */}
        <div className="min-w-0 space-y-3 lg:col-span-5">
          {loading ? (
            <Card className="h-64 animate-pulse bg-muted/40" />
          ) : filteredClients.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No se encontraron fichas con los filtros actuales.
              </CardContent>
            </Card>
          ) : (
            filteredClients.map((client) => {
              const typeMeta = CLIENT_TYPE_META[client.clientType];
              const isSelected = selectedClient?.id === client.id;
              const activeMemberships = (client.memberships || []).filter(
                (m) => m.status === 'ACTIVA',
              ).length;

              return (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => {
                    setSelectedClient(client);
                    setDetailTab('ficha');
                  }}
                  className={cn(
                    'w-full rounded-xl border bg-card p-4 text-left transition-all hover:border-orange-300',
                    isSelected && 'border-orange-500 ring-1 ring-orange-400 shadow-sm',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-foreground">
                        {client.firstName} {client.lastName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {client.dniNie || client.institutionCif || 'Sin DNI'} ·{' '}
                        {client.phone || client.email || 'Sin contacto'}
                      </p>
                    </div>
                    <Badge variant="outline" className={typeMeta.badgeClass}>
                      {typeMeta.label}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded bg-muted px-2 py-0.5 font-mono text-muted-foreground">
                      {client.qrAccessToken}
                    </span>
                    {activeMemberships > 0 && (
                      <Badge variant="success" className="text-[10px]">
                        {activeMemberships} cuota/bono activo
                      </Badge>
                    )}
                    {client.guardian && (
                      <Badge variant="info" className="text-[10px]">
                        Tutor: {client.guardian.firstName}
                      </Badge>
                    )}
                    {client.medicalInfoProtected && (
                      <Badge variant="warning" className="text-[10px]">
                        RGPD Art. 9
                      </Badge>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* 360 Detail Panel */}
        <div className="min-w-0 lg:col-span-7">
          {!selectedClient ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-16 text-center">
                <User className="mb-3 h-10 w-10 text-muted-foreground/50" />
                <p className="text-sm font-semibold text-foreground">
                  Selecciona un cliente para abrir su vista 360°
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Consulta su ficha PDF, firma digital en canvas, escaneo de documentos, bonos y
                  accesos QR.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <CardHeader className="border-b bg-muted/20">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>
                        {selectedClient.firstName} {selectedClient.lastName}
                      </CardTitle>
                      <Badge
                        variant="outline"
                        className={CLIENT_TYPE_META[selectedClient.clientType].badgeClass}
                      >
                        {CLIENT_TYPE_META[selectedClient.clientType].label}
                      </Badge>
                    </div>
                    <CardDescription className="mt-1">
                      {selectedClient.email || 'Sin email'} · {selectedClient.phone || 'Sin teléfono'}
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditClient(selectedClient)}
                      className="gap-1.5"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => void downloadClientProfilePdf(selectedClient)}
                      className="gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" />
                      PDF Ficha
                    </Button>
                  </div>
                </div>

                {/* 4 Tabs */}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {[
                    { id: 'ficha' as const, label: 'Ficha y PDF', icon: FileText },
                    { id: 'firma' as const, label: 'Firma Digital y Escaneo', icon: Camera },
                    { id: 'membresias' as const, label: 'Membresías y Bonos', icon: CreditCard },
                    { id: 'qr' as const, label: 'QR y Accesos', icon: QrCode },
                  ].map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDetailTab(t.id)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                          detailTab === t.id
                            ? 'bg-slate-900 text-white'
                            : 'bg-white text-muted-foreground hover:bg-muted hover:text-foreground',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </CardHeader>

              <CardContent className="p-5">
                {/* TAB 1: FICHA Y PDF */}
                {detailTab === 'ficha' && (
                  <div className="space-y-4">
                    <div className="grid gap-3 rounded-xl border bg-muted/30 p-4 text-xs sm:grid-cols-2">
                      <div>
                        <span className="text-muted-foreground">DNI / NIE / CIF</span>
                        <p className="mt-0.5 font-semibold">
                          {selectedClient.dniNie || selectedClient.institutionCif || 'No aportado'}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Fecha de nacimiento</span>
                        <p className="mt-0.5 font-semibold">
                          {selectedClient.birthDate
                            ? selectedClient.birthDate.slice(0, 10)
                            : 'No indicada'}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Dirección</span>
                        <p className="mt-0.5 font-semibold">
                          {[selectedClient.address, selectedClient.postalCode, selectedClient.city]
                            .filter(Boolean)
                            .join(', ') || 'No indicada'}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">IBAN / Mandato SEPA</span>
                        <p className="mt-0.5 font-mono font-semibold">
                          {selectedClient.iban || 'Sin domiciliación'}
                        </p>
                      </div>
                    </div>

                    {selectedClient.guardian && (
                      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-xs">
                        <p className="flex items-center gap-1.5 font-semibold text-sky-900">
                          <Baby className="h-4 w-4" />
                          Tutor Legal Vinculado ({selectedClient.guardianRelationship || 'Tutor'})
                        </p>
                        <p className="mt-1 text-sky-950">
                          {selectedClient.guardian.firstName} {selectedClient.guardian.lastName} ·
                          DNI: {selectedClient.guardian.dniNie || '-'} · Tel:{' '}
                          {selectedClient.guardian.phone || '-'}
                        </p>
                      </div>
                    )}

                    {selectedClient.dependents && selectedClient.dependents.length > 0 && (
                      <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 text-xs">
                        <p className="font-semibold text-sky-900">Menores / Dependientes a cargo</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {selectedClient.dependents.map((dep) => (
                            <Badge key={dep.id} variant="info">
                              {dep.firstName} {dep.lastName}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedClient.institutionName && (
                      <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-4 text-xs">
                        <p className="flex items-center gap-1.5 font-semibold text-violet-900">
                          <Building2 className="h-4 w-4" />
                          {selectedClient.institutionName} (CIF: {selectedClient.institutionCif})
                        </p>
                        <p className="mt-1 text-violet-950">
                          Persona de contacto: {selectedClient.contactPersonName || 'No indicada'}
                        </p>
                      </div>
                    )}

                    {selectedClient.medicalInfoProtected && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs">
                        <p className="flex items-center gap-1.5 font-semibold text-amber-900">
                          <HeartPulse className="h-4 w-4" />
                          Información Médica Protegida (RGPD Art. 9)
                        </p>
                        <p className="mt-1 text-amber-950">{selectedClient.medicalInfoProtected}</p>
                      </div>
                    )}

                    {selectedClient.notes && (
                      <div className="rounded-xl border p-3 text-xs text-muted-foreground">
                        <strong className="text-foreground">Notas internas:</strong>{' '}
                        {selectedClient.notes}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: FIRMA DIGITAL Y ESCANEO */}
                {detailTab === 'firma' && (
                  <div className="space-y-5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Título del documento</Label>
                        <Input
                          value={docTitle}
                          onChange={(e) => setDocTitle(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Categoría RGPD / Documental</Label>
                        <Select
                          value={docCategory}
                          onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                        >
                          <option value="ALTA_INSCRIPCION">Alta / Inscripción</option>
                          <option value="CONSENTIMIENTO_MENOR">Consentimiento Menor</option>
                          <option value="AUTORIZACION_MEDICA_RGPD">Autorización Médica RGPD</option>
                          <option value="MANDATO_SEPA">Mandato SEPA</option>
                          <option value="NORMATIVA_INSTALACION">Normativa Instalación</option>
                          <option value="JUSTIFICANTE_PAGO">Justificante de Pago</option>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-xs">Firmante (Titular o Tutor Legal)</Label>
                      <Input
                        value={signerName}
                        onChange={(e) => setSignerName(e.target.value)}
                      />
                      <SignaturePad onSave={handleSaveSignature} />
                    </div>

                    <div className="rounded-xl border border-dashed bg-muted/30 p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            Subir / Escanear ficha en papel
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Compatible con cámara móvil (<code>capture=&quot;environment&quot;</code>) o archivo PDF/imagen.
                          </p>
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs font-semibold shadow-sm hover:bg-muted">
                          <Camera className="h-4 w-4 text-orange-600" />
                          Adjuntar o Fotografiar
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            capture="environment"
                            onChange={handlePaperUpload}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase text-muted-foreground">
                        Expediente documental ({selectedClient.documents?.length || 0})
                      </p>
                      {!selectedClient.documents || selectedClient.documents.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          No hay documentos registrados aún.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selectedClient.documents.map((doc) => (
                            <div
                              key={doc.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                            >
                              <div className="space-y-1">
                                <p className="font-semibold text-foreground">{doc.title}</p>
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge variant="outline">{doc.source}</Badge>
                                  <Badge
                                    variant={
                                      doc.status === 'VERIFICADO'
                                        ? 'success'
                                        : doc.status === 'RECHAZADO'
                                          ? 'destructive'
                                          : 'warning'
                                    }
                                  >
                                    {doc.status}
                                  </Badge>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {doc.signatureDataUrl && (
                                  <img
                                    src={doc.signatureDataUrl}
                                    alt="Firma"
                                    className="h-10 rounded border bg-white p-0.5"
                                  />
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setPreviewDoc(doc)}
                                  className="gap-1"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  Ver
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleDownloadClientDoc(doc)}
                                  className="gap-1"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Descargar
                                </Button>
                                {doc.status !== 'VERIFICADO' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleVerifyDocument(doc.id, 'VERIFICADO')}
                                  >
                                    Verificar
                                  </Button>
                                )}
                                {doc.status !== 'RECHAZADO' && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleVerifyDocument(doc.id, 'RECHAZADO')}
                                  >
                                    Rechazar
                                  </Button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 3: MEMBRESÍAS Y BONOS */}
                {detailTab === 'membresias' && (
                  <div className="space-y-5">
                    <div className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-3 sm:flex-row sm:items-end">
                      <div className="flex-1 space-y-1">
                        <Label className="text-xs">Asignar nueva cuota o bono</Label>
                        <Select
                          value={selectedPlanId}
                          onChange={(e) => setSelectedPlanId(e.target.value)}
                        >
                          {plans.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} — {formatCurrency(p.price)}
                              {p.sessionCredits ? ` (${p.sessionCredits} sesiones)` : ''}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <Button onClick={handleAssignMembership} className="gap-1.5">
                        <Plus className="h-4 w-4" />
                        Asignar Plan
                      </Button>
                    </div>

                    <div className="space-y-3">
                      {!selectedClient.memberships || selectedClient.memberships.length === 0 ? (
                        <p className="py-6 text-center text-xs text-muted-foreground">
                          Este cliente aún no tiene cuotas o bonos asignados.
                        </p>
                      ) : (
                        selectedClient.memberships.map((m) => (
                          <div key={m.id} className="rounded-xl border p-4 text-xs space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-foreground">
                                  {m.plan?.name || 'Plan / Cuota'}
                                </p>
                                <p className="text-muted-foreground">
                                  Inicio: {m.startDate.slice(0, 10)}
                                  {m.endDate ? ` · Fin: ${m.endDate.slice(0, 10)}` : ''}
                                </p>
                              </div>
                              <Badge
                                variant={
                                  m.status === 'ACTIVA'
                                    ? 'success'
                                    : m.status === 'CONGELADA'
                                      ? 'info'
                                      : 'warning'
                                }
                              >
                                {m.status}
                              </Badge>
                            </div>

                            {typeof m.remainingSessions === 'number' && (
                              <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2">
                                <span className="flex items-center gap-1.5 font-medium">
                                  <Ticket className="h-4 w-4 text-orange-600" />
                                  Sesiones restantes: {m.remainingSessions} / {m.totalSessions}
                                </span>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={m.remainingSessions <= 0 || m.status !== 'ACTIVA'}
                                  onClick={() => handleDecrementSession(m.id)}
                                >
                                  Consumir 1 sesión
                                </Button>
                              </div>
                            )}

                            {m.status === 'CONGELADA' && m.freezeReason && (
                              <p className="rounded bg-sky-50 px-2.5 py-1.5 text-sky-900">
                                Congelada: {m.freezeReason}
                                {m.frozenUntil ? ` (hasta ${m.frozenUntil.slice(0, 10)})` : ''}
                              </p>
                            )}

                            <div className="flex flex-wrap gap-2">
                              {m.status === 'ACTIVA' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-1.5"
                                  onClick={() => setFreezeTargetId(m.id)}
                                >
                                  <PauseCircle className="h-3.5 w-3.5" />
                                  Congelar cuota
                                </Button>
                              )}
                              {m.status === 'CONGELADA' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-1.5"
                                  onClick={() => handleReactivateMembership(m.id)}
                                >
                                  <PlayCircle className="h-3.5 w-3.5" />
                                  Reactivar cuota
                                </Button>
                              )}
                            </div>

                            {freezeTargetId === m.id && (
                              <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-3">
                                <Input
                                  type="date"
                                  value={freezeUntil}
                                  onChange={(e) => setFreezeUntil(e.target.value)}
                                  placeholder="Hasta fecha"
                                />
                                <Input
                                  value={freezeReason}
                                  onChange={(e) => setFreezeReason(e.target.value)}
                                  placeholder="Motivo (lesión, viaje...)"
                                />
                                <Button size="sm" onClick={() => handleFreezeMembership(m.id)}>
                                  Confirmar congelación
                                </Button>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 4: QR Y ACCESOS */}
                {detailTab === 'qr' && (
                  <div className="space-y-5">
                    <div className="flex flex-col items-center gap-4 rounded-xl border bg-muted/20 p-5 sm:flex-row">
                      {clientQrDataUrl && (
                        <img
                          src={clientQrDataUrl}
                          alt="QR Acceso Socio"
                          className="h-32 w-32 rounded-xl border bg-white p-2 shadow-sm"
                        />
                      )}
                      <div className="space-y-2 text-center sm:text-left">
                        <p className="text-sm font-semibold text-foreground">
                          Token QR personal de acceso
                        </p>
                        <code className="inline-block rounded bg-white px-2.5 py-1 font-mono text-xs border">
                          {selectedClient.qrAccessToken}
                        </code>
                        <div className="pt-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setQrModalOpen(true)}
                            className="gap-1.5"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Ampliar / Descargar QR
                          </Button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase text-muted-foreground">
                        Historial de Check-ins ({selectedClient.accessCheckIns?.length || 0})
                      </p>
                      {!selectedClient.accessCheckIns ||
                      selectedClient.accessCheckIns.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          Sin registros de acceso todavía.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selectedClient.accessCheckIns.map((chk) => (
                            <div
                              key={chk.id}
                              className="flex items-center justify-between rounded-xl border p-3 text-xs"
                            >
                              <div>
                                <p className="font-semibold text-foreground">
                                  {chk.venue?.name || 'Instalación ENTRENAR-T'}
                                </p>
                                <p className="text-muted-foreground">
                                  {formatLocalDateTime(chk.checkedInAt)} · Método:{' '}
                                  {chk.method}
                                </p>
                              </div>
                              <Badge variant={chk.granted ? 'success' : 'destructive'}>
                                {chk.granted ? 'Acceso OK' : chk.denialReason || 'Denegado'}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* MODAL ALTA / EDICIÓN CLIENTE */}
      <Dialog open={formDialogOpen} onOpenChange={setFormDialogOpen}>
        <DialogContent onClose={() => setFormDialogOpen(false)} className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{clientForm.id ? 'Editar ficha CRM' : 'Nuevo Cliente CRM'}</DialogTitle>
            <DialogDescription>
              Soporta fichas individuales, menores vinculados a tutor, poblaciones especiales RGPD e
              instituciones.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveClient} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Tipo de ficha</Label>
                <Select
                  value={clientForm.clientType}
                  onChange={(e) =>
                    setClientForm((p) => ({ ...p, clientType: e.target.value as ClientType }))
                  }
                >
                  <option value="INDIVIDUAL">Individual</option>
                  <option value="MINOR">Menor (requiere tutor)</option>
                  <option value="SPECIAL_NEEDS">Necesidades Especiales (RGPD)</option>
                  <option value="INSTITUTION">Entidad / Institución</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Nombre *</Label>
                <Input
                  required
                  value={clientForm.firstName}
                  onChange={(e) => setClientForm((p) => ({ ...p, firstName: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Apellidos *</Label>
                <Input
                  required
                  value={clientForm.lastName}
                  onChange={(e) => setClientForm((p) => ({ ...p, lastName: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">DNI / NIE</Label>
                <Input
                  value={clientForm.dniNie}
                  onChange={(e) => setClientForm((p) => ({ ...p, dniNie: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Email</Label>
                <Input
                  type="email"
                  value={clientForm.email}
                  onChange={(e) => setClientForm((p) => ({ ...p, email: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Teléfono</Label>
                <Input
                  value={clientForm.phone}
                  onChange={(e) => setClientForm((p) => ({ ...p, phone: e.target.value }))}
                />
              </div>
            </div>

            {clientForm.clientType === 'MINOR' && (
              <div className="grid gap-3 rounded-xl border border-sky-200 bg-sky-50/60 p-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Tutor Legal vinculado</Label>
                  <Select
                    value={clientForm.guardianId}
                    onChange={(e) => setClientForm((p) => ({ ...p, guardianId: e.target.value }))}
                  >
                    <option value="">Selecciona un tutor...</option>
                    {potentialGuardians.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.firstName} {g.lastName} ({g.dniNie || g.email})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Parentesco</Label>
                  <Input
                    value={clientForm.guardianRelationship}
                    onChange={(e) =>
                      setClientForm((p) => ({ ...p, guardianRelationship: e.target.value }))
                    }
                  />
                </div>
              </div>
            )}

            {clientForm.clientType === 'INSTITUTION' && (
              <div className="grid gap-3 rounded-xl border border-violet-200 bg-violet-50/60 p-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs">Razón Social / Entidad</Label>
                  <Input
                    value={clientForm.institutionName}
                    onChange={(e) =>
                      setClientForm((p) => ({ ...p, institutionName: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">CIF</Label>
                  <Input
                    value={clientForm.institutionCif}
                    onChange={(e) =>
                      setClientForm((p) => ({ ...p, institutionCif: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Persona de contacto</Label>
                  <Input
                    value={clientForm.contactPersonName}
                    onChange={(e) =>
                      setClientForm((p) => ({ ...p, contactPersonName: e.target.value }))
                    }
                  />
                </div>
              </div>
            )}

            <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <Label className="text-xs">Información médica protegida (RGPD Art. 9)</Label>
              <textarea
                rows={2}
                value={clientForm.medicalInfoProtected}
                onChange={(e) =>
                  setClientForm((p) => ({ ...p, medicalInfoProtected: e.target.value }))
                }
                placeholder="Alergias, patologías o indicaciones de seguridad deportiva..."
                className="w-full rounded-lg border border-input bg-white px-3 py-2 text-xs"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">IBAN (SEPA)</Label>
                <Input
                  value={clientForm.iban}
                  onChange={(e) => setClientForm((p) => ({ ...p, iban: e.target.value }))}
                  placeholder="ES00..."
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Referencia Mandato SEPA</Label>
                <Input
                  value={clientForm.sepaMandateRef}
                  onChange={(e) =>
                    setClientForm((p) => ({ ...p, sepaMandateRef: e.target.value }))
                  }
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setFormDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={savingClient}>
                {savingClient ? 'Guardando...' : 'Guardar ficha CRM'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL CHECK-IN RÁPIDO QR */}
      <Dialog open={checkInOpen} onOpenChange={setCheckInOpen}>
        <DialogContent onClose={() => setCheckInOpen(false)} className="max-w-md">
          <DialogHeader>
            <DialogTitle>Check-in Rápido QR</DialogTitle>
            <DialogDescription>
              Valida cuota activa o descuenta 1 sesión de bono al registrar el acceso en sede.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleQuickCheckIn} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Sede de acceso</Label>
              <Select
                value={checkInVenueId}
                onChange={(e) => setCheckInVenueId(e.target.value)}
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Código Token QR (ej: QR-ET-CLIENT-001)</Label>
              <Input
                value={checkInToken}
                onChange={(e) => {
                  setCheckInToken(e.target.value);
                  if (e.target.value) setCheckInClientId('');
                }}
                placeholder="Escanea o introduce token QR..."
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">O selecciona cliente manualmente</Label>
              <Select
                value={checkInClientId}
                onChange={(e) => {
                  setCheckInClientId(e.target.value);
                  const c = clients.find((item) => item.id === e.target.value);
                  if (c) setCheckInToken(c.qrAccessToken);
                }}
              >
                <option value="">Seleccionar cliente...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.firstName} {c.lastName} ({c.qrAccessToken})
                  </option>
                ))}
              </Select>
            </div>

            {checkInResult && (
              <div
                className={cn(
                  'flex items-start gap-2 rounded-xl border p-3 text-xs font-medium',
                  checkInResult.granted
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900',
                )}
              >
                {checkInResult.granted ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{checkInResult.message}</span>
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => setCheckInOpen(false)}>
                Cerrar
              </Button>
              <Button type="submit" disabled={!checkInVenueId || (!checkInToken && !checkInClientId)}>
                Validar Acceso
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL QR CLIENTE */}
      <QrCodeModal
        open={qrModalOpen}
        onOpenChange={setQrModalOpen}
        title={
          selectedClient
            ? `${selectedClient.firstName} ${selectedClient.lastName}`
            : 'QR Socio'
        }
        subtitle="Token personal de control de acceso"
        value={selectedClient?.qrAccessToken || ''}
        fileName={selectedClient ? `qr-socio-${selectedClient.qrAccessToken}.png` : 'qr-socio.png'}
      />

      {/* MODAL VISTA PREVIA DOCUMENTO */}
      <Dialog open={Boolean(previewDoc)} onOpenChange={(open) => !open && setPreviewDoc(null)}>
        <DialogContent onClose={() => setPreviewDoc(null)} className="max-w-lg">
          {previewDoc && (
            <>
              <DialogHeader>
                <DialogTitle>{previewDoc.title}</DialogTitle>
                <DialogDescription>
                  Categoría: {previewDoc.category} · Origen: {previewDoc.source} · Estado:{' '}
                  {previewDoc.status}
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 space-y-3 text-xs">
                {previewDoc.fileUrl && (
                  <div className="overflow-hidden rounded-xl border bg-muted/20 p-2">
                    {previewDoc.fileUrl.startsWith('data:image/') ||
                    /\.(png|jpe?g|webp|gif)(\?|$)/i.test(previewDoc.fileUrl) ? (
                      <img
                        src={previewDoc.fileUrl}
                        alt={previewDoc.title}
                        className="mx-auto max-h-72 rounded object-contain"
                      />
                    ) : (
                      <p className="break-all font-mono text-[11px] text-muted-foreground">
                        Archivo adjunto: {previewDoc.fileUrl}
                      </p>
                    )}
                  </div>
                )}

                {previewDoc.signatureDataUrl && (
                  <div className="rounded-xl border bg-white p-3">
                    <p className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
                      Firma digital registrada
                      {previewDoc.signedByName ? ` (${previewDoc.signedByName})` : ''}
                    </p>
                    <img
                      src={previewDoc.signatureDataUrl}
                      alt="Firma digital"
                      className="mx-auto max-h-40 rounded border bg-white p-1"
                    />
                  </div>
                )}

                {!previewDoc.fileUrl && !previewDoc.signatureDataUrl && (
                  <div className="rounded-xl border bg-muted/30 p-3 text-muted-foreground">
                    Documento validado en el expediente del cliente sin adjunto binario externo.
                    Puedes descargar el resguardo en texto desde el botón inferior.
                  </div>
                )}

                {previewDoc.signedAt && (
                  <p className="text-muted-foreground">
                    Firmado el: {formatLocalDateTime(previewDoc.signedAt)}
                  </p>
                )}
                {previewDoc.notes && (
                  <p className="rounded-lg bg-muted/40 p-2.5 text-foreground">{previewDoc.notes}</p>
                )}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setPreviewDoc(null)}>
                  Cerrar
                </Button>
                <Button onClick={() => handleDownloadClientDoc(previewDoc)} className="gap-1.5">
                  <Download className="h-4 w-4" />
                  Descargar
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
