import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ExternalLink,
  Maximize2,
  Minimize2,
  RefreshCw,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import { canManageUsers } from '../../core/auth/rbac';
import type { ToolDefinition } from '../../core/types';
import { ToolIcon } from './ToolIcon';
import { isSafeToolTarget } from '../utils/safeUrl';

interface EmbeddedToolViewProps {
  tool: ToolDefinition;
  backPath: string;
  integrationNote?: string;
}

const FULLSCREEN_FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export const EmbeddedToolView: React.FC<EmbeddedToolViewProps> = ({
  tool,
  backPath,
  integrationNote,
}) => {
  const { user } = useAuth();
  const userIsAdmin = canManageUsers(user);
  const [expanded, setExpanded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const targetKey = `${reloadKey}:${tool.routeOrUrl || ''}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [slowKey, setSlowKey] = useState<string | null>(null);
  const iframeLoaded = loadedKey === targetKey;
  const iframeSlow = slowKey === targetKey;
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlowKey(targetKey), 6000);
    return () => window.clearTimeout(timer);
  }, [targetKey]);

  useEffect(() => {
    if (!expanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const container = sectionRef.current;
    const rafId = requestAnimationFrame(() => {
      if (!container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(FULLSCREEN_FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null);
      (expandButtonRef.current || focusables[0] || container).focus();
    });

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setExpanded(false);
        requestAnimationFrame(() => expandButtonRef.current?.focus());
        return;
      }

      if (event.key === 'Tab' && container) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FULLSCREEN_FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          event.preventDefault();
          container.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (event.shiftKey) {
          if (!active || active === first || !container.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !container.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKey);
    };
  }, [expanded]);

  const rawUrl = tool.routeOrUrl?.trim() || '';
  const hasUrl = Boolean(rawUrl) && isSafeToolTarget(rawUrl, false);
  const hasInvalidUrl = Boolean(rawUrl) && !hasUrl;

  return (
    <section
      ref={sectionRef}
      tabIndex={expanded ? -1 : undefined}
      role={expanded ? 'dialog' : undefined}
      aria-modal={expanded || undefined}
      aria-label={expanded ? tool.name : undefined}
      className={
        expanded
          ? 'fixed inset-0 z-50 bg-surface-page flex flex-col outline-none'
          : 'space-y-4 animate-fade-up'
      }
    >
      {/* Barra superior da ferramenta */}
      <div
        className={`bg-white border border-slate-200 ${
          expanded ? 'border-x-0 border-t-0 px-4 sm:px-6 py-3' : 'rounded-2xl shadow-xs px-5 py-4'
        } flex flex-col lg:flex-row lg:items-center justify-between gap-3`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-brand-dark flex items-center justify-center shrink-0">
            <ToolIcon name={tool.iconName} size={20} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900 truncate">{tool.name}</h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-brand-dark border border-blue-200 text-[11px] font-bold">
                <ShieldCheck size={12} aria-hidden="true" />
                <span>Sessão: {user?.nome}</span>
              </span>
            </div>
            {integrationNote && (
              <p className="text-xs text-slate-600 leading-relaxed max-w-[65ch] mt-0.5">{integrationNote}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!expanded && (
            <Link
              to={backPath}
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Ferramentas</span>
            </Link>
          )}

          {hasUrl && (
            <>
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                title="Recarregar ferramenta"
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Recarregar</span>
              </button>

              <button
                ref={expandButtonRef}
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                {expanded ? (
                  <>
                    <Minimize2 size={14} aria-hidden="true" />
                    <span>Reduzir</span>
                  </>
                ) : (
                  <>
                    <Maximize2 size={14} aria-hidden="true" />
                    <span>Tela Cheia</span>
                  </>
                )}
              </button>

              <a
                href={tool.routeOrUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-lg bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold transition-colors"
              >
                <span>Abrir em Nova Aba</span>
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </>
          )}

          {userIsAdmin && (
            <Link
              to="/admin?tab=tools"
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-brand-dark text-xs font-semibold transition-colors"
            >
              <Settings2 size={14} aria-hidden="true" />
              <span>Configurar URL</span>
            </Link>
          )}
        </div>
      </div>

      {/* Área de Conteúdo Embutido */}
      {hasUrl ? (
        <div
          className={`bg-white border border-slate-200 overflow-hidden flex flex-col ${
            expanded ? 'flex-1 border-0' : 'rounded-2xl shadow-xs'
          }`}
        >
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-2 text-[11px] text-slate-600">
            <span className="font-mono truncate">{tool.routeOrUrl}</span>
            <span className="hidden sm:inline shrink-0">
              {!iframeLoaded && iframeSlow ? (
                <>
                  Demorando para carregar? Clique em <strong>Abrir em Nova Aba</strong>.
                </>
              ) : (
                <>
                  Se o sistema externo bloquear exibição em quadro, utilize{' '}
                  <strong>Abrir em Nova Aba</strong>.
                </>
              )}
            </span>
          </div>
          <div className={expanded ? 'relative flex-1 flex flex-col' : 'relative'}>
            {!iframeLoaded && (
              <div
                role="status"
                aria-live="polite"
                className="px-4 py-2 bg-status-info-bg border-b border-status-info-border text-[11px] font-semibold text-status-info flex items-center justify-between gap-2"
              >
                <span>
                  {iframeSlow
                    ? 'O sistema externo está demorando ou bloqueou exibição integrada. Tente abrir em nova aba.'
                    : `Carregando ${tool.shortName || tool.name}...`}
                </span>
              </div>
            )}
            <iframe
              key={reloadKey}
              src={tool.routeOrUrl}
              title={tool.name}
              onLoad={() => setLoadedKey(targetKey)}
              className={
                expanded
                  ? 'w-full flex-1 border-0'
                  : 'w-full h-[65dvh] sm:h-[74dvh] min-h-[320px] sm:min-h-[480px] border-0'
              }
              sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-downloads allow-modals"
            />
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-10 text-center">
          <h3 className="text-base font-bold text-slate-900">
            {hasInvalidUrl ? 'URL da ferramenta inválida' : 'URL da ferramenta não configurada'}
          </h3>
          <p className="text-sm text-slate-600 mt-2 max-w-lg mx-auto">
            {hasInvalidUrl
              ? 'Apenas endereços iniciados com https:// ou http:// são permitidos por segurança.'
              : 'Defina a URL de implantação desta ferramenta no Painel Administrativo ou na variável de ambiente correspondente para habilitá-la aqui.'}
          </p>
          {userIsAdmin && (
            <Link
              to="/admin?tab=tools"
              className="inline-flex items-center gap-2 min-h-[40px] px-5 py-2 mt-5 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold transition-colors"
            >
              <Settings2 size={15} aria-hidden="true" />
              <span>Ir para Catálogo de Ferramentas</span>
            </Link>
          )}
        </div>
      )}
    </section>
  );
};
