import React from 'react';
import { InstitutionalHeader } from './InstitutionalHeader';
import { InstitutionalFooter } from './InstitutionalFooter';

interface PortalShellProps {
  children: React.ReactNode;
  fullBleed?: boolean;
}

export const PortalShell: React.FC<PortalShellProps> = ({ children, fullBleed = false }) => {
  return (
    <div className="min-h-screen flex flex-col bg-surface-page text-slate-900">
      <InstitutionalHeader />
      <div className={fullBleed ? 'flex-1 flex flex-col' : 'flex-1'}>
        {children}
      </div>
      <InstitutionalFooter />
    </div>
  );
};
