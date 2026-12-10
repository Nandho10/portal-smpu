import React from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Puzzle } from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import { canAccessTool, canManageUsers } from '../../core/auth/rbac';
import { useTools } from '../../core/registry/ToolsContext';
import type { DepartmentId } from '../../core/types';
import { ToolCard } from './ToolCard';

interface DepartmentToolsViewProps {
  departmentId: DepartmentId;
  title: string;
  subtitle: string;
  emptyAdminHint: string;
  emptyUserHint: string;
}

/** Exibe o catálogo de ferramentas habilitadas para o departamento conforme RBAC. */
export const DepartmentToolsView: React.FC<DepartmentToolsViewProps> = ({
  departmentId,
  title,
  subtitle,
  emptyAdminHint,
  emptyUserHint,
}) => {
  const { user } = useAuth();
  const { getDepartmentTools } = useTools();
  const userIsAdmin = canManageUsers(user);

  const visibleTools = getDepartmentTools(departmentId, false).filter((tool) =>
    canAccessTool(user, tool)
  );

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-600 mt-0.5">{subtitle}</p>
        </div>

        {userIsAdmin && (
          <Link
            to="/admin?tab=tools"
            className="inline-flex items-center gap-1.5 self-start sm:self-center min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold transition-colors"
          >
            <PlusCircle size={15} aria-hidden="true" />
            <span>Gerenciar Ferramentas</span>
          </Link>
        )}
      </div>

      {visibleTools.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
          <Puzzle size={32} className="mx-auto text-slate-500" aria-hidden="true" />
          <h3 className="mt-3 text-sm font-bold text-slate-900">
            Nenhuma ferramenta habilitada no momento
          </h3>
          <p className="mt-1 text-xs text-slate-600 max-w-md mx-auto">
            {userIsAdmin ? emptyAdminHint : emptyUserHint}
          </p>
          {userIsAdmin && (
            <Link
              to="/admin?tab=tools"
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 mt-4 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold transition-colors"
            >
              <PlusCircle size={15} aria-hidden="true" />
              <span>Adicionar Ferramenta</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} canAdminConfigure={userIsAdmin} />
          ))}
        </div>
      )}
    </div>
  );
};
