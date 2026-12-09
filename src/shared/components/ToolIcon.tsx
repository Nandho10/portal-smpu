import React, { useEffect, useState } from 'react';
import {
  ClipboardList,
  Compass,
  Database,
  FileSearch,
  FolderOpen,
  Layers,
  Map,
  Wrench,
} from 'lucide-react';
import type { ToolDefinition, ToolIconName } from '../../core/types';

interface ToolIconProps {
  name: ToolIconName;
  size?: number;
  className?: string;
}

export const ToolIcon: React.FC<ToolIconProps> = ({ name, size = 20, className }) => {
  switch (name) {
    case 'clipboard':
      return <ClipboardList size={size} className={className} aria-hidden="true" />;
    case 'map':
      return <Map size={size} className={className} aria-hidden="true" />;
    case 'layers':
      return <Layers size={size} className={className} aria-hidden="true" />;
    case 'database':
      return <Database size={size} className={className} aria-hidden="true" />;
    case 'file-search':
      return <FileSearch size={size} className={className} aria-hidden="true" />;
    case 'compass':
      return <Compass size={size} className={className} aria-hidden="true" />;
    default:
      return <Wrench size={size} className={className} aria-hidden="true" />;
  }
};

export interface ToolBrandVisual {
  logoSrc?: string;
  /** True quando o próprio logo já preenche o quadrado arredondado (ex.: Aprova) */
  fullBleed?: boolean;
  /** True quando o logo vem de um fallback genérico de favicon externo */
  isExternalFavicon?: boolean;
  /** Usa ícone de pasta estilizado para o Servidor de Arquivos */
  folderStyle?: boolean;
  containerClass: string;
  accentBarClass: string;
}

function getHostname(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.hostname.toLowerCase();
    }
  } catch {
    // URL interna ou inválida
  }
  return '';
}

export function resolveToolBrandVisual(
  tool: Pick<ToolDefinition, 'id' | 'slug' | 'name' | 'routeOrUrl' | 'integrationMode'>
): ToolBrandVisual {
  const haystack = `${tool.id} ${tool.slug} ${tool.name} ${tool.routeOrUrl || ''}`.toLowerCase();
  const hostname = getHostname(tool.routeOrUrl);

  if (haystack.includes('geopixel') || haystack.includes('geoitaqua')) {
    return {
      logoSrc: '/assets/tools/geopixel.png',
      containerClass:
        'bg-white border-emerald-200/80 group-hover:border-emerald-400/70 group-hover:shadow-emerald-500/15',
      accentBarClass: 'from-emerald-500 via-teal-400 to-sky-500',
    };
  }

  if (haystack.includes('aprova')) {
    return {
      logoSrc: '/assets/tools/aprova.svg',
      fullBleed: true,
      containerClass:
        'bg-[#262626] border-slate-700/70 group-hover:border-cyan-400/70 group-hover:shadow-cyan-500/20',
      accentBarClass: 'from-cyan-400 via-sky-400 to-brand-primary',
    };
  }

  if (haystack.includes('siltecnologia') || /\bsil\b/.test(haystack)) {
    return {
      logoSrc: '/assets/tools/sil.png',
      containerClass:
        'bg-white border-lime-200/90 group-hover:border-lime-500/70 group-hover:shadow-lime-500/15',
      accentBarClass: 'from-lime-500 via-emerald-500 to-teal-500',
    };
  }

  if (haystack.includes('1doc')) {
    return {
      logoSrc: '/assets/tools/1doc.svg',
      containerClass:
        'bg-white border-blue-200/80 group-hover:border-blue-500/60 group-hover:shadow-blue-500/15',
      accentBarClass: 'from-[#0058DB] via-sky-500 to-cyan-400',
    };
  }

  if (tool.slug === 'cim' || tool.id === 'decater-cim') {
    return {
      logoSrc: '/assets/branding/brasao-pmi.png',
      containerClass:
        'bg-white border-blue-200/80 group-hover:border-brand-primary/50 group-hover:shadow-blue-500/15',
      accentBarClass: 'from-brand-primary via-brand-cyan to-brand-sky',
    };
  }

  if (tool.slug === 'arquivos' || tool.id === 'decater-arquivos') {
    return {
      folderStyle: true,
      containerClass:
        'bg-amber-50 border-amber-200/90 text-amber-600 group-hover:border-amber-400/80 group-hover:shadow-amber-500/15',
      accentBarClass: 'from-amber-400 via-amber-500 to-orange-400',
    };
  }

  // Fallback inteligente para qualquer outra ferramenta externa cadastrada no futuro
  if (hostname) {
    return {
      logoSrc: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=128`,
      isExternalFavicon: true,
      containerClass:
        'bg-white border-slate-200 group-hover:border-brand-primary/40 group-hover:shadow-blue-500/10',
      accentBarClass: 'from-brand-primary via-brand-cyan to-brand-sky',
    };
  }

  return {
    containerClass:
      'bg-blue-50 border-blue-100 text-brand-dark group-hover:border-brand-primary/40 group-hover:shadow-blue-500/10',
    accentBarClass: 'from-brand-primary via-brand-cyan to-brand-sky',
  };
}

interface ToolBrandBadgeProps {
  tool: Pick<ToolDefinition, 'id' | 'slug' | 'name' | 'routeOrUrl' | 'integrationMode' | 'iconName'>;
  size?: 'md' | 'lg';
}

export const ToolBrandBadge: React.FC<ToolBrandBadgeProps> = ({ tool, size = 'lg' }) => {
  const visual = resolveToolBrandVisual(tool);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [visual.logoSrc]);

  const boxSizeClass = size === 'lg' ? 'w-14 h-14 rounded-2xl' : 'w-11 h-11 rounded-xl';
  const iconSize = size === 'lg' ? 24 : 20;

  return (
    <div
      className={`${boxSizeClass} border flex items-center justify-center shrink-0 overflow-hidden shadow-xs transition-all duration-300 ease-out will-change-transform [@media(hover:hover)]:group-hover:scale-110 [@media(hover:hover)]:group-hover:-translate-y-0.5 group-hover:shadow-md ${visual.containerClass}`}
    >
      {visual.logoSrc && !imgFailed ? (
        <img
          src={visual.logoSrc}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          onLoad={(e) => {
            // Google S2 retorna um globo genérico de 16x16 quando o domínio não possui favicon indexado
            if (visual.isExternalFavicon && e.currentTarget.naturalWidth <= 16) {
              setImgFailed(true);
            }
          }}
          onError={() => setImgFailed(true)}
          className={
            visual.fullBleed
              ? 'w-full h-full object-cover'
              : size === 'lg'
                ? 'w-10 h-10 object-contain'
                : 'w-7 h-7 object-contain'
          }
        />
      ) : visual.folderStyle ? (
        <FolderOpen size={iconSize} aria-hidden="true" />
      ) : (
        <ToolIcon name={tool.iconName} size={iconSize} />
      )}
    </div>
  );
};
