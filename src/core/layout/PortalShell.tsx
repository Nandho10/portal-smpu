import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BellRing, WifiOff, X } from 'lucide-react';
import { useTaskNotifications } from '../notifications/TaskNotificationsContext';
import { usePresence } from '../../shared/hooks/usePresence';
import type { ActivityRecord } from '../types';
import { InstitutionalHeader } from './InstitutionalHeader';
import { InstitutionalFooter } from './InstitutionalFooter';

interface PortalShellProps {
  children: React.ReactNode;
  fullBleed?: boolean;
}

export const PortalShell: React.FC<PortalShellProps> = ({ children, fullBleed = false }) => {
  const { latestToast, dismissToast, markTaskSeen } = useTaskNotifications();
  const [renderedToast, setRenderedToast] = useState<ActivityRecord | null>(latestToast);
  const toastPresence = usePresence(Boolean(latestToast), 260);
  const activeToast = latestToast ?? renderedToast;
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    if (!latestToast) return;
    const frame = requestAnimationFrame(() => setRenderedToast(latestToast));
    return () => cancelAnimationFrame(frame);
  }, [latestToast]);

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-surface-page text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-brand-dark focus:text-white focus:text-xs focus:font-bold focus:shadow-lg focus:outline-2 focus:outline-white"
      >
        Pular para o conteúdo principal
      </a>
      <InstitutionalHeader />
      {isOffline && (
        <div
          role="alert"
          data-print-hide="true"
          className="bg-status-warning-bg border-b border-status-warning-border text-status-warning-strong px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 text-center"
        >
          <WifiOff size={15} className="text-status-warning shrink-0" aria-hidden="true" />
          <span>
            Sem conexão com a internet. Algumas consultas e salvamentos no servidor podem falhar até
            o restabelecimento da rede.
          </span>
        </div>
      )}
      <div className={fullBleed ? 'flex-1 flex flex-col' : 'flex-1'}>
        {children}
      </div>

      {/* Alerta flutuante estilo Sonner com entrada e saída simétricas pela borda inferior */}
      {toastPresence.present && activeToast && (
        <div
          role="status"
          aria-live="polite"
          data-print-hide="true"
          data-state={toastPresence.state}
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-50 max-w-sm w-[calc(100vw-2rem)] bg-white/95 backdrop-blur-md rounded-2xl border border-brand-primary/25 p-4 ui-toast"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200/80 text-brand-primary flex items-center justify-center shrink-0">
              <BellRing size={17} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-primary">
                  Nova tarefa ({activeToast.departmentId.toUpperCase()})
                </span>
                <button
                  type="button"
                  onClick={dismissToast}
                  aria-label="Fechar notificação"
                  className="touch-icon-btn min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] -mr-1 -mt-1 inline-flex items-center justify-center rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <p className="text-xs font-bold text-slate-900 mt-0.5 line-clamp-2">
                {activeToast.atividade}
              </p>
              {activeToast.numero && (
                <p className="text-[11px] font-mono text-slate-600 tabular-nums mt-0.5">
                  {activeToast.numero}
                </p>
              )}
              <Link
                to={`/${activeToast.departmentId}/atividades?mine=1`}
                data-touch-target="true"
                data-tactile="true"
                onClick={() => {
                  markTaskSeen(activeToast.id);
                  dismissToast();
                }}
                className="mt-2 inline-flex items-center gap-1.5 py-1 text-xs font-bold text-brand-dark hover:text-brand-primary transition-colors"
              >
                <span>Abrir minhas tarefas</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}

      <InstitutionalFooter />
    </div>
  );
};
