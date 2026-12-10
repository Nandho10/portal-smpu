import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Globe2,
  Layers,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import { canAccessTool, getAccessibleDepartments } from '../../core/auth/rbac';
import { DEPARTMENT_REGISTRY } from '../../core/registry/departments';
import { useTools } from '../../core/registry/ToolsContext';
import { portalBackend } from '../../core/repositories';
import { PortalShell } from '../../core/layout/PortalShell';
import type { DepartmentId } from '../../core/types';

export const HubPage: React.FC = () => {
  const { user } = useAuth();
  const { getDepartmentTools } = useTools();
  const accessibleDepartments = React.useMemo(
    () => getAccessibleDepartments(user),
    [user]
  );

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
            counts[deptId] = await portalBackend.activities.countByDepartment(deptId);
          } catch {
            counts[deptId] = 0;
          }
        })
      );
      if (active) setActivityCounts(counts);
    };
    void loadCounts();
    return () => {
      active = false;
    };
  }, [accessibleDepartments]);

  const isSinglePanel = accessibleDepartments.length === 1;

  return (
    <PortalShell fullBleed>
      {/* Faixa superior contextual */}
      <div className="surface-glass-nav">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h1 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-[-0.02em]">
            Olá, {user?.nome.split(' ')[0]}. Selecione seu departamento para iniciar.
          </h1>

          <span className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-subtle border border-slate-900/[0.08] font-mono text-[11px] font-semibold text-slate-700 shrink-0">
            <Layers size={14} className="text-brand-dark" aria-hidden="true" />
            <span>
              {accessibleDepartments.length === 2
                ? 'ACESSO · DECATER + DEGEO'
                : accessibleDepartments.length === 1
                  ? `ALOCADO · ${accessibleDepartments[0].toUpperCase()}`
                  : 'SEM DEPARTAMENTO ALOCADO'}
            </span>
          </span>
        </div>
      </div>

      {/* Painéis Verticais Dinâmicos com foco seletivo editorial no desktop */}
      <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col outline-none bg-brand-deepest">
        {accessibleDepartments.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-8 bg-surface-page">
            <div className="max-w-md w-full surface-card rounded-2xl p-8 text-center">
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
            className={`group/hub flex-1 grid ${
              isSinglePanel ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'
            }`}
          >
            {accessibleDepartments.map((deptId, index) => {
              const config = DEPARTMENT_REGISTRY[deptId];
              const deptTools = getDepartmentTools(deptId, false).filter((tool) =>
                canAccessTool(user, tool)
              );
              const DeptIcon = deptId === 'decater' ? Building2 : Globe2;
              const cartographicAsset =
                deptId === 'decater'
                  ? '/assets/branding/malha-urbana.svg'
                  : '/assets/branding/limite-municipal.svg';

              return (
                <Link
                  key={deptId}
                  to={`/${deptId}`}
                  data-tactile="true"
                  className={`group relative flex flex-col justify-between overflow-hidden min-h-[360px] sm:min-h-[420px] lg:min-h-[500px] p-6 sm:p-9 xl:p-14 text-white transition-[opacity,transform] duration-300 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover/hub:opacity-75 [@media(hover:hover)_and_(pointer:fine)]:hover:!opacity-100 focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-brand-sky ${
                    !isSinglePanel && index === 0 ? 'border-b lg:border-b-0 lg:border-r border-white/15' : ''
                  }`}
                >
                  {/* Imagem de Fundo Temática */}
                  <img
                    src={config.coverImage}
                    alt=""
                    width={896}
                    height={1200}
                    decoding="async"
                    fetchPriority="high"
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-[1.03] motion-no-lift"
                  />

                  {/* Camada de Contraste Institucional com profundidade atmosférica */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-brand-deepest/96 via-brand-overlay/74 to-brand-darker/86 [@media(hover:hover)_and_(pointer:fine)]:group-hover:via-brand-overlay/62 transition-colors duration-300"
                  />

                  {/* Assinatura vetorial cartográfica específica por departamento */}
                  <img
                    src={cartographicAsset}
                    alt=""
                    decoding="async"
                    aria-hidden="true"
                    className={
                      deptId === 'decater'
                        ? 'pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.08] brightness-0 invert cartographic-mask'
                        : 'pointer-events-none select-none absolute -bottom-10 -right-10 w-[340px] xl:w-[400px] h-auto opacity-[0.11] brightness-0 invert'
                    }
                  />

                  {/* Linha de Destaque Superior no Hover */}
                  <div
                    aria-hidden="true"
                    className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-brand-primary via-brand-cyan to-brand-sky opacity-55 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 transition-opacity duration-200"
                  />

                  {/* Topo do Painel: Sigla + Métricas Rápidas */}
                  <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 choreo-meta">
                    <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.11] border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-md font-mono text-xs font-bold uppercase tracking-[0.16em] text-white">
                      <DeptIcon size={15} className="text-brand-sky" aria-hidden="true" />
                      <span>{config.sigla}</span>
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-brand-deepest/55 border border-white/15 backdrop-blur-sm font-mono text-[11px] font-semibold text-white/95 tabular-nums">
                        <ClipboardList size={13} className="text-brand-sky" aria-hidden="true" />
                        <span>{activityCounts[deptId].toLocaleString('pt-BR')} atividades</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-brand-deepest/55 border border-white/15 backdrop-blur-sm font-mono text-[11px] font-semibold text-white/95 tabular-nums">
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
                    className={`relative z-10 mt-auto pt-14 ${
                      isSinglePanel ? 'max-w-2xl' : 'max-w-xl'
                    }`}
                  >
                    <p className="choreo-meta font-mono text-xs font-semibold uppercase tracking-[0.14em] text-brand-sky">
                      {config.tagline}
                    </p>

                    <h2 className="choreo-lead mt-2.5 text-2xl sm:text-3xl xl:text-[2.6rem] font-extrabold tracking-[-0.03em] text-white leading-[1.09]">
                      {config.name}
                    </h2>

                    <p className="choreo-support mt-3.5 text-sm sm:text-base text-white/88 leading-relaxed">
                      {config.description}
                    </p>

                    <ul className="choreo-support mt-6 space-y-2">
                      {config.highlights.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2.5 text-xs sm:text-sm text-white/88"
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

                    <div className="choreo-support mt-8 flex items-center gap-4">
                      <span className="inline-flex items-center gap-2.5 min-h-[46px] px-6 py-3 rounded-xl bg-brand-primary [@media(hover:hover)_and_(pointer:fine)]:group-hover:bg-brand-cyan text-white [@media(hover:hover)_and_(pointer:fine)]:group-hover:text-brand-deepest font-bold text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_12px_28px_-8px_rgba(3,23,64,0.6)] transition-[background-color,color] duration-200">
                        <span>Acessar área do {config.sigla}</span>
                        <ArrowRight
                          size={17}
                          aria-hidden="true"
                          className="transition-transform duration-200 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-1 motion-no-lift"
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
