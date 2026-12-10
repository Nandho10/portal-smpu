import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { PortalShell } from '../layout/PortalShell';
import { useAuth } from './AuthContext';
import { canAccessDepartment, canManageUsers, isDirector } from './rbac';
import type { DepartmentId } from '../types';

interface ProtectedRouteProps {
  children: React.ReactNode;
  department?: DepartmentId;
  requireAdmin?: boolean;
  requireDirector?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  department,
  requireAdmin = false,
  requireDirector = false,
}) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-screen flex flex-col items-center justify-center bg-surface-page gap-3 text-slate-600"
      >
        <div
          aria-hidden="true"
          className="h-10 w-10 rounded-full border-2 border-slate-200 border-t-brand-dark animate-spin"
        />
        <span className="text-sm font-medium">Verificando sessão...</span>
      </div>
    );
  }

  if (!user) {
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate to="/login" state={{ from: returnTo }} replace />;
  }

  if (requireAdmin && !canManageUsers(user)) {
    return <AccessDeniedView reason="Esta área é exclusiva para administradores do sistema." />;
  }

  if (requireDirector && !isDirector(user)) {
    return <AccessDeniedView reason="Os indicadores gerenciais são exclusivos para diretores." />;
  }

  if (department && !canAccessDepartment(user, department)) {
    return (
      <AccessDeniedView
        reason={`Seu perfil não possui permissão de acesso ao módulo ${department.toUpperCase()}.`}
      />
    );
  }

  return <>{children}</>;
};

const AccessDeniedView: React.FC<{ reason: string }> = ({ reason }) => (
  <PortalShell fullBleed>
    <main id="main-content" tabIndex={-1} className="flex-1 flex items-center justify-center px-4 py-12 outline-none">
      <div role="alert" className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
        <div className="w-12 h-12 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={24} aria-hidden="true" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Acesso Restrito</h1>
        <p className="text-sm text-slate-600 mt-2">{reason}</p>
        <Link
          to="/"
          className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[40px] px-5 py-2 mt-6 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-sm font-semibold transition-colors"
        >
          Voltar ao Portal
        </Link>
      </div>
    </main>
  </PortalShell>
);
