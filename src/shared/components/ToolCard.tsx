import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ExternalLink, Settings2 } from 'lucide-react';
import type { ToolDefinition } from '../../core/types';
import { resolveToolBrandVisual, ToolBrandBadge } from './ToolIcon';
import { isSafeToolTarget } from '../utils/safeUrl';

interface ToolCardProps {
  tool: ToolDefinition;
  canAdminConfigure?: boolean;
}

const MODE_LABELS: Record<ToolDefinition['integrationMode'], string> = {
  internal: 'Módulo Nativo',
  embed: 'Integrado no Portal',
  external: 'Aplicação Externa',
};

export const ToolCard: React.FC<ToolCardProps> = ({ tool, canAdminConfigure = false }) => {
  const location = useLocation();
  const activeDept = location.pathname.startsWith('/degeo')
    ? 'degeo'
    : location.pathname.startsWith('/decater')
      ? 'decater'
      : tool.departmentId;
  const hasTarget =
    Boolean(tool.routeOrUrl?.trim()) && isSafeToolTarget(tool.routeOrUrl, false);
  const internalPath = `/${activeDept}/ferramentas/${tool.slug}`;
  const brandVisual = resolveToolBrandVisual(tool);

  return (
    <article className="group relative overflow-hidden surface-card-interactive rounded-2xl flex flex-col justify-between p-6">
      {/* Linha de Destaque Superior no Hover (mesma linguagem visual dos painéis do Hub) */}
      <div
        aria-hidden="true"
        className={`absolute top-0 inset-x-0 h-[2.5px] bg-gradient-to-r ${brandVisual.accentBarClass} opacity-0 scale-x-75 origin-left [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-x-100 transition-[transform,opacity] duration-250 ease-[var(--ease-out)] motion-no-lift`}
      />

      <div>
        <div className="flex items-start justify-between gap-3">
          <ToolBrandBadge tool={tool} size="lg" />

          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
              {MODE_LABELS[tool.integrationMode]}
            </span>
            {tool.badge && tool.badge !== MODE_LABELS[tool.integrationMode] && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-blue-50 text-brand-primary border border-blue-200 text-[11px] font-bold">
                {tool.badge}
              </span>
            )}
          </div>
        </div>

        <p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-brand-primary">
          {tool.category}
        </p>
        <h3 className="mt-1 text-base font-extrabold text-slate-900 group-hover:text-brand-dark transition-colors break-words">
          {tool.name}
        </h3>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed break-words">{tool.description}</p>
      </div>

      <div className="mt-6 pt-4 border-t border-slate-900/[0.06] flex items-center justify-between gap-3 flex-wrap">
        {tool.integrationMode === 'external' ? (
          hasTarget ? (
            <a
              href={tool.routeOrUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-tactile="true"
              className="group/cta inline-flex items-center gap-2 min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-primary text-white text-xs font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition-[background-color,transform] duration-150"
            >
              <span>Abrir Ferramenta</span>
              <ExternalLink
                size={14}
                aria-hidden="true"
                className="transition-transform duration-200 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover/cta:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover/cta:-translate-y-0.5"
              />
            </a>
          ) : (
            <span className="text-xs font-semibold text-status-warning bg-status-warning-bg border border-status-warning-border px-3 py-1.5 rounded-lg">
              URL pendente de configuração
            </span>
          )
        ) : (
          <Link
            to={internalPath}
            data-tactile="true"
            className="group/cta inline-flex items-center gap-2 min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-primary text-white text-xs font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition-[background-color,transform] duration-150"
          >
            <span>Abrir no Portal</span>
            <ArrowRight
              size={14}
              aria-hidden="true"
              className="transition-transform duration-200 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover/cta:translate-x-1"
            />
          </Link>
        )}

        {canAdminConfigure && (
          <Link
            to="/admin?tab=tools"
            data-touch-target="true"
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-2 -mr-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-brand-dark transition-colors"
          >
            <Settings2 size={14} aria-hidden="true" />
            <span>Configurar</span>
          </Link>
        )}
      </div>
    </article>
  );
};
