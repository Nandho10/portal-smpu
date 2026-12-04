import React from 'react';
import { DepartmentWorkspaceLayout } from '../../../shared/components/DepartmentWorkspaceLayout';
import { degeoModuleConfig } from '../module.config';

export const DegeoLayout: React.FC = () => {
  return <DepartmentWorkspaceLayout config={degeoModuleConfig} />;
};
