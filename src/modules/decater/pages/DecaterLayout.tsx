import React from 'react';
import { DepartmentWorkspaceLayout } from '../../../shared/components/DepartmentWorkspaceLayout';
import { decaterModuleConfig } from '../module.config';

export const DecaterLayout: React.FC = () => {
  return <DepartmentWorkspaceLayout config={decaterModuleConfig} />;
};
