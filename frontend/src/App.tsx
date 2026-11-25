import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { canRoleAccessPath, getDefaultRouteForRole } from '@/config/navigation';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AutomationsPage } from '@/pages/AutomationsPage';
import { BillingVerifactuPage } from '@/pages/BillingVerifactuPage';
import { CalendarBookingsPage } from '@/pages/CalendarBookingsPage';
import { CrmClientsPage } from '@/pages/CrmClientsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { DemandsPage } from '@/pages/DemandsPage';
import { ExpensesSuppliersPage } from '@/pages/ExpensesSuppliersPage';
import { HrPortalPage } from '@/pages/HrPortalPage';
import { InspectionItssPage } from '@/pages/InspectionItssPage';
import { LoginPage } from '@/pages/LoginPage';
import { PublicFormPreviewPage } from '@/pages/PublicFormPreviewPage';
import { TimeClockPage } from '@/pages/TimeClockPage';
import { VenuesServicesPage } from '@/pages/VenuesServicesPage';

function ProtectedRoute({
  path,
  children,
}: {
  path: string;
  children: React.ReactNode;
}) {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Cargando sesión de ENTRENAR-T...
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (!canRoleAccessPath(user.role, path)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  return <>{children}</>;
}

function AuthenticatedShell() {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Cargando sesión de ENTRENAR-T...
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  return <AppLayout />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/f/:slug" element={<PublicFormPreviewPage />} />

          <Route element={<AuthenticatedShell />}>
            <Route
              path="/"
              element={
                <ProtectedRoute path="/">
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sedes-servicios"
              element={
                <ProtectedRoute path="/sedes-servicios">
                  <VenuesServicesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/demandas"
              element={
                <ProtectedRoute path="/demandas">
                  <DemandsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/crm"
              element={
                <ProtectedRoute path="/crm">
                  <CrmClientsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/calendario"
              element={
                <ProtectedRoute path="/calendario">
                  <CalendarBookingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fichaje"
              element={
                <ProtectedRoute path="/fichaje">
                  <TimeClockPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/rrhh"
              element={
                <ProtectedRoute path="/rrhh">
                  <HrPortalPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inspeccion-itss"
              element={
                <ProtectedRoute path="/inspeccion-itss">
                  <InspectionItssPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/facturacion"
              element={
                <ProtectedRoute path="/facturacion">
                  <BillingVerifactuPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/gastos"
              element={
                <ProtectedRoute path="/gastos">
                  <ExpensesSuppliersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/automatizaciones"
              element={
                <ProtectedRoute path="/automatizaciones">
                  <AutomationsPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
