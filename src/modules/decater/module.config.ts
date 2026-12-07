import type { DepartmentModuleConfig } from '../../core/types';

export const decaterModuleConfig: DepartmentModuleConfig = {
  id: 'decater',
  sigla: 'DECATER',
  name: 'Departamento de Cadastro Territorial',
  tagline: 'Cadastro Imobiliário, Censos e Gestão de Inscrições',
  description:
    'Centraliza o controle diário de demandas cadastrais, atualizações de imóveis, processos de desdobro/unificação e o acesso integrado ao sistema CIM.',
  coverImage: '/assets/departments/decater-bg.webp',
  highlights: [
    'Controle diário de atividades e produtividade cadastral',
    'Sistema CIM — Censo Imobiliário Municipal integrado',
    'Gestão de inscrições, protocolos 1Doc e processos físicos',
  ],
  suggestedActivities: [
    'Atualização Cadastral (FAC)',
    'Conferência Censo Imobiliário (CIM)',
    'Desdobro / Unificação de Lote',
    'Certidão de Valor Venal / Numeração',
    'Revisão de Área Construída',
    'Alteração de Titularidade / Lançamento',
    'Vistoria Técnica em Campo',
    'Atendimento ao Contribuinte',
  ],
  suggestedOrigens: [
    '1Doc',
    'Processo Físico',
    'Levantamento de Campo',
    'Atendimento Presencial',
    'Ofício Secretaria',
    'Demanda Interna DEGEO',
    'E-mail Institucional',
  ],
  /**
   * Estrutura pronta para expansão futura de colunas específicas do DECATER
   * sem precisar alterar o núcleo da tabela de atividades.
   */
  extraColumns: [],
  defaultTools: [
    {
      id: 'decater-cim',
      departmentId: 'decater',
      slug: 'cim',
      name: 'CIM — Censo Imobiliário Municipal',
      shortName: 'CIM (Censo)',
      description:
        'Sistema de elaboração de Fichas de Atualização Cadastral (FAC), listagem de levantamentos, geração de PDFs e painel gerencial do censo imobiliário.',
      category: 'Cadastro Imobiliário',
      iconName: 'clipboard',
      integrationMode: 'internal',
      routeOrUrl: '/decater/ferramentas/cim',
      enabled: true,
      badge: 'Sessão Integrada',
      sortOrder: 1,
      isCore: true,
    },
    {
      id: 'decater-arquivos',
      departmentId: 'decater',
      departments: ['decater'],
      slug: 'arquivos',
      name: 'Servidor de Arquivos — DECATER',
      shortName: 'Arquivos DECATER',
      description:
        'Atalho rápido na rede interna para \\\\DESKTOP-D94HCC9\\Servidor-DECATER: cópia em 1 clique, atalhos de subpastas frequentes e guia para mapear como unidade de rede (Z:).',
      category: 'Repositório Interno',
      iconName: 'file-search',
      integrationMode: 'internal',
      routeOrUrl: '/decater/ferramentas/arquivos',
      enabled: true,
      badge: 'Rede Interna',
      sortOrder: 2,
      isCore: true,
    },
  ],
};
