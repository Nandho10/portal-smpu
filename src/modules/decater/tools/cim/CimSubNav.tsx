import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, BarChart3, ClipboardList, FileEdit, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../../core/auth/AuthContext';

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
  const location = useLocation();
  const currentPath = location.pathname;
  const currentSearch = location.search;

  const isListPage = currentPath === CIM_BASE_PATH || currentPath === `${CIM_BASE_PATH}/`;
  const isDashboardPage = currentPath === `${CIM_BASE_PATH}/dashboard`;
  const isFormPage = currentPath === `${CIM_BASE_PATH}/form`;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden mb-5">
      {/* Barra de identificação do submódulo CIM (integrado à sessão do Portal) */}
      <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-brand-dark flex items-center justify-center shrink-0">
            <ClipboardList size={20} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                CIM — Censo Imobiliário Municipal
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                <ShieldCheck size={12} aria-hidden="true" />
                <span>Conectado como {user?.nome}</span>
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Módulo nativo integrado ao DECATER · Fichas de Atualização Cadastral (FAC) e Painel
              Gerencial.
            </p>
          </div>
        </div>

        <Link
          to="/decater/ferramentas"
          className="inline-flex items-center gap-1.5 self-start sm:self-center min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors shrink-0"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Todas as Ferramentas</span>
        </Link>
      </div>

      {/* Abas internas do CIM */}
      <nav aria-label="Navegação interna do CIM" className="px-4 sm:px-5 pt-2 bg-white">
        <div className="flex flex-wrap items-center gap-1 -mb-px">
          <Link
            to={CIM_BASE_PATH}
            aria-current={isListPage ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 text-xs font-bold border border-b-transparent rounded-t-lg transition-colors ${
              isListPage
                ? 'bg-white text-brand-dark border-slate-200 border-t-2 border-t-brand-primary shadow-xs'
                : 'bg-slate-100/80 text-slate-700 border-slate-200 hover:bg-slate-200/70'
            }`}
          >
            <ClipboardList size={14} aria-hidden="true" />
            <span>Geral (Cadastros)</span>
          </Link>

          <Link
            to={`${CIM_BASE_PATH}/dashboard`}
            aria-current={isDashboardPage ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 text-xs font-bold border border-b-transparent rounded-t-lg transition-colors ${
              isDashboardPage
                ? 'bg-white text-brand-dark border-slate-200 border-t-2 border-t-brand-primary shadow-xs'
                : 'bg-slate-100/80 text-slate-700 border-slate-200 hover:bg-slate-200/70'
            }`}
          >
            <BarChart3 size={14} aria-hidden="true" />
            <span>Dashboard CIM</span>
          </Link>

          {isFormPage &&
            (multiInscriptions && multiInscriptions.length > 0 ? (
              multiInscriptions.map((insc, idx) => (
                <button
                  key={`${insc}-${idx}`}
                  type="button"
                  aria-pressed={activeDocIndex === idx}
                  onClick={() => onTabClick?.(idx)}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 text-xs font-bold font-mono border border-b-transparent rounded-t-lg transition-colors cursor-pointer ${
                    activeDocIndex === idx
                      ? 'bg-white text-brand-dark border-slate-200 border-t-2 border-t-brand-primary shadow-xs'
                      : 'bg-slate-100/80 text-slate-700 border-slate-200 hover:bg-slate-200/70'
                  }`}
                >
                  <FileEdit size={13} aria-hidden="true" />
                  <span>{insc}</span>
                </button>
              ))
            ) : (
              <Link
                to={`${CIM_BASE_PATH}/form${currentSearch}`}
                aria-current="page"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 text-xs font-bold font-mono border border-slate-200 border-b-transparent border-t-2 border-t-brand-primary bg-white text-brand-dark rounded-t-lg shadow-xs"
              >
                <FileEdit size={13} aria-hidden="true" />
                <span>{formInscription || 'Nova Ficha (FAC)'}</span>
              </Link>
            ))}
        </div>
      </nav>
    </div>
  );
};
