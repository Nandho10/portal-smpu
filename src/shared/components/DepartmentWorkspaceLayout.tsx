import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft, BarChart3, Building2, ClipboardList, Globe2, Wrench } from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import { canAccessTool, canViewIndicators } from '../../core/auth/rbac';
import { PortalShell } from '../../core/layout/PortalShell';
import { useTools } from '../../core/registry/ToolsContext';
import type { DepartmentModuleConfig } from '../../core/types';

interface DepartmentWorkspaceLayoutProps {
  config: DepartmentModuleConfig;
}

export const DepartmentWorkspaceLayout: React.FC<DepartmentWorkspaceLayoutProps> = ({ config }) => {
  const { user } = useAuth();
  const location = useLocation();
  const { getDepartmentTools } = useTools();
  const basePath = `/${config.id}`;
  const activeTools = getDepartmentTools(config.id, false).filter((tool) =>
    canAccessTool(user, tool)
  );
  const showIndicators = canViewIndicators(user);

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
      {/* Faixa Contextual do Departamento (compacta dentro de ferramentas para priorizar área útil) */}
      {isInsideTool ? (
        <div className="bg-brand-darker text-white border-b border-white/15">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/14 border border-white/20 text-[11px] font-extrabold uppercase tracking-[0.12em] text-brand-sky shrink-0">
                <DeptIcon size={12} aria-hidden="true" />
                <span>{config.sigla}</span>
              </span>
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
                {activeTool?.name || config.name}
              </h1>
            </div>

            <Link
              to={`${basePath}/ferramentas`}
              className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors shrink-0"
            >
              <ArrowLeft size={13} aria-hidden="true" />
              <span className="hidden sm:inline">Ferramentas</span>
              <span className="sm:hidden">Voltar</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="relative overflow-hidden bg-brand-darker text-white border-b border-white/15">
          <img
            src={config.coverImage}
            alt=""
            width={896}
            height={1200}
            decoding="async"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-20"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-brand-darker/95 via-brand-dark/90 to-brand-darker/85"
          />

          <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 sm:py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/14 border border-white/20 text-[11px] font-extrabold uppercase tracking-[0.14em] text-brand-sky shrink-0">
                  <DeptIcon size={12} aria-hidden="true" />
                  <span>{config.sigla}</span>
                </span>
                <div className="min-w-0">
                  <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white truncate">
                    {config.name}
                  </h1>
                  <p className="hidden md:block text-xs text-white/90 truncate">
                    {config.tagline}
                  </p>
                </div>
              </div>

              <Link
                to="/"
                className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors shrink-0"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Hub Departamental</span>
                <span className="sm:hidden">Hub</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Sub-navegação Modular em Abas */}
      <nav
        aria-label={`Navegação do módulo ${config.sigla}`}
        className="bg-white border-b border-slate-200 sticky top-[var(--portal-header-h)] z-30"
      >
        <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6">
          <div className="flex items-center gap-1 overflow-x-auto scroll-px-4 -mb-px pt-1.5 pr-6 sm:pr-0">
            <Link
              to={`${basePath}/atividades`}
              aria-current={isActivitiesTab ? 'page' : undefined}
              className={`inline-flex items-center gap-2 min-h-[44px] sm:min-h-[40px] px-4 py-2 text-xs font-bold border-b-2 whitespace-nowrap transition-colors ${
                isActivitiesTab
                  ? 'border-brand-primary text-brand-dark bg-blue-50/40'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              <ClipboardList size={15} aria-hidden="true" />
              <span>Tarefas</span>
            </Link>

            {showIndicators && (
              <Link
                to={`${basePath}/indicadores`}
                aria-current={isIndicatorsTab ? 'page' : undefined}
                className={`inline-flex items-center gap-2 min-h-[44px] sm:min-h-[40px] px-4 py-2 text-xs font-bold border-b-2 whitespace-nowrap transition-colors ${
                  isIndicatorsTab
                    ? 'border-brand-primary text-brand-dark bg-blue-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                <BarChart3 size={15} aria-hidden="true" />
                <span>Indicadores</span>
              </Link>
            )}

            <Link
              to={`${basePath}/ferramentas`}
              aria-current={isToolsListTab || isInsideTool ? 'page' : undefined}
              className={`inline-flex items-center gap-2 min-h-[44px] sm:min-h-[40px] px-4 py-2 text-xs font-bold border-b-2 whitespace-nowrap transition-colors ${
                isToolsListTab || isInsideTool
                  ? 'border-brand-primary text-brand-dark bg-blue-50/40'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              <Wrench size={15} aria-hidden="true" />
              <span>Ferramentas</span>
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold tabular-nums">
                {activeTools.length}
              </span>
            </Link>
          </div>
          <div
            aria-hidden="true"
            className="sm:hidden pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent"
          />
        </div>
      </nav>

      {/* Conteúdo da Rota Filha */}
      <main id="main-content" tabIndex={-1} className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 outline-none">
        <Outlet />
      </main>
    </PortalShell>
  );
};
