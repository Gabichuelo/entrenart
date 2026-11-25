import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Baby,
  Building2,
  Check,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FileEdit,
  HeartPulse,
  Inbox,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { QrCodeModal } from '@/components/shared/QrCodeModal';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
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
import { Tooltip } from '@/components/ui/tooltip';
import { useAuth } from '@/context/AuthContext';
import { VENUE_TYPE_LABELS } from '@/data/demoSeed';
import { apiClient } from '@/lib/api';
import { cn, formatCurrency, slugify } from '@/lib/utils';
import type {
  CreateServicePayload,
  CreateVenuePayload,
  Service,
  Venue,
  VenueType,
} from '@/types/erp';

const DEFAULT_VENUE_FORM: CreateVenuePayload = {
  code: '',
  name: '',
  slug: '',
  type: 'TRAINING_CENTER',
  colorHex: '#F97316',
  address: '',
  city: 'Teruel',
  description: '',
  publicFormSlug: '',
  isActive: true,
};

const DEFAULT_SERVICE_FORM: CreateServicePayload = {
  venueId: '',
  code: '',
  name: '',
  slug: '',
  description: '',
  targetAudience: '',
  defaultCapacity: 10,
  durationMinutes: 60,
  basePrice: 45,
  taxRate: 21,
  cancellationHours: 24,
  requiresMedicalInfo: false,
  requiresLegalGuardian: false,
  publicFormSlug: '',
  isActive: true,
};

export function VenuesServicesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [venues, setVenues] = React.useState<Venue[]>([]);
  const [services, setServices] = React.useState<Service[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [selectedVenueId, setSelectedVenueId] = React.useState<string>(
    () => searchParams.get('venue') || 'ALL',
  );
  const [searchQuery, setSearchQuery] = React.useState<string>(
    () => searchParams.get('q') || '',
  );
  const [copiedSlug, setCopiedSlug] = React.useState<string | null>(null);

  // QR Modal
  const [qrService, setQrService] = React.useState<Service | null>(null);

  // Venue Dialog
  const [venueDialogOpen, setVenueDialogOpen] = React.useState(false);
  const [editingVenue, setEditingVenue] = React.useState<Venue | null>(null);
  const [venueForm, setVenueForm] = React.useState<CreateVenuePayload>(DEFAULT_VENUE_FORM);
  const [savingVenue, setSavingVenue] = React.useState(false);

  // Service Dialog
  const [serviceDialogOpen, setServiceDialogOpen] = React.useState(false);
  const [editingService, setEditingService] = React.useState<Service | null>(null);
  const [serviceForm, setServiceForm] = React.useState<CreateServicePayload>(DEFAULT_SERVICE_FORM);
  const [savingService, setSavingService] = React.useState(false);

  const canManage = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN_RECEPCION';

  const loadCatalog = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getCatalog();
      setVenues(data.venues);
      setServices(data.services);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar sedes y servicios');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  React.useEffect(() => {
    const venueParam = searchParams.get('venue');
    const qParam = searchParams.get('q');
    const actionParam = searchParams.get('action');

    if (venueParam) setSelectedVenueId(venueParam);
    if (qParam !== null) setSearchQuery(qParam);

    if (actionParam === 'new-venue' && canManage) {
      openCreateVenue();
      setSearchParams({}, { replace: true });
    } else if (actionParam === 'new-service' && canManage && venues.length > 0) {
      openCreateService();
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, canManage, venues.length]);

  const openCreateVenue = () => {
    setEditingVenue(null);
    setVenueForm(DEFAULT_VENUE_FORM);
    setVenueDialogOpen(true);
  };

  const openEditVenue = (venue: Venue) => {
    setEditingVenue(venue);
    setVenueForm({
      code: venue.code,
      name: venue.name,
      slug: venue.slug,
      type: venue.type,
      colorHex: venue.colorHex,
      address: venue.address ?? '',
      city: venue.city ?? '',
      description: venue.description ?? '',
      publicFormSlug: venue.publicFormSlug,
      isActive: venue.isActive,
      sortOrder: venue.sortOrder,
    });
    setVenueDialogOpen(true);
  };

  const openCreateService = () => {
    setEditingService(null);
    setServiceForm({
      ...DEFAULT_SERVICE_FORM,
      venueId: selectedVenueId !== 'ALL' ? selectedVenueId : venues[0]?.id || '',
    });
    setServiceDialogOpen(true);
  };

  const openEditService = (svc: Service) => {
    setEditingService(svc);
    setServiceForm({
      venueId: svc.venueId,
      code: svc.code,
      name: svc.name,
      slug: svc.slug,
      description: svc.description ?? '',
      targetAudience: svc.targetAudience ?? '',
      defaultCapacity: svc.defaultCapacity,
      durationMinutes: svc.durationMinutes,
      basePrice: Number(svc.basePrice),
      taxRate: Number(svc.taxRate),
      cancellationHours: svc.cancellationHours,
      requiresMedicalInfo: svc.requiresMedicalInfo,
      requiresLegalGuardian: svc.requiresLegalGuardian,
      publicFormSlug: svc.publicFormSlug,
      isActive: svc.isActive,
      sortOrder: svc.sortOrder,
    });
    setServiceDialogOpen(true);
  };

  const handleSaveVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVenue(true);
    setError(null);
    try {
      const normalizedSlug = venueForm.slug.trim() || slugify(venueForm.name);
      const payload: CreateVenuePayload = {
        ...venueForm,
        code: venueForm.code.trim().toUpperCase(),
        slug: normalizedSlug,
        publicFormSlug: venueForm.publicFormSlug.trim() || normalizedSlug,
      };
      if (editingVenue) {
        await apiClient.updateVenue(editingVenue.id, payload);
      } else {
        await apiClient.createVenue(payload);
      }
      setVenueDialogOpen(false);
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la sede');
    } finally {
      setSavingVenue(false);
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingService(true);
    setError(null);
    try {
      const normalizedSlug = serviceForm.slug.trim() || slugify(serviceForm.name);
      const payload: CreateServicePayload = {
        ...serviceForm,
        code: serviceForm.code.trim().toUpperCase(),
        slug: normalizedSlug,
        publicFormSlug: serviceForm.publicFormSlug.trim() || normalizedSlug,
        defaultCapacity: Number(serviceForm.defaultCapacity),
        durationMinutes: Number(serviceForm.durationMinutes),
        basePrice: Number(serviceForm.basePrice),
        taxRate: Number(serviceForm.taxRate),
        cancellationHours: Number(serviceForm.cancellationHours),
      };
      if (editingService) {
        await apiClient.updateService(editingService.id, payload);
      } else {
        await apiClient.createService(payload);
      }
      setServiceDialogOpen(false);
      await loadCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el servicio');
    } finally {
      setSavingService(false);
    }
  };

  const handleCopyPublicUrl = async (publicSlug: string) => {
    const url = `${window.location.origin}/f/${publicSlug}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback silent
    }
    setCopiedSlug(publicSlug);
    window.setTimeout(() => {
      setCopiedSlug((prev) => (prev === publicSlug ? null : prev));
    }, 2000);
  };

  const filteredServices = services.filter((svc) => {
    const matchesVenue = selectedVenueId === 'ALL' || svc.venueId === selectedVenueId;
    if (!matchesVenue) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      svc.name.toLowerCase().includes(q) ||
      svc.code.toLowerCase().includes(q) ||
      (svc.description ?? '').toLowerCase().includes(q) ||
      (svc.targetAudience ?? '').toLowerCase().includes(q) ||
      (svc.venue?.name ?? '').toLowerCase().includes(q)
    );
  });

  const activeVenueObj = venues.find((v) => v.id === selectedVenueId) || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Catálogo Multi-Sede y Servicios
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Gestión de las {venues.length} sedes, tarifas con IVA, aforos, QR descargable y enlaces públicos{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">/f/:slug</code>.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={openCreateVenue} className="gap-1.5">
              <Building2 className="h-4 w-4" />
              Nueva Sede
            </Button>
            <Button onClick={openCreateService} className="gap-1.5" disabled={venues.length === 0}>
              <Plus className="h-4 w-4" />
              Nuevo Servicio
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Venue Filter Chips & Search */}
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedVenueId('ALL')}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                selectedVenueId === 'ALL'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-border bg-background text-muted-foreground hover:bg-muted',
              )}
            >
              Todas las sedes
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">
                {services.length}
              </span>
            </button>

            {venues.map((venue) => {
              const selected = selectedVenueId === venue.id;
              const count = services.filter((s) => s.venueId === venue.id).length;
              return (
                <div key={venue.id} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedVenueId(venue.id)}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                        : 'border-border bg-background text-foreground hover:bg-muted',
                    )}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: venue.colorHex }}
                      aria-hidden="true"
                    />
                    <span className="max-w-[200px] truncate">{venue.name}</span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px]',
                        selected ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {count}
                    </span>
                  </button>
                  {canManage && selected && (
                    <Tooltip content="Editar sede seleccionada">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-full"
                        onClick={() => openEditVenue(venue)}
                        aria-label={`Editar sede ${venue.name}`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                    </Tooltip>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar servicio por nombre, código, público objetivo o sede..."
                className="pl-9"
              />
            </div>

            {activeVenueObj && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: activeVenueObj.colorHex }}
                />
                <span>{VENUE_TYPE_LABELS[activeVenueObj.type]}</span>
                {canManage && (
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() => openEditVenue(activeVenueObj)}
                  >
                    Editar sede
                  </Button>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Services Grid */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="h-56 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : filteredServices.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Sparkles className="mb-3 h-8 w-8 text-muted-foreground/60" />
            <p className="text-sm font-semibold text-foreground">
              No hay servicios que coincidan con tu filtro
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Prueba cambiando la sede seleccionada o limpiando el buscador.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredServices.map((svc) => {
            const venueColor = svc.venue?.colorHex || '#F97316';
            const totalWithVat = Number(svc.basePrice) * (1 + Number(svc.taxRate) / 100);
            const isCopied = copiedSlug === svc.publicFormSlug;

            return (
              <Card key={svc.id} className="flex flex-col overflow-hidden transition-shadow hover:shadow-md">
                <div className="h-1.5 w-full" style={{ backgroundColor: venueColor }} />
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            borderColor: `${venueColor}44`,
                            backgroundColor: `${venueColor}14`,
                            color: '#0F172A',
                          }}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: venueColor }}
                          />
                          {svc.venue?.name || 'Sede'}
                        </span>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {svc.code}
                        </Badge>
                      </div>
                      <CardTitle className="pt-1 text-base leading-snug">{svc.name}</CardTitle>
                    </div>

                    {canManage && (
                      <Tooltip content="Editar servicio">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditService(svc)}
                          aria-label={`Editar ${svc.name}`}
                        >
                          <Edit3 className="h-4 w-4" />
                        </Button>
                      </Tooltip>
                    )}
                  </div>
                  {svc.targetAudience && (
                    <CardDescription className="text-xs">
                      Público: {svc.targetAudience}
                    </CardDescription>
                  )}
                </CardHeader>

                <CardContent className="flex flex-1 flex-col justify-between space-y-4">
                  {svc.description && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {svc.description}
                    </p>
                  )}

                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-3 text-xs sm:grid-cols-4">
                      <div>
                        <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Users className="h-3 w-3" /> Aforo
                        </span>
                        <p className="mt-0.5 font-semibold text-foreground">
                          {svc.defaultCapacity} plazas
                        </p>
                      </div>
                      <div>
                        <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock className="h-3 w-3" /> Duración
                        </span>
                        <p className="mt-0.5 font-semibold text-foreground">
                          {svc.durationMinutes} min
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-muted-foreground">Precio + IVA</span>
                        <p className="mt-0.5 font-semibold text-foreground">
                          {formatCurrency(svc.basePrice)} + {Number(svc.taxRate)}%
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          Total: {formatCurrency(totalWithVat)}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] text-muted-foreground">Cancelación</span>
                        <p className="mt-0.5 font-semibold text-foreground">
                          {svc.cancellationHours}h antes
                        </p>
                      </div>
                    </div>

                    {(svc.requiresMedicalInfo || svc.requiresLegalGuardian) && (
                      <div className="flex flex-wrap gap-2">
                        {svc.requiresLegalGuardian && (
                          <Badge variant="info" className="gap-1">
                            <Baby className="h-3.5 w-3.5" />
                            Requiere Tutor Legal (Menores)
                          </Badge>
                        )}
                        {svc.requiresMedicalInfo && (
                          <Badge variant="warning" className="gap-1">
                            <HeartPulse className="h-3.5 w-3.5" />
                            Datos Médicos Protegidos (RGPD)
                          </Badge>
                        )}
                      </div>
                    )}

                    {/* Acciones Fase 2: QR / Enlace Público, Constructor y Demandas */}
                    <div className="space-y-2 border-t pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <code className="rounded bg-muted px-2 py-1 text-[11px] text-muted-foreground">
                          /f/{svc.publicFormSlug}
                        </code>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setQrService(svc)}
                            className="gap-1.5 text-xs"
                          >
                            <QrCode className="h-3.5 w-3.5 text-orange-600" />
                            QR / Enlace Público
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCopyPublicUrl(svc.publicFormSlug)}
                            className="gap-1 text-xs"
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                Copiada
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                Copiar
                              </>
                            )}
                          </Button>
                          <Link
                            to={`/f/${svc.publicFormSlug}`}
                            className={cn(
                              buttonVariants({ variant: 'ghost', size: 'sm' }),
                              'gap-1 text-xs',
                            )}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Abrir
                          </Link>
                        </div>
                      </div>

                      {canManage && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="gap-1.5 text-xs"
                            onClick={() =>
                              navigate(`/demandas?tab=constructor&serviceId=${svc.id}`)
                            }
                          >
                            <FileEdit className="h-3.5 w-3.5" />
                            Configurar Formulario
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 text-xs"
                            onClick={() => navigate(`/demandas?serviceId=${svc.id}`)}
                          >
                            <Inbox className="h-3.5 w-3.5" />
                            Demandas del servicio
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal QR / Enlace Público */}
      <QrCodeModal
        open={Boolean(qrService)}
        onOpenChange={(open) => !open && setQrService(null)}
        title={qrService?.name || 'QR Formulario Público'}
        subtitle={qrService?.venue?.name}
        value={qrService ? `${window.location.origin}/f/${qrService.publicFormSlug}` : ''}
        fileName={qrService ? `qr-${qrService.publicFormSlug}.png` : 'qr-servicio.png'}
        shareMessage={
          qrService
            ? `Solicita plaza en ${qrService.name} (${qrService.venue?.name || 'ENTRENAR-T'}): ${window.location.origin}/f/${qrService.publicFormSlug}`
            : undefined
        }
      />

      {/* Dialog Crear / Editar Sede */}
      <Dialog open={venueDialogOpen} onOpenChange={setVenueDialogOpen}>
        <DialogContent onClose={() => setVenueDialogOpen(false)}>
          <DialogHeader>
            <DialogTitle>{editingVenue ? 'Editar Sede' : 'Nueva Sede ENTRENAR-T'}</DialogTitle>
            <DialogDescription>
              Configura el código, tipo de instalación, color identificativo y slug público.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveVenue} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="venue-name">Nombre de la sede</Label>
                <Input
                  id="venue-name"
                  required
                  value={venueForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setVenueForm((prev) => ({
                      ...prev,
                      name,
                      slug: editingVenue ? prev.slug : slugify(name),
                      publicFormSlug: editingVenue ? prev.publicFormSlug : slugify(name),
                    }));
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="venue-code">Código único</Label>
                <Input
                  id="venue-code"
                  required
                  value={venueForm.code}
                  onChange={(e) => setVenueForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="EJ: ENTRENAR_T"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="venue-type">Tipo de sede</Label>
                <Select
                  id="venue-type"
                  value={venueForm.type}
                  onChange={(e) =>
                    setVenueForm((p) => ({ ...p, type: e.target.value as VenueType }))
                  }
                >
                  {Object.entries(VENUE_TYPE_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="venue-color">Color identificativo (Hex)</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={venueForm.colorHex}
                    onChange={(e) => setVenueForm((p) => ({ ...p, colorHex: e.target.value }))}
                    className="h-10 w-12 cursor-pointer rounded-lg border border-input bg-background p-1"
                    aria-label="Selector de color de sede"
                  />
                  <Input
                    id="venue-color"
                    required
                    value={venueForm.colorHex}
                    onChange={(e) => setVenueForm((p) => ({ ...p, colorHex: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="venue-city">Localidad</Label>
                <Input
                  id="venue-city"
                  value={venueForm.city || ''}
                  onChange={(e) => setVenueForm((p) => ({ ...p, city: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="venue-slug">Slug formulario público</Label>
                <Input
                  id="venue-slug"
                  required
                  value={venueForm.publicFormSlug}
                  onChange={(e) =>
                    setVenueForm((p) => ({
                      ...p,
                      slug: e.target.value,
                      publicFormSlug: e.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="venue-desc">Descripción</Label>
              <Input
                id="venue-desc"
                value={venueForm.description || ''}
                onChange={(e) => setVenueForm((p) => ({ ...p, description: e.target.value }))}
              />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setVenueDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={savingVenue}>
                {savingVenue ? 'Guardando...' : editingVenue ? 'Guardar cambios' : 'Crear Sede'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Crear / Editar Servicio */}
      <Dialog open={serviceDialogOpen} onOpenChange={setServiceDialogOpen}>
        <DialogContent onClose={() => setServiceDialogOpen(false)}>
          <DialogHeader>
            <DialogTitle>
              {editingService ? 'Editar Servicio' : 'Nuevo Servicio Deportivo'}
            </DialogTitle>
            <DialogDescription>
              Define la sede asociada, tarifa base, IVA, aforo, cancelación y requisitos RGPD.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveService} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="svc-venue">Sede</Label>
              <Select
                id="svc-venue"
                required
                value={serviceForm.venueId}
                onChange={(e) => setServiceForm((p) => ({ ...p, venueId: e.target.value }))}
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="svc-name">Nombre del servicio</Label>
                <Input
                  id="svc-name"
                  required
                  value={serviceForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setServiceForm((p) => ({
                      ...p,
                      name,
                      slug: editingService ? p.slug : slugify(name),
                      publicFormSlug: editingService ? p.publicFormSlug : slugify(name),
                    }));
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="svc-code">Código</Label>
                <Input
                  id="svc-code"
                  required
                  value={serviceForm.code}
                  onChange={(e) => setServiceForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="EJ: ET-GRUPAL"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="svc-capacity">Aforo</Label>
                <Input
                  id="svc-capacity"
                  type="number"
                  min={1}
                  required
                  value={serviceForm.defaultCapacity}
                  onChange={(e) =>
                    setServiceForm((p) => ({ ...p, defaultCapacity: Number(e.target.value) }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="svc-duration">Duración (min)</Label>
                <Input
                  id="svc-duration"
                  type="number"
                  min={10}
                  required
                  value={serviceForm.durationMinutes}
                  onChange={(e) =>
                    setServiceForm((p) => ({ ...p, durationMinutes: Number(e.target.value) }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="svc-price">Base (€)</Label>
                <Input
                  id="svc-price"
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={serviceForm.basePrice}
                  onChange={(e) =>
                    setServiceForm((p) => ({ ...p, basePrice: Number(e.target.value) }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="svc-tax">IVA (%)</Label>
                <Input
                  id="svc-tax"
                  type="number"
                  min={0}
                  max={21}
                  step="0.5"
                  required
                  value={serviceForm.taxRate}
                  onChange={(e) =>
                    setServiceForm((p) => ({ ...p, taxRate: Number(e.target.value) }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="svc-cancel">Cancelación previa (horas)</Label>
                <Input
                  id="svc-cancel"
                  type="number"
                  min={0}
                  required
                  value={serviceForm.cancellationHours}
                  onChange={(e) =>
                    setServiceForm((p) => ({ ...p, cancellationHours: Number(e.target.value) }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="svc-slug">Slug público (/f/:slug)</Label>
                <Input
                  id="svc-slug"
                  required
                  value={serviceForm.publicFormSlug}
                  onChange={(e) =>
                    setServiceForm((p) => ({
                      ...p,
                      slug: e.target.value,
                      publicFormSlug: e.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="svc-audience">Público objetivo</Label>
              <Input
                id="svc-audience"
                value={serviceForm.targetAudience || ''}
                onChange={(e) =>
                  setServiceForm((p) => ({ ...p, targetAudience: e.target.value }))
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="svc-desc">Descripción</Label>
              <Input
                id="svc-desc"
                value={serviceForm.description || ''}
                onChange={(e) => setServiceForm((p) => ({ ...p, description: e.target.value }))}
              />
            </div>

            <div className="flex flex-col gap-2 rounded-xl border bg-muted/40 p-3 text-sm sm:flex-row sm:gap-6">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={serviceForm.requiresLegalGuardian}
                  onChange={(e) =>
                    setServiceForm((p) => ({ ...p, requiresLegalGuardian: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-input accent-orange-500"
                />
                <span>Requiere tutor legal (menores)</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={serviceForm.requiresMedicalInfo}
                  onChange={(e) =>
                    setServiceForm((p) => ({ ...p, requiresMedicalInfo: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-input accent-orange-500"
                />
                <span>Requiere información médica (RGPD)</span>
              </label>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setServiceDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={savingService}>
                {savingService
                  ? 'Guardando...'
                  : editingService
                    ? 'Guardar cambios'
                    : 'Crear Servicio'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
