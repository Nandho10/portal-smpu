import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft, BarChart3, Building2, ClipboardList, Globe2, Wrench } from 'lucide-react';
import { PortalShell } from '../../core/layout/PortalShell';
import { useTools } from '../../core/registry/ToolsContext';
import type { DepartmentModuleConfig } from '../../core/types';

interface DepartmentWorkspaceLayoutProps {
  config: DepartmentModuleConfig;
}

export const DepartmentWorkspaceLayout: React.FC<DepartmentWorkspaceLayoutProps> = ({ config }) => {
  const location = useLocation();
  const { getDepartmentTools } = useTools();
  const basePath = `/${config.id}`;
  const activeTools = getDepartmentTools(config.id, false);

  const isActivitiesTab =
    location.pathname === basePath || location.pathname === `${basePath}/atividades`;
  const isIndicatorsTab = location.pathname === `${basePath}/indicadores`;
  const isToolsListTab = location.pathname === `${basePath}/ferramentas`;
  const isInsideTool = location.pathname.startsWith(`${basePath}/ferramentas/`);
  const activeSlug = isInsideTool ? location.pathname.split('/')[3] : '';
  const activeTool = activeTools.find((t) => t.slug === activeSlug);

  const DeptIcon = config.id === 'decater' ? Building2 : Globe2;

  return (
    <PortalShell>
      {/* Faixa Banner do Departamento */}
      <div className="relative overflow-hidden bg-brand-darker text-white border-b border-white/15">
        <img
          src={config.coverImage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-30"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#042566]/95 via-[#063798]/88 to-[#042566]/80"
        />

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 pt-5 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/14 border border-white/20 text-[11px] font-extrabold uppercase tracking-[0.14em] text-brand-sky">
                  <DeptIcon size={13} aria-hidden="true" />
                  <span>{config.sigla}</span>
                </span>
                <span className="text-xs text-white/75 hidden sm:inline">
                  Secretaria de Planejamento Urbano
                </span>
              </div>
              <h1 className="mt-2 text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                {config.name}
              </h1>
              <p className="text-xs sm:text-sm text-white/80 mt-0.5">{config.tagline}</p>
            </div>

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 self-start sm:self-center min-h-[38px] px-3.5 py-2 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Hub Departamental</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Sub-navegação Modular em Abas */}
      <nav
        aria-label={`Navegação do módulo ${config.sigla}`}
        className="bg-white border-b border-slate-200 sticky top-[74px] z-30"
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6">
          <div className="flex items-center gap-1 overflow-x-auto -mb-px pt-2">
            <Link
              to={`${basePath}/atividades`}
              aria-current={isActivitiesTab ? 'page' : undefined}
              className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-bold border-b-2 whitespace-nowrap transition-colors ${
                isActivitiesTab
                  ? 'border-brand-primary text-brand-dark bg-blue-50/40 rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              <ClipboardList size={15} aria-hidden="true" />
              <span>Registro de Atividades</span>
            </Link>

            <Link
              to={`${basePath}/indicadores`}
              aria-current={isIndicatorsTab ? 'page' : undefined}
              className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-bold border-b-2 whitespace-nowrap transition-colors ${
                isIndicatorsTab
                  ? 'border-brand-primary text-brand-dark bg-blue-50/40 rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              <BarChart3 size={15} aria-hidden="true" />
              <span>Indicadores</span>
            </Link>

            <Link
              to={`${basePath}/ferramentas`}
              aria-current={isToolsListTab ? 'page' : undefined}
              className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-bold border-b-2 whitespace-nowrap transition-colors ${
                isToolsListTab
                  ? 'border-brand-primary text-brand-dark bg-blue-50/40 rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              <Wrench size={15} aria-hidden="true" />
              <span>Ferramentas</span>
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold tabular-nums">
                {activeTools.length}
              </span>
            </Link>

            {isInsideTool && activeTool && (
              <span
                aria-current="page"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-bold border-b-2 border-brand-primary text-brand-dark bg-blue-50/50 rounded-t-lg whitespace-nowrap"
              >
                <span>{activeTool.shortName || activeTool.name}</span>
              </span>
            )}
          </div>
        </div>
      </nav>

      {/* Conteúdo da Rota Filha */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
        <Outlet />
      </main>
    </PortalShell>
  );
};
