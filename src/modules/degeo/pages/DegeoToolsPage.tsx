import React from 'react';
import { DepartmentToolsView } from '../../../shared/components/DepartmentToolsView';

export const DegeoToolsPage: React.FC = () => (
  <DepartmentToolsView
    departmentId="degeo"
    title="Ferramentas do DEGEO"
    subtitle="Aplicações de geoprocessamento, consulta de zoneamento, WebGIS e gestão de bases cartográficas municipais."
    emptyAdminHint="Ative ou cadastre ferramentas para o DEGEO no catálogo do Painel Administrativo."
    emptyUserHint="Solicite ao administrador da SMPU a ativação das ferramentas necessárias para sua rotina no DEGEO."
  />
);
