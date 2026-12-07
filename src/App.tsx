import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './core/auth/AuthContext';
import { ProtectedRoute } from './core/auth/ProtectedRoute';
import { ErrorBoundary } from './core/layout/ErrorBoundary';
import { TaskNotificationsProvider } from './core/notifications/TaskNotificationsContext';
import { ToolsProvider } from './core/registry/ToolsContext';
import { LoginPage } from './modules/auth/LoginPage';

const HubPage = lazy(() =>
  import('./modules/hub/HubPage').then((m) => ({ default: m.HubPage }))
);
const AdminPage = lazy(() =>
  import('./modules/admin/AdminPage').then((m) => ({ default: m.AdminPage }))
);

// Módulo DECATER (isolado e lazy-loaded)
const DecaterLayout = lazy(() =>
  import('./modules/decater/pages/DecaterLayout').then((m) => ({ default: m.DecaterLayout }))
);
const DecaterActivitiesPage = lazy(() =>
  import('./modules/decater/pages/DecaterActivitiesPage').then((m) => ({
    default: m.DecaterActivitiesPage,
  }))
);
const DecaterIndicatorsPage = lazy(() =>
  import('./modules/decater/pages/DecaterIndicatorsPage').then((m) => ({
    default: m.DecaterIndicatorsPage,
  }))
);
const DecaterToolsPage = lazy(() =>
  import('./modules/decater/pages/DecaterToolsPage').then((m) => ({ default: m.DecaterToolsPage }))
);
const DecaterDynamicToolPage = lazy(() =>
  import('./modules/decater/tools/cim/DecaterDynamicToolPage').then((m) => ({
    default: m.DecaterDynamicToolPage,
  }))
);
const CimModuleRoutes = lazy(() =>
  import('./modules/decater/tools/cim/CimModuleRoutes').then((m) => ({
    default: m.CimModuleRoutes,
  }))
);
const FileExplorerPage = lazy(() =>
  import('./modules/decater/tools/files/FileExplorerPage').then((m) => ({
    default: m.FileExplorerPage,
  }))
);

// Módulo DEGEO (isolado e lazy-loaded)
const DegeoLayout = lazy(() =>
  import('./modules/degeo/pages/DegeoLayout').then((m) => ({ default: m.DegeoLayout }))
);
const DegeoActivitiesPage = lazy(() =>
  import('./modules/degeo/pages/DegeoActivitiesPage').then((m) => ({
    default: m.DegeoActivitiesPage,
  }))
);
const DegeoIndicatorsPage = lazy(() =>
  import('./modules/degeo/pages/DegeoIndicatorsPage').then((m) => ({
    default: m.DegeoIndicatorsPage,
  }))
);
const DegeoToolsPage = lazy(() =>
  import('./modules/degeo/pages/DegeoToolsPage').then((m) => ({ default: m.DegeoToolsPage }))
);
const DegeoDynamicToolPage = lazy(() =>
  import('./modules/degeo/tools/DegeoDynamicToolPage').then((m) => ({
    default: m.DegeoDynamicToolPage,
  }))
);

const RouteLoader: React.FC = () => (
  <div
    role="status"
    aria-live="polite"
    className="min-h-screen flex flex-col items-center justify-center bg-surface-page gap-3 text-slate-600"
  >
    <div
      aria-hidden="true"
      className="h-10 w-10 rounded-full border-2 border-slate-200 border-t-brand-dark animate-spin"
    />
    <span className="text-sm font-medium">Carregando módulo...</span>
  </div>
);

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <TaskNotificationsProvider>
          <ToolsProvider>
            <BrowserRouter>
            <Suspense fallback={<RouteLoader />}>
              <Routes>
              {/* Autenticação */}
              <Route path="/login" element={<LoginPage />} />

              {/* Hub Departamental (painéis verticais dinâmicos por permissão) */}
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <HubPage />
                  </ProtectedRoute>
                }
              />

              {/* Painel Administrativo (exclusivo role === 'admin') */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requireAdmin>
                    <AdminPage />
                  </ProtectedRoute>
                }
              />

              {/* Módulo DECATER */}
              <Route
                path="/decater"
                element={
                  <ProtectedRoute department="decater">
                    <DecaterLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/decater/atividades" replace />} />
                <Route path="atividades" element={<DecaterActivitiesPage />} />
                <Route
                  path="indicadores"
                  element={
                    <ProtectedRoute department="decater" requireDirector>
                      <DecaterIndicatorsPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="ferramentas" element={<DecaterToolsPage />} />
                <Route path="ferramentas/cim/*" element={<CimModuleRoutes />} />
                <Route path="ferramentas/arquivos" element={<FileExplorerPage />} />
                <Route path="ferramentas/:slug" element={<DecaterDynamicToolPage />} />
              </Route>

              {/* Módulo DEGEO */}
              <Route
                path="/degeo"
                element={
                  <ProtectedRoute department="degeo">
                    <DegeoLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/degeo/atividades" replace />} />
                <Route path="atividades" element={<DegeoActivitiesPage />} />
                <Route
                  path="indicadores"
                  element={
                    <ProtectedRoute department="degeo" requireDirector>
                      <DegeoIndicatorsPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="ferramentas" element={<DegeoToolsPage />} />
                <Route path="ferramentas/arquivos" element={<FileExplorerPage />} />
                <Route path="ferramentas/:slug" element={<DegeoDynamicToolPage />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
            </BrowserRouter>
          </ToolsProvider>
        </TaskNotificationsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
