import React from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Puzzle } from 'lucide-react';
import { useAuth } from '../../../core/auth/AuthContext';
import { canAccessTool, canManageUsers } from '../../../core/auth/rbac';
import { useTools } from '../../../core/registry/ToolsContext';
import { ToolCard } from '../../../shared/components/ToolCard';

export const DegeoToolsPage: React.FC = () => {
  const { user } = useAuth();
  const { getDepartmentTools } = useTools();
  const userIsAdmin = canManageUsers(user);

  const visibleTools = getDepartmentTools('degeo', false).filter((tool) =>
    canAccessTool(user, tool)
  );

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Ferramentas do DEGEO
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Aplicações de geoprocessamento, consulta de zoneamento, WebGIS e gestão de bases
            cartográficas municipais.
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

      {visibleTools.length === 0 && !userIsAdmin ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
          <Puzzle size={32} className="mx-auto text-slate-400" aria-hidden="true" />
          <h3 className="mt-3 text-sm font-bold text-slate-900">
            Nenhuma ferramenta habilitada no momento
          </h3>
          <p className="mt-1 text-xs text-slate-600 max-w-md mx-auto">
            Solicite ao administrador da SMPU a ativação das ferramentas necessárias para sua
            rotina no DEGEO.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} canAdminConfigure={userIsAdmin} />
          ))}

          {userIsAdmin && (
            <Link
              to="/admin?tab=tools"
              className="group rounded-2xl border-2 border-dashed border-slate-300 hover:border-brand-primary/60 bg-slate-50/70 hover:bg-blue-50/40 p-6 flex flex-col justify-center items-start transition-colors"
            >
              <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 group-hover:border-brand-primary/30 text-slate-600 group-hover:text-brand-dark flex items-center justify-center transition-colors">
                <Puzzle size={21} aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-sm font-extrabold text-slate-900 group-hover:text-brand-dark">
                Adicionar ferramenta ao DEGEO
              </h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Configure o GeoItaqua WebGIS, validadores, conversores ou novas aplicações GIS
                diretamente pelo catálogo do Painel Administrativo.
              </p>
            </Link>
          )}
        </div>
      )}
    </div>
  );
};
