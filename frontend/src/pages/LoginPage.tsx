import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Dumbbell, KeyRound, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getDefaultRouteForRole } from '@/config/navigation';
import { useAuth } from '@/context/AuthContext';
import { DEMO_ACCOUNTS, ROLE_META } from '@/data/demoSeed';
import { cn } from '@/lib/utils';

export function LoginPage() {
  const { login, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = React.useState('direccion@entrenar-t.es');
  const [password, setPassword] = React.useState('EntrenarT2026!');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (isAuthenticated && user) {
      navigate(getDefaultRouteForRole(user.role), { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const loggedUser = await login(email, password);
      navigate(getDefaultRouteForRole(loggedUser.role), { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión. Verifica tus credenciales.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickFill = (accountEmail: string, accountPassword: string) => {
    setEmail(accountEmail);
    setPassword(accountPassword);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 px-4 py-8 text-slate-50">
      <div className="mx-auto grid max-w-5xl items-center gap-8 lg:grid-cols-12">
        {/* Left Brand & Context */}
        <div className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-xs font-medium text-orange-300">
            <Sparkles className="h-3.5 w-3.5" />
            ERP Deportivo Integral · Multi-Sede
          </div>

          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500 text-white shadow-lg shadow-orange-500/25">
              <Dumbbell className="h-8 w-8" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-white">ENTRENAR-T</h1>
              <p className="text-sm text-slate-300">
                Gestión Deportiva, Control Horario ITSS y Facturación VERI*FACTU
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-300">
            Plataforma unificada para las 5 sedes de entrenamiento, actividades acuáticas en
            Piscina Los Planos, grupos en Centro Cultural San Julián, preparación de oposiciones y
            servicios institucionales.
          </p>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <p className="font-semibold text-white">5 Sedes · 11 Servicios</p>
              <p className="mt-1 text-slate-400">
                Reglas de aforo, IVA, cancelación, RGPD médico y tutores legales.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <p className="font-semibold text-white">Cumplimiento Normativo</p>
              <p className="mt-1 text-slate-400">
                Registro horario inmutable RDL 8/2019 e ISO/SHA-256 VERI*FACTU.
              </p>
            </div>
          </div>
        </div>

        {/* Right Login Card */}
        <Card className="border-slate-200 bg-white text-slate-900 shadow-2xl lg:col-span-6">
          <CardHeader>
            <CardTitle className="text-xl">Acceso al ERP ENTRENAR-T</CardTitle>
            <CardDescription>
              Introduce tus credenciales o selecciona un perfil demo para probar cada rol RBAC.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Correo electrónico</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-9"
                    placeholder="usuario@entrenar-t.es"
                    autoComplete="email"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">Contraseña</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                {submitting ? 'Verificando acceso...' : 'Iniciar sesión'}
              </Button>
            </form>

            <div className="space-y-2.5 border-t pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <KeyRound className="h-3.5 w-3.5 text-orange-500" />
                  Rellenado rápido de credenciales demo
                </span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  EntrenarT2026!
                </Badge>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((acc) => {
                  const meta = ROLE_META[acc.user.role];
                  const selected = email.toLowerCase() === acc.user.email.toLowerCase();
                  return (
                    <button
                      key={acc.user.id}
                      type="button"
                      onClick={() => handleQuickFill(acc.user.email, acc.password)}
                      className={cn(
                        'flex flex-col items-start rounded-xl border p-2.5 text-left transition-all hover:border-orange-300 hover:bg-orange-50/50',
                        selected
                          ? 'border-orange-500 bg-orange-50/70 ring-1 ring-orange-400'
                          : 'border-slate-200 bg-slate-50/50',
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                            meta.badgeClass,
                          )}
                        >
                          {meta.shortLabel}
                        </span>
                        {acc.user.role === 'INSPECTOR_LABORAL' && (
                          <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                        )}
                      </div>
                      <span className="mt-1.5 truncate text-xs font-medium text-slate-900">
                        {acc.user.email}
                      </span>
                      <span className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                        {acc.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
