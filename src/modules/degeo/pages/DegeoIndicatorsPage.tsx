import React from 'react';
import { DepartmentIndicators } from '../../../shared/components/DepartmentIndicators';
import { degeoModuleConfig } from '../module.config';

export const DegeoIndicatorsPage: React.FC = () => {
  return <DepartmentIndicators config={degeoModuleConfig} />;
};
