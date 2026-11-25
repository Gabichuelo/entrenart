import * as React from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Dumbbell,
  LogOut,
  Menu,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { getNavItemsForRole } from '@/config/navigation';
import { useAuth } from '@/context/AuthContext';
import { ROLE_META } from '@/data/demoSeed';
import { apiClient } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Service, Venue } from '@/types/erp';

export function AppLayout() {
  const { user, isDemoMode, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const [venues, setVenues] = React.useState<Venue[]>([]);
  const [services, setServices] = React.useState<Service[]>([]);

  React.useEffect(() => {
    setMobileDrawerOpen(false);
  }, [location.pathname]);

  React.useEffect(() => {
    let active = true;
    if (!user) return;
    apiClient
      .getCatalog()
      .then((res) => {
        if (!active) return;
        setVenues(res.venues);
        setServices(res.services);
      })
      .catch(() => {
        // Fallback already handled inside apiClient
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;

  const navItems = getNavItemsForRole(user.role);
  const mobileItems = navItems.filter((item) => item.mobilePrimary).slice(0, 5);
  const roleInfo = ROLE_META[user.role];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-background pb-24 md:flex md:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-72 md:shrink-0 md:flex-col md:border-r md:bg-card">
        <div className="flex h-16 items-center gap-3 border-b px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 text-white shadow-sm">
            <Dumbbell className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-foreground">
              ENTRENAR-T
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              ERP Deportivo Integral
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Navegación principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.path;
            return (
              <NavLink
                key={item.id}
                to={item.path}
                className={cn(
                  'flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-orange-50 text-orange-700 ring-1 ring-orange-200'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon className={cn('h-4 w-4 shrink-0', active && 'text-orange-600')} />
                  <span className="truncate">{item.label}</span>
                </span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t p-3">
          <div className="rounded-xl bg-muted/60 p-3">
            <p className="truncate text-xs font-semibold text-foreground">
              {user.firstName} {user.lastName}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
            <div className="mt-2">
              <span
                className={cn(
                  'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                  roleInfo.badgeClass,
                )}
              >
                {roleInfo.shortLabel}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-4 px-4 md:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setMobileDrawerOpen(true)}
                className="h-9 w-9 shrink-0 md:hidden"
                aria-label="Menú / Módulos"
                title="Menú / Módulos"
              >
                <Menu className="h-4 w-4" />
              </Button>

              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500 text-white md:hidden">
                <Dumbbell className="h-4 w-4" />
              </div>

              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex h-9 w-full max-w-sm min-w-0 items-center gap-2 rounded-lg border bg-background px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span className="text-xs sm:hidden">Buscar...</span>
                <span className="hidden truncate sm:inline sm:text-sm">
                  Buscar en ENTRENAR-T...
                </span>
                <kbd className="ml-auto hidden whitespace-nowrap rounded border bg-muted px-1.5 py-0.5 text-[10px] font-semibold sm:inline-block">
                  Ctrl K
                </kbd>
              </button>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {isDemoMode && (
                <Badge
                  variant="warning"
                  className="hidden gap-1.5 border-amber-300 bg-amber-50 text-amber-900 sm:inline-flex"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  Modo Vista Previa (Sin BD conectada)
                </Badge>
              )}

              {user.role === 'INSPECTOR_LABORAL' && (
                <Badge variant="outline" className="hidden gap-1 border-amber-300 text-amber-900 lg:inline-flex">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Solo lectura ITSS
                </Badge>
              )}

              <span
                className={cn(
                  'hidden rounded-full border px-2.5 py-1 text-xs font-semibold sm:inline-flex',
                  roleInfo.badgeClass,
                )}
              >
                {roleInfo.label}
              </span>

              <Separator orientation="vertical" className="hidden h-5 sm:block" />

              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="gap-1.5"
                title="Cerrar sesión"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Cerrar sesión</span>
              </Button>
            </div>
          </div>

          {/* Mobile Demo Indicator Banner */}
          {isDemoMode && (
            <div className="flex items-center justify-center gap-2 border-t border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 sm:hidden">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>Modo Vista Previa (Sin BD conectada)</span>
            </div>
          )}
        </header>

        <main className="flex-1 p-4 md:p-6">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur md:hidden"
        aria-label="Navegación móvil"
      >
        <div
          className="grid h-16"
          style={{ gridTemplateColumns: `repeat(${Math.max(mobileItems.length, 1)}, minmax(0, 1fr))` }}
        >
          {mobileItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.path;
            return (
              <NavLink
                key={item.id}
                to={item.path}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors',
                  active ? 'text-orange-600' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Mobile Modules Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Módulos ENTRENAR-T"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r bg-card shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500 text-white">
                  <Dumbbell className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-bold leading-none text-foreground">ENTRENAR-T</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">Módulos disponibles</p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Cerrar menú"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Menú completo móvil">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.path;
                return (
                  <NavLink
                    key={item.id}
                    to={item.path}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                      active
                        ? 'bg-orange-50 text-orange-700 ring-1 ring-orange-200'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', active && 'text-orange-600')} />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="space-y-3 border-t p-3">
              <div className="rounded-xl bg-muted/60 p-3">
                <p className="truncate text-xs font-semibold text-foreground">
                  {user.firstName} {user.lastName}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
                <div className="mt-2">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                      roleInfo.badgeClass,
                    )}
                  >
                    {roleInfo.shortLabel}
                  </span>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  void handleLogout();
                }}
                className="w-full gap-1.5"
              >
                <LogOut className="h-4 w-4" />
                Cerrar sesión
              </Button>
            </div>
          </aside>
        </div>
      )}

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        venues={venues}
        services={services}
      />
    </div>
  );
}
