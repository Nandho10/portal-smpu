import React from 'react';
import {
  ClipboardList,
  Compass,
  Database,
  FileSearch,
  Layers,
  Map,
  Wrench,
} from 'lucide-react';
import type { ToolIconName } from '../../core/types';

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
