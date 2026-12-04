import { decaterModuleConfig } from '../../modules/decater/module.config';
import { degeoModuleConfig } from '../../modules/degeo/module.config';
import type { DepartmentId, DepartmentModuleConfig, ToolDefinition } from '../types';

export const DEPARTMENT_REGISTRY: Record<DepartmentId, DepartmentModuleConfig> = {
  decater: decaterModuleConfig,
  degeo: degeoModuleConfig,
};

export const DEPARTMENT_LIST: DepartmentModuleConfig[] = [
  decaterModuleConfig,
  degeoModuleConfig,
];

export function getDepartmentConfig(id: DepartmentId): DepartmentModuleConfig {
  return DEPARTMENT_REGISTRY[id];
}

export function getAllDefaultTools(): ToolDefinition[] {
  return DEPARTMENT_LIST.flatMap((dept) => dept.defaultTools).sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
}
