import React, { useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BarChart3, ClipboardList, FileEdit } from 'lucide-react';
import { useAuth } from '../../../../core/auth/AuthContext';
import { canViewIndicators } from '../../../../core/auth/rbac';
import { useSlidingIndicator } from '../../../../shared/hooks/useSlidingIndicator';

export const CIM_BASE_PATH = '/decater/ferramentas/cim';

interface CimSubNavProps {
  formInscription?: string;
  multiInscriptions?: string[];
  activeDocIndex?: number;
  onTabClick?: (index: number) => void;
}

export const CimSubNav: React.FC<CimSubNavProps> = ({
  formInscription,
  multiInscriptions,
  activeDocIndex,
  onTabClick,
}) => {
  const { user } = useAuth();
  const showDashboard = canViewIndicators(user);
  const location = useLocation();
  const currentPath = location.pathname;
  const currentSearch = location.search;

  const isListPage = currentPath === CIM_BASE_PATH || currentPath === `${CIM_BASE_PATH}/`;
  const isDashboardPage = currentPath === `${CIM_BASE_PATH}/dashboard`;
  const isFormPage = currentPath === `${CIM_BASE_PATH}/form`;

  const hasMultiDocs = isFormPage && Boolean(multiInscriptions && multiInscriptions.length > 0);
  const cimTabsRef = useRef<HTMLDivElement>(null);
  const activeCimKey = isDashboardPage ? 'dashboard' : isFormPage ? 'form' : 'list';
  const cimIndicator = useSlidingIndicator(
    cimTabsRef,
    `${activeCimKey}:${showDashboard}:${hasMultiDocs}:${formInscription || ''}`
  );

  return (
    <div className="mb-4 space-y-2.5">
      {/* Navegação interna compacta do CIM */}
      <nav
        aria-label="Navegação interna do CIM"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/[0.08]"
      >
        <div ref={cimTabsRef} className="relative flex items-center gap-1 overflow-x-auto">
          {cimIndicator.ready && (
            <span
              aria-hidden="true"
              style={{
                transform: `translate3d(${cimIndicator.left}px, 0, 0)`,
                width: `${cimIndicator.width}px`,
              }}
              className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] rounded-full bg-brand-primary sliding-indicator"
            />
          )}
          <Link
            to={CIM_BASE_PATH}
            data-active={isListPage ? 'true' : undefined}
            aria-current={isListPage ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-bold whitespace-nowrap rounded-t-lg transition-colors ${
              isListPage
                ? 'text-brand-dark'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/[0.03]'
            }`}
          >
            <ClipboardList size={14} aria-hidden="true" />
            <span>Geral (Cadastros)</span>
          </Link>

          {showDashboard && (
            <Link
              to={`${CIM_BASE_PATH}/dashboard`}
              data-active={isDashboardPage ? 'true' : undefined}
              aria-current={isDashboardPage ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-bold whitespace-nowrap rounded-t-lg transition-colors ${
                isDashboardPage
                  ? 'text-brand-dark'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/[0.03]'
              }`}
            >
              <BarChart3 size={14} aria-hidden="true" />
              <span>Dashboard CIM</span>
            </Link>
          )}

          {isFormPage && !hasMultiDocs && (
            <Link
              to={`${CIM_BASE_PATH}/form${currentSearch}`}
              data-active="true"
              aria-current="page"
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 text-xs font-bold font-mono text-brand-dark whitespace-nowrap rounded-t-lg"
            >
              <FileEdit size={13} aria-hidden="true" />
              <span>{formInscription || 'Nova Ficha (FAC)'}</span>
            </Link>
          )}
        </div>

        {hasMultiDocs && multiInscriptions && (
          <span className="text-[11px] font-bold text-slate-600 pb-2 tabular-nums shrink-0">
            Lote em edição: <strong className="text-brand-dark">{multiInscriptions.length}</strong>{' '}
            fichas
          </span>
        )}
      </nav>

      {/* Trilho horizontal rolável para múltiplas fichas (suporta até 50 cópias sem explodir a altura) */}
      {hasMultiDocs && multiInscriptions && (
        <div className="relative" data-print-hide="true">
          <div
            role="region"
            aria-label="Fichas abertas em lote"
            className="flex items-center gap-1.5 overflow-x-auto pb-1.5 pr-6 sm:pr-0 scroll-px-2"
          >
            {multiInscriptions.map((insc, idx) => {
              const isActive = activeDocIndex === idx;
              return (
                <button
                  key={`${insc}-${idx}`}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onTabClick?.(idx)}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold font-mono border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-brand-dark text-white border-brand-dark shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  <FileEdit size={12} aria-hidden="true" />
                  <span>{insc}</span>
                </button>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            className="sm:hidden pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-surface-page to-transparent"
          />
        </div>
      )}
    </div>
  );
};
