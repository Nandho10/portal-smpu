import React from 'react';
import { DepartmentToolsView } from '../../../shared/components/DepartmentToolsView';

export const DecaterToolsPage: React.FC = () => (
  <DepartmentToolsView
    departmentId="decater"
    title="Ferramentas do DECATER"
    subtitle="Sistemas internos de apoio ao Cadastro Territorial, censos imobiliários e vistorias."
    emptyAdminHint="Ative ou cadastre ferramentas para o DECATER no catálogo do Painel Administrativo."
    emptyUserHint="Solicite ao administrador da SMPU a ativação das ferramentas necessárias para sua rotina no DECATER."
  />
);
