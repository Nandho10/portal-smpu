import React from 'react';
import { ActivitySheet } from '../../../shared/components/ActivitySheet/ActivitySheet';
import { degeoModuleConfig } from '../module.config';

export const DegeoActivitiesPage: React.FC = () => {
  return <ActivitySheet config={degeoModuleConfig} />;
};
