import React from 'react';

export const InstitutionalFooter: React.FC = () => {
  const year = new Date().getFullYear();

  return (
    <footer className="bg-white border-t border-slate-200 mt-auto pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Assinatura Conjunta Positiva sobre Fundo Claro (respeitando margem de segurança MIV_PMI) */}
        <div className="flex items-center py-1">
          <img
            src="/assets/branding/logo-planejamento-light.png"
            alt="Secretaria de Planejamento Urbano — Prefeitura Municipal de Itaquaquecetuba"
            width={900}
            height={193}
            loading="lazy"
            decoding="async"
            className="h-9 sm:h-10 w-auto object-contain"
          />
        </div>

        <div className="text-center sm:text-right text-xs text-slate-600 leading-relaxed">
          <p className="font-semibold text-slate-800">
            Portal Unificado — DECATER &amp; DEGEO
          </p>
          <p>
            Secretaria Municipal de Planejamento Urbano · Prefeitura de Itaquaquecetuba · {year}
          </p>
        </div>
      </div>
    </footer>
  );
};
