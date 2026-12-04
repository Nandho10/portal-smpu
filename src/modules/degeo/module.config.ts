import { DEFAULT_GEOPORTAL_URL } from '../../core/config/env';
import type { DepartmentModuleConfig } from '../../core/types';

export const degeoModuleConfig: DepartmentModuleConfig = {
  id: 'degeo',
  sigla: 'DEGEO',
  name: 'Departamento de Geoprocessamento',
  tagline: 'Cartografia Municipal, WebGIS e Inteligência Espacial',
  description:
    'Reúne o registro de demandas cartográficas, análises de zoneamento, atualização de bases vetoriais e o catálogo extensível de ferramentas GIS do município.',
  coverImage: '/assets/departments/degeo-bg.jpg',
  accentColor: '#00B5FF',
  highlights: [
    'Controle diário de análises espaciais e cartografia',
    'Integração preparada para Geoportal / WebGIS (GeoItaqua)',
    'Manutenção de bases vetoriais, zoneamento e mapas temáticos',
  ],
  suggestedActivities: [
    'Atualização de Base Cartográfica (Lotes)',
    'Análise de Zoneamento e Uso do Solo',
    'Elaboração de Mapa Temático',
    'Vetorização / Ajuste Topológico (QGIS)',
    'Emissão de Parecer Geográfico',
    'Atualização de Camadas no GeoItaqua',
    'Georreferenciamento de Imóvel / Gleba',
    'Exportação de Dados Espaciais (SHP/KML/GeoJSON)',
  ],
  suggestedOrigens: [
    '1Doc',
    'Demanda Interna DECATER',
    'Ofício Secretaria',
    'Processo Físico',
    'Solicitação Externa / Munícipe',
    'Demanda Gabinete / Planejamento',
    'Rotina de Base Cartográfica',
  ],
  /**
   * Estrutura pronta para expansão futura de colunas específicas do DEGEO
   * (ex.: Sistema de Referência, Camada GIS, Quadrícula).
   */
  extraColumns: [],
  defaultTools: [
    {
      id: 'degeo-geoportal',
      departmentId: 'degeo',
      slug: 'geoportal',
      name: 'GeoItaqua — Geoportal & Zoneamento (WebGIS)',
      shortName: 'GeoItaqua WebGIS',
      description:
        'Plataforma municipal de consulta de zoneamento, parâmetros construtivos, galeria de mapas oficiais e download de camadas geográficas.',
      category: 'WebGIS & Zoneamento',
      iconName: 'map',
      integrationMode: 'external',
      routeOrUrl: DEFAULT_GEOPORTAL_URL,
      enabled: true,
      badge: 'Slot Configurável',
      sortOrder: 1,
      isCore: false,
    },
  ],
};
