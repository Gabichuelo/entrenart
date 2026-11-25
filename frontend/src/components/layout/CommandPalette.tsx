import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  ClipboardCopy,
  Clock,
  Compass,
  FileEdit,
  FileSpreadsheet,
  Inbox,
  Landmark,
  LogOut,
  Plus,
  Receipt,
  Repeat,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { getNavItemsForRole } from '@/config/navigation';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from '@/lib/api';
import type { ClientProfile, Service, Venue } from '@/types/erp';
import { formatCurrency } from '@/lib/utils';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  venues: Venue[];
  services: Service[];
}

export function CommandPalette({
  open,
  onOpenChange,
  venues,
  services,
}: CommandPaletteProps) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [query, setQuery] = React.useState('');
  const [clients, setClients] = React.useState<ClientProfile[]>([]);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const canSearchClients =
    Boolean(user) &&
    (user!.role === 'SUPER_ADMIN' ||
      user!.role === 'ADMIN_RECEPCION' ||
      user!.role === 'TRABAJADOR');

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(!open);
      } else if (event.key === 'Escape' && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    let active = true;
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
      if (canSearchClients) {
        apiClient
          .listClients()
          .then((list) => {
            if (active) setClients(list);
          })
          .catch(() => {});
      }
    }
    return () => {
      active = false;
    };
  }, [open, canSearchClients]);

  if (!open || !user) return null;

  const q = query.trim().toLowerCase();
  const isAdmin = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_RECEPCION';
  const isInspector = user.role === 'INSPECTOR_LABORAL';

  const navItems = getNavItemsForRole(user.role).filter((item) => {
    if (!q) return true;
    return (
      item.label.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.keywords.some((kw) => kw.includes(q))
    );
  });

  const matchingVenues = venues.filter((v) => {
    if (!q) return true;
    return (
      v.name.toLowerCase().includes(q) ||
      v.code.toLowerCase().includes(q) ||
      (v.city ?? '').toLowerCase().includes(q)
    );
  });

  const matchingServices = services.filter((s) => {
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.code.toLowerCase().includes(q) ||
      (s.targetAudience ?? '').toLowerCase().includes(q) ||
      (s.venue?.name ?? '').toLowerCase().includes(q)
    );
  });

  const matchingClients = canSearchClients
    ? clients
        .filter((c) => {
          if (!q) return true;
          const haystack = `${c.firstName} ${c.lastName} ${c.dniNie || ''} ${c.phone || ''} ${c.email || ''} ${c.institutionName || ''} ${c.institutionCif || ''}`.toLowerCase();
          return haystack.includes(q);
        })
        .slice(0, q ? 12 : 5)
    : [];

  const quickActions = [
    ...(!isInspector
      ? [
          {
            id: 'open-calendar',
            label: 'Calendario Multi-Sede',
            hint: 'Fase 3',
            icon: CalendarDays,
            action: () => navigate('/calendario?tab=calendario'),
          },
        ]
      : []),
    ...(isAdmin || user.role === 'TRABAJADOR'
      ? [
          {
            id: 'open-monitor',
            label: 'Vista Monitor (Hoy)',
            hint: 'Asistencia móvil',
            icon: UserCheck,
            action: () => navigate('/calendario?tab=monitor'),
          },
          {
            id: 'open-clock',
            label: 'Fichar Jornada',
            hint: 'Control horario ITSS',
            icon: Clock,
            action: () => navigate('/fichaje'),
          },
          {
            id: 'open-hr',
            label: 'Portal RRHH',
            hint: 'Permisos, documentos y convenio',
            icon: Users,
            action: () => navigate('/rrhh'),
          },
        ]
      : []),
    ...(user.role === 'SUPER_ADMIN' || user.role === 'INSPECTOR_LABORAL'
      ? [
          {
            id: 'open-itss',
            label: 'Inspección Laboral ITSS',
            hint: 'Solo lectura RDL 8/2019',
            icon: ShieldCheck,
            action: () => navigate('/inspeccion-itss'),
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'open-billing',
            label: 'Facturación VERI*FACTU',
            hint: 'RD 1007/2023',
            icon: FileSpreadsheet,
            action: () => navigate('/facturacion'),
          },
          {
            id: 'open-sepa',
            label: 'Remesas SEPA (ISO 20022)',
            hint: 'pain.008.001.02',
            icon: Landmark,
            action: () => navigate('/facturacion?tab=sepa'),
          },
          {
            id: 'open-expenses',
            label: 'Gastos y Proveedores',
            hint: 'Por sede e IVA/IRPF',
            icon: Receipt,
            action: () => navigate('/gastos'),
          },
          {
            id: 'open-quarterly',
            label: 'Rentabilidad Trimestral',
            hint: 'T1-T4 IVA/IRPF',
            icon: TrendingUp,
            action: () => navigate('/gastos'),
          },
          {
            id: 'open-groups',
            label: 'Grupos Recurrentes',
            hint: 'Generar sesiones',
            icon: Repeat,
            action: () => navigate('/calendario?tab=grupos'),
          },
          {
            id: 'open-demands',
            label: 'Abrir Bandeja de Demandas (Kanban)',
            hint: 'Fase 2',
            icon: Inbox,
            action: () => navigate('/demandas'),
          },
          {
            id: 'open-builder',
            label: 'Constructor de Formularios Públicos',
            hint: 'Fase 2',
            icon: FileEdit,
            action: () => navigate('/demandas?tab=constructor'),
          },
          {
            id: 'open-crm',
            label: 'CRM Clientes, Firmas y Check-in QR',
            hint: 'Fase 2',
            icon: Users,
            action: () => navigate('/crm'),
          },
          {
            id: 'open-automations',
            label: 'Piloto Automático y Notificaciones Demo (Email/WhatsApp)',
            hint: 'Fase 6 Sandbox',
            icon: Zap,
            action: () => navigate('/automatizaciones'),
          },
          {
            id: 'new-venue',
            label: 'Crear nueva Sede',
            hint: 'Catálogo Multi-Sede',
            icon: Plus,
            action: () => navigate('/sedes-servicios?action=new-venue'),
          },
          {
            id: 'new-service',
            label: 'Crear nuevo Servicio',
            hint: 'Catálogo Multi-Sede',
            icon: Sparkles,
            action: () => navigate('/sedes-servicios?action=new-service'),
          },
        ]
      : []),
    ...(!isInspector
      ? [
          {
            id: 'copy-main-form',
            label: 'Copiar URL pública de inscripción (/f/entrenar-t-grupales)',
            hint: 'Portapapeles',
            icon: ClipboardCopy,
            action: () => {
              const url = `${window.location.origin}/f/entrenar-t-grupales`;
              navigator.clipboard?.writeText(url).catch(() => {});
            },
          },
        ]
      : []),
    {
      id: 'logout',
      label: 'Cerrar sesión actual',
      hint: user.email,
      icon: LogOut,
      action: () => {
        void logout();
      },
    },
  ].filter((item) => {
    if (!q) return true;
    return item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q);
  });

  const handleSelectVenue = (venue: Venue) => {
    onOpenChange(false);
    if (isAdmin) {
      navigate(`/sedes-servicios?venue=${encodeURIComponent(venue.id)}`);
    } else if (!isInspector) {
      navigate('/');
    }
  };

  const handleSelectService = (service: Service) => {
    onOpenChange(false);
    if (isAdmin) {
      navigate(`/sedes-servicios?q=${encodeURIComponent(service.name)}`);
    } else if (!isInspector) {
      navigate(`/f/${service.publicFormSlug}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Paleta de comandos y búsqueda global"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
        onClick={() => onOpenChange(false)}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border bg-card shadow-2xl">
        <div className="flex items-center gap-3 border-b px-4 py-3">
          <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar módulos, clientes CRM, las 5 sedes, servicios o acciones..."
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="hidden rounded border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-block">
            ESC
          </kbd>
        </div>

        <div className="max-h-[65vh] space-y-4 overflow-y-auto p-3">
          {navItems.length > 0 && (
            <section>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Módulos disponibles ({navItems.length})
              </p>
              <div className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        navigate(item.path);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-primary" />
                        <span>
                          <span className="font-medium text-foreground">{item.label}</span>
                          <span className="ml-2 hidden text-xs text-muted-foreground sm:inline">
                            {item.description}
                          </span>
                        </span>
                      </span>
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {item.phase}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {matchingVenues.length > 0 && (
            <section>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Sedes ({matchingVenues.length})
              </p>
              <div className="space-y-1">
                {matchingVenues.map((venue) => (
                  <button
                    key={venue.id}
                    type="button"
                    onClick={() => handleSelectVenue(venue)}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white shadow-sm"
                        style={{ backgroundColor: venue.colorHex }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-foreground">{venue.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Building2 className="h-3.5 w-3.5" />
                      {venue._count?.services ?? 0} servicios
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {matchingServices.length > 0 && (
            <section>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Servicios ({matchingServices.length})
              </p>
              <div className="space-y-1">
                {matchingServices.map((svc) => (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => handleSelectService(svc)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: svc.venue?.colorHex || '#F97316' }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{svc.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {svc.venue?.name} · {svc.durationMinutes} min · Aforo {svc.defaultCapacity}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-xs font-medium text-foreground">
                      <span>{formatCurrency(svc.basePrice)}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {matchingClients.length > 0 && (
            <section>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Clientes CRM ({matchingClients.length})
              </p>
              <div className="space-y-1">
                {matchingClients.map((client) => (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      navigate(`/crm?clientId=${encodeURIComponent(client.id)}`);
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Users className="h-4 w-4 shrink-0 text-orange-500" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {client.firstName} {client.lastName}
                          {client.institutionName ? ` · ${client.institutionName}` : ''}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {client.dniNie || client.institutionCif || 'Sin DNI/CIF'} ·{' '}
                          {client.phone || client.email || 'Sin contacto'}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {quickActions.length > 0 && (
            <section>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Acciones rápidas
              </p>
              <div className="space-y-1">
                {quickActions.map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        act.action();
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium text-foreground">{act.label}</span>
                      </span>
                      <span className="text-xs text-muted-foreground">{act.hint}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {navItems.length === 0 &&
            matchingVenues.length === 0 &&
            matchingServices.length === 0 &&
            matchingClients.length === 0 &&
            quickActions.length === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-center text-sm text-muted-foreground">
                <Compass className="mb-2 h-8 w-8 text-muted-foreground/50" />
                <p>No se encontraron resultados para «{query}».</p>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
