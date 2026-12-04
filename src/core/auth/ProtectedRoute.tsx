import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from './AuthContext';
import { canAccessDepartment, canManageUsers } from './rbac';
import type { DepartmentId } from '../types';

interface ProtectedRouteProps {
  children: React.ReactNode;
  department?: DepartmentId;
  requireAdmin?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  department,
  requireAdmin = false,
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
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireAdmin && !canManageUsers(user)) {
    return <AccessDeniedView reason="Esta área é exclusiva para administradores do sistema." />;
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
  <main className="min-h-[70vh] flex items-center justify-center px-4 py-12">
    <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
      <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mx-auto mb-4">
        <ShieldAlert size={24} aria-hidden="true" />
      </div>
      <h1 className="text-lg font-bold text-slate-900">Acesso Restrito</h1>
      <p className="text-sm text-slate-600 mt-2">{reason}</p>
      <a
        href="/"
        className="inline-flex items-center justify-center min-h-[40px] px-5 py-2 mt-6 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-sm font-semibold transition-colors"
      >
        Voltar ao Portal
      </a>
    </div>
  </main>
);
