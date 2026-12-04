import React from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Puzzle } from 'lucide-react';
import { useAuth } from '../../../core/auth/AuthContext';
import { canAccessTool, canManageUsers } from '../../../core/auth/rbac';
import { useTools } from '../../../core/registry/ToolsContext';
import { ToolCard } from '../../../shared/components/ToolCard';

export const DecaterToolsPage: React.FC = () => {
  const { user } = useAuth();
  const { getDepartmentTools } = useTools();
  const userIsAdmin = canManageUsers(user);

  const visibleTools = getDepartmentTools('decater', false).filter((tool) =>
    canAccessTool(user, tool)
  );

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Ferramentas do DECATER
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Sistemas internos de apoio ao Cadastro Territorial, censos imobiliários e vistorias.
          </p>
        </div>

        {userIsAdmin && (
          <Link
            to="/admin?tab=tools"
            className="inline-flex items-center gap-1.5 self-start sm:self-center min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold transition-colors"
          >
            <PlusCircle size={15} aria-hidden="true" />
            <span>Gerenciar Ferramentas</span>
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {visibleTools.map((tool) => (
          <ToolCard key={tool.id} tool={tool} canAdminConfigure={userIsAdmin} />
        ))}

        {/* Card indicador de extensibilidade plug-and-play */}
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 flex flex-col justify-center items-start">
          <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-slate-500 flex items-center justify-center">
            <Puzzle size={21} aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-sm font-extrabold text-slate-800">
            Espaço Plug-and-Play (DECATER)
          </h3>
          <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
            Novas ferramentas cadastrais podem ser registradas neste módulo de forma independente
            via <code className="font-mono text-[11px] bg-white px-1 py-0.5 rounded border border-slate-200">modules/decater/tools/</code>{' '}
            ou adicionadas pelo Painel Administrativo.
          </p>
        </div>
      </div>
    </div>
  );
};
