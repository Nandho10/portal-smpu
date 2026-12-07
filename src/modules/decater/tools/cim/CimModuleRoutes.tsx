import React, { Suspense, lazy } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../../../../core/auth/AuthContext';
import { canAccessTool, canViewIndicators } from '../../../../core/auth/rbac';
import { useTools } from '../../../../core/registry/ToolsContext';
import { EmbeddedToolView } from '../../../../shared/components/EmbeddedToolView';

const CimListPage = lazy(() => import('./CimListPage'));
const CimFormPage = lazy(() => import('./CimFormPage'));
const CimDashboardPage = lazy(() =>
  import('./CimDashboardPage').then((m) => ({ default: m.CimDashboardPage }))
);

const CimLoader: React.FC = () => (
  <div
    role="status"
    aria-live="polite"
    className="py-20 flex flex-col items-center justify-center gap-3 text-slate-600 bg-white rounded-2xl border border-slate-200"
  >
    <div
      aria-hidden="true"
      className="h-9 w-9 rounded-full border-2 border-slate-200 border-t-brand-dark animate-spin"
    />
    <span className="text-sm font-medium">Carregando módulo CIM...</span>
  </div>
);

/**
 * Roteador autocontido do submódulo CIM (Censo Imobiliário Municipal).
 * Respeita o catálogo modular de ferramentas (pode ser desativado ou alternado
 * para modo embed pelo Painel Administrativo sem tocar no núcleo do Portal).
 */
export const CimModuleRoutes: React.FC = () => {
  const { user } = useAuth();
  const { getDepartmentTools } = useTools();
  const cimTool = getDepartmentTools('decater', true).find((t) => t.slug === 'cim');

  if (cimTool && !canAccessTool(user, cimTool)) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <h2 className="text-base font-bold text-slate-900">Ferramenta temporariamente desativada</h2>
        <p className="text-sm text-slate-600 mt-1">
          O módulo CIM está desabilitado no Catálogo de Ferramentas ou restrito para o seu perfil.
        </p>
        <Link
          to="/decater/ferramentas"
          className="inline-flex items-center justify-center min-h-[38px] px-4 py-2 mt-4 rounded-xl bg-brand-dark text-white text-xs font-bold"
        >
          Voltar às Ferramentas
        </Link>
      </div>
    );
  }

  // Se o administrador explicitamente alternar o CIM para modo 'embed', respeita a configuração
  if (cimTool && cimTool.integrationMode === 'embed') {
    return (
      <EmbeddedToolView
        tool={cimTool}
        backPath="/decater/ferramentas"
        integrationNote="Modo embutido ativo (configurado no Painel Administrativo)."
      />
    );
  }

  return (
    <Suspense fallback={<CimLoader />}>
      <Routes>
        <Route index element={<CimListPage />} />
        <Route
          path="dashboard"
          element={
            canViewIndicators(user) ? (
              <CimDashboardPage />
            ) : (
              <Navigate to="/decater/ferramentas/cim" replace />
            )
          }
        />
        <Route path="form" element={<CimFormPage />} />
        <Route path="*" element={<Navigate to="/decater/ferramentas/cim" replace />} />
      </Routes>
    </Suspense>
  );
};
