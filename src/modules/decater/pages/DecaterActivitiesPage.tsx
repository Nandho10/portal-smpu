import React from 'react';
import { ActivitySheet } from '../../../shared/components/ActivitySheet/ActivitySheet';
import { decaterModuleConfig } from '../module.config';

export const DecaterActivitiesPage: React.FC = () => {
  return <ActivitySheet config={decaterModuleConfig} />;
};
