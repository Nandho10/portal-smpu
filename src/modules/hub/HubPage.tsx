import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Globe2,
  Layers,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import { canManageUsers, getAccessibleDepartments } from '../../core/auth/rbac';
import { DEPARTMENT_REGISTRY } from '../../core/registry/departments';
import { useTools } from '../../core/registry/ToolsContext';
import { portalBackend } from '../../core/repositories';
import { PortalShell } from '../../core/layout/PortalShell';
import type { DepartmentId } from '../../core/types';

export const HubPage: React.FC = () => {
  const { user } = useAuth();
  const { getDepartmentTools } = useTools();
  const accessibleDepartments = getAccessibleDepartments(user);
  const userIsAdmin = canManageUsers(user);

  const [activityCounts, setActivityCounts] = useState<Record<DepartmentId, number>>({
    decater: 0,
    degeo: 0,
  });

  useEffect(() => {
    let active = true;
    const loadCounts = async () => {
      const counts: Record<DepartmentId, number> = { decater: 0, degeo: 0 };
      await Promise.all(
        accessibleDepartments.map(async (deptId) => {
          try {
            const list = await portalBackend.activities.listByDepartment(deptId);
            counts[deptId] = list.length;
          } catch {
            counts[deptId] = 0;
          }
        })
      );
      if (active) setActivityCounts(counts);
    };
    loadCounts();
    return () => {
      active = false;
    };
  }, [accessibleDepartments.join(',')]);

  const isSinglePanel = accessibleDepartments.length === 1;

  return (
    <PortalShell fullBleed>
      {/* Faixa superior contextual */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-primary">
              Secretaria de Planejamento Urbano · Hub Departamental
            </p>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5">
              Olá, {user?.nome.split(' ')[0]}. Selecione seu departamento para iniciar.
            </h1>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
              <Layers size={14} className="text-brand-dark" aria-hidden="true" />
              <span>
                {accessibleDepartments.length === 2
                  ? 'Acesso aos 2 departamentos'
                  : accessibleDepartments.length === 1
                    ? `Alocado em ${accessibleDepartments[0].toUpperCase()}`
                    : 'Sem departamento alocado'}
              </span>
            </span>

            {userIsAdmin && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold shadow-xs transition-colors"
              >
                <ShieldCheck size={15} aria-hidden="true" />
                <span>Painel Administrativo</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Painéis Verticais Dinâmicos em Altura Destacada */}
      <main className="flex-1 flex flex-col">
        {accessibleDepartments.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs">
              <h2 className="text-lg font-bold text-slate-900">
                Nenhum departamento vinculado ao seu perfil
              </h2>
              <p className="text-sm text-slate-600 mt-2">
                Solicite ao administrador do portal a liberação de acesso ao DECATER e/ou DEGEO.
              </p>
            </div>
          </div>
        ) : (
          <div
            className={`flex-1 grid ${
              isSinglePanel ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'
            } min-h-[calc(100vh-235px)]`}
          >
            {accessibleDepartments.map((deptId, index) => {
              const config = DEPARTMENT_REGISTRY[deptId];
              const deptTools = getDepartmentTools(deptId, false);
              const DeptIcon = deptId === 'decater' ? Building2 : Globe2;

              return (
                <Link
                  key={deptId}
                  to={`/${deptId}`}
                  className={`group relative flex flex-col justify-between overflow-hidden min-h-[500px] lg:min-h-[calc(100vh-235px)] p-7 sm:p-10 xl:p-14 text-white focus-visible:outline-4 focus-visible:outline-inset focus-visible:outline-brand-sky ${
                    !isSinglePanel && index === 0 ? 'border-b lg:border-b-0 lg:border-r border-white/15' : ''
                  }`}
                >
                  {/* Imagem de Fundo Temática */}
                  <img
                    src={config.coverImage}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                  />

                  {/* Camada de Contraste Institucional (garante legibilidade AAA em qualquer resolução) */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#031740]/95 via-[#062a73]/68 to-[#041d52]/82 group-hover:via-[#062a73]/55 transition-colors duration-500"
                  />

                  {/* Linha de Destaque Superior no Hover */}
                  <div
                    aria-hidden="true"
                    className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-brand-primary via-brand-cyan to-brand-sky opacity-60 group-hover:opacity-100 transition-opacity"
                  />

                  {/* Topo do Painel: Sigla + Métricas Rápidas */}
                  <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/12 border border-white/25 backdrop-blur-md text-xs font-extrabold uppercase tracking-[0.16em] text-white">
                      <DeptIcon size={15} className="text-brand-sky" aria-hidden="true" />
                      <span>{config.sigla}</span>
                    </span>

                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-950/45 border border-white/15 backdrop-blur-sm text-xs font-semibold text-white/95 tabular-nums">
                        <ClipboardList size={13} className="text-brand-sky" aria-hidden="true" />
                        <span>{activityCounts[deptId]} atividades</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-950/45 border border-white/15 backdrop-blur-sm text-xs font-semibold text-white/95 tabular-nums">
                        <Wrench size={13} className="text-brand-sky" aria-hidden="true" />
                        <span>
                          {deptTools.length}{' '}
                          {deptTools.length === 1 ? 'ferramenta' : 'ferramentas'}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Conteúdo Principal do Painel Vertical */}
                  <div
                    className={`relative z-10 mt-auto pt-16 ${
                      isSinglePanel ? 'max-w-2xl' : 'max-w-xl'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.14em] text-brand-sky">
                      {config.tagline}
                    </p>

                    <h2 className="mt-2.5 text-2xl sm:text-3xl xl:text-4xl font-extrabold tracking-tight text-white leading-[1.15]">
                      {config.name}
                    </h2>

                    <p className="mt-3.5 text-sm sm:text-base text-white/85 leading-relaxed">
                      {config.description}
                    </p>

                    <ul className="mt-6 space-y-2">
                      {config.highlights.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2.5 text-xs sm:text-sm text-white/90"
                        >
                          <CheckCircle2
                            size={16}
                            className="text-brand-sky shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-8 flex items-center gap-4">
                      <span className="inline-flex items-center gap-2.5 min-h-[46px] px-6 py-3 rounded-xl bg-brand-primary group-hover:bg-brand-cyan text-white group-hover:text-slate-950 font-bold text-sm shadow-lg transition-all">
                        <span>Acessar área do {config.sigla}</span>
                        <ArrowRight
                          size={17}
                          aria-hidden="true"
                          className="transition-transform group-hover:translate-x-1"
                        />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </PortalShell>
  );
};
