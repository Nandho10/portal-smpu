import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTools } from '../../../../core/registry/ToolsContext';
import { EmbeddedToolView } from '../../../../shared/components/EmbeddedToolView';

export const DecaterDynamicToolPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { getDepartmentTools } = useTools();
  const tool = getDepartmentTools('decater', true).find((t) => t.slug === slug);

  if (!tool) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <h2 className="text-base font-bold text-slate-900">Ferramenta não encontrada</h2>
        <p className="text-sm text-slate-600 mt-1">
          A ferramenta solicitada não está registrada ou foi removida do módulo DECATER.
        </p>
        <Link
          to="/decater/ferramentas"
          className="inline-flex items-center justify-center min-h-[38px] px-4 py-2 mt-4 rounded-xl bg-brand-dark text-white text-xs font-bold"
        >
          Voltar às Ferramentas
        </Link>
      </div>
    );
  }

  const isCim = tool.slug === 'cim';

  return (
    <EmbeddedToolView
      tool={tool}
      backPath="/decater/ferramentas"
      integrationNote={
        isCim
          ? 'Integração híbrida com o CIM (Censo Imobiliário Municipal) hospedado na Vercel — estrutura pronta para migração nativa como submódulo React.'
          : tool.description
      }
    />
  );
};
