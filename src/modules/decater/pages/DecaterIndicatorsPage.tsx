import React from 'react';
import { DepartmentIndicators } from '../../../shared/components/DepartmentIndicators';
import { decaterModuleConfig } from '../module.config';

export const DecaterIndicatorsPage: React.FC = () => {
  return <DepartmentIndicators config={decaterModuleConfig} />;
};
