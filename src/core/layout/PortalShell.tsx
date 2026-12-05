import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { InstitutionalHeader } from './InstitutionalHeader';
import { InstitutionalFooter } from './InstitutionalFooter';

interface PortalShellProps {
  children: React.ReactNode;
  fullBleed?: boolean;
}

export const PortalShell: React.FC<PortalShellProps> = ({ children, fullBleed = false }) => {
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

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
          className="bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 text-center"
        >
          <WifiOff size={15} className="text-amber-700 shrink-0" aria-hidden="true" />
          <span>
            Sem conexão com a internet. Algumas consultas e salvamentos no servidor podem falhar até
            o restabelecimento da rede.
          </span>
        </div>
      )}
      <div className={fullBleed ? 'flex-1 flex flex-col' : 'flex-1'}>
        {children}
      </div>
      <InstitutionalFooter />
    </div>
  );
};
