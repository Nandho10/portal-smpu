import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTools } from '../../../core/registry/ToolsContext';
import { EmbeddedToolView } from '../../../shared/components/EmbeddedToolView';

export const DegeoDynamicToolPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { getDepartmentTools } = useTools();
  const tool = getDepartmentTools('degeo', true).find((t) => t.slug === slug);

  if (!tool) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <h2 className="text-base font-bold text-slate-900">Ferramenta não encontrada</h2>
        <p className="text-sm text-slate-600 mt-1">
          A ferramenta solicitada não está registrada ou foi removida do módulo DEGEO.
        </p>
        <Link
          to="/degeo/ferramentas"
          className="inline-flex items-center justify-center min-h-[38px] px-4 py-2 mt-4 rounded-xl bg-brand-dark text-white text-xs font-bold"
        >
          Voltar às Ferramentas
        </Link>
      </div>
    );
  }

  return (
    <EmbeddedToolView
      tool={tool}
      backPath="/degeo/ferramentas"
      integrationNote={tool.description}
    />
  );
};
