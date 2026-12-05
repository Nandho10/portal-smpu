# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Servidores técnicos (usuário principal):** técnicos lotados nos departamentos da Secretaria Municipal de Planejamento Urbano (inicialmente DECATER e DEGEO) que operam em desktop no escritório, registrando demandas diárias (protocolos 1Doc, processos físicos, ofícios, vistorias, atualizações cadastrais e demandas cartográficas) e acessando ferramentas especializadas do setor.
- **Gestores departamentais:** chefias e coordenadores que acompanham a fila operacional, auditam atividades da equipe, consolidam produtividade nos indicadores departamentais e prestam contas.
- **Administradores do portal:** responsáveis pelo cadastro e gestão de servidores, controle de acesso por departamento e por ferramenta (RBAC) e manutenção do catálogo extensível de ferramentas internas.

## Product Purpose

Centralizar em um único portal interno da Secretaria Municipal de Planejamento Urbano (SMPU) da Prefeitura Municipal de Itaquaquecetuba o controle diário de atividades dos servidores, os indicadores gerenciais de produtividade e o acesso organizado às ferramentas técnicas departamentais — substituindo planilhas avulsas (Excel/CSV espalhados) e links dispersos.

Sucesso significa que os servidores conseguem lançar, importar, filtrar e exportar sua rotina diária com rastreabilidade, os gestores enxergam a produtividade do departamento sem consolidação manual paralela, e novos departamentos ou ferramentas da SMPU podem ser acoplados sem reestruturar o portal.

## Positioning

Diferente de planilhas soltas ou portais genéricos de links, o Portal SMPU une em uma mesma arquitetura modular com controle de acesso por departamento (RBAC):
1. Registro diário padronizado de atividades com colunas extensíveis por setor e importação/exportação `.xlsx`/`.csv`;
2. Indicadores operacionais derivados diretamente dos registros reais de cada departamento;
3. Integração nativa ou configurável às ferramentas técnicas municipais (como o **CIM — Censo Imobiliário Municipal** com emissão de FAC/PDF no DECATER e o **GeoItaqua WebGIS** no DEGEO), mantendo compatibilidade com a base Firebase existente da prefeitura.

## Operating Context

- **Ambiente de trabalho:** uso interno exclusivo para servidores municipais, prioritariamente em computadores desktop nos escritórios da SMPU.
- **Departamentos iniciais:**
  - **DECATER** (Departamento de Cadastro Territorial): cadastro imobiliário, censo imobiliário (CIM), inscrições imobiliárias, desdobros/unificações, revisão de área construída e atendimentos ao contribuinte.
  - **DEGEO** (Departamento de Geoprocessamento): cartografia municipal, zoneamento e uso do solo, bases vetoriais (QGIS), mapas temáticos e manutenção do GeoItaqua WebGIS.
- **Documentos e rotinas reais:** protocolos **1Doc**, processos físicos, ofícios internos, Fichas de Atualização Cadastral (**FAC**), planilhas `.xlsx`/`.csv` importadas e exportadas, relatórios PDF do CIM e camadas geográficas (SHP/KML/GeoJSON).
- **Horizonte de expansão:** projetado como portal interno expansível para outros departamentos da SMPU no futuro, mantendo foco exclusivo em servidores municipais (sem área pública para munícipes no escopo atual).

## Capabilities and Constraints

- **Funcionalidades confirmadas no código:**
  - Autenticação e RBAC em três perfis (`admin`, `gestor`, `servidor`), com restrição granular por departamento (`decater`, `degeo`) e por ferramenta (`disabledTools`).
  - Planilha de atividades por departamento com status (`pendente`, `em_andamento`, `concluida`, `arquivada`), sugestões de atividades/origens, suporte a `extraColumns` configuráveis por departamento e importação/exportação `.xlsx`/`.csv`.
  - Painel de indicadores departamentais.
  - Catálogo de ferramentas internas (`internal`), embutidas (`embed`) ou externas (`external`), administrável pelo Painel Administrativo.
  - Módulo integrado **CIM (Censo Imobiliário Municipal)** no DECATER (listagem, formulário FAC, dashboard e geração de PDF).
  - Modo local imediato via `localStorage` (com perfis demo para validação de RBAC) e modo produção via Firebase Authentication + Cloud Firestore (com alternativa SQL/RLS para Supabase em `supabase/schema.sql`).
- **Restrições técnicas obrigatórias:**
  - **Compatibilidade com o projeto Firebase existente (`censoimobiliario`):** o portal deve operar exclusivamente sobre as coleções `portal_users`, `portal_activities` e `portal_tools`, sem conflitar nem alterar as coleções legadas `censos` e `bairros` do CIM e suas regras em `firestore.rules`.
  - **Hospedagem e arquitetura:** SPA React + TypeScript + Vite com rewrite SPA na Vercel (`vercel.json`).
- **Restrições legais e de privacidade obrigatórias:**
  - **LGPD:** dados pessoais e cadastrais de contribuintes (inscrições, titularidade, endereços, dados do CIM) exigem tratamento restrito a servidores autorizados; nunca expor dados reais de contribuintes em exemplos públicos, capturas de tela ou exportações indevidas.
- **Decisões em aberto:**
  - Quais serão os próximos departamentos da SMPU incorporados após DECATER e DEGEO e quais colunas específicas (`extraColumns`) cada setor exigirá.
  - Definição final da URL de produção do GeoItaqua WebGIS (`VITE_GEOPORTAL_URL`).

## Brand Commitments

- **Identidade institucional obrigatória:** **Portal Unificado SMPU — DECATER & DEGEO**, vinculado à **Secretaria Municipal de Planejamento Urbano · Prefeitura Municipal de Itaquaquecetuba**.
- **Conformidade vinculante:** seguir rigorosamente o **Manual de Identidade Visual da Prefeitura Municipal de Itaquaquecetuba (MIV PMI)** — preservando o brasão oficial, as assinaturas conjuntas oficiais da PMI/SMPU e a identidade institucional **Engrenagem Digital**.
- **Tom de voz:** institucional, técnico, claro e objetivo em português do Brasil (`pt-BR`), compatível com administração pública municipal.

## Evidence on Hand

- **Ativos institucionais oficiais no repositório:**
  - `public/assets/branding/brasao-pmi.png` e `public/assets/branding/brasao-pdf.png`
  - `public/assets/branding/logo-pmi-horizontal-light.png`, `logo-pmi-horizontal-dark.png`, `logo-pmi-vertical-light.png`, `logo-pmi-vertical-dark.png`
  - `public/assets/branding/logo-planejamento-light.png` e `logo-planejamento-dark.png`
  - `public/assets/branding/engrenagem-digital-fill.png`, `engrenagem-digital-outline.png`, `limite-municipal.svg`, `malha-urbana.svg`
  - `public/assets/departments/decater-bg.jpg` e `public/assets/departments/degeo-bg.jpg`
  - Fontes institucionais `Sora` em `public/fonts/`
- **Documentação técnica e operacional:** `README.md`, `docs/DEPLOY_FIREBASE_VERCEL.md`, `firestore.rules` e `supabase/schema.sql`.
- **Ausências que não devem ser fabricadas:** não há métricas públicas de desempenho, depoimentos de servidores, estudos de caso ou indicadores históricos reais no repositório; qualquer dado demonstrativo deve permanecer explicitamente fictício e isolado ao modo local.

## Product Principles

1. **Operação diária sem atrito:** priorizar velocidade de lançamento, leitura densa e clareza operacional para uso contínuo em desktop no escritório.
2. **Modularidade por departamento:** cada departamento opera com isolamento de permissões, ferramentas e colunas extensíveis, permitindo incorporar novos setores da SMPU sem retrabalho estrutural.
3. **Institucionalidade e rastreabilidade:** manter aderência estrita ao MIV da Prefeitura de Itaquaquecetuba e rastreabilidade clara de origem, responsável e status em cada atividade.
4. **Privacidade e integridade de dados públicos:** proteger dados cadastrais sob a LGPD e preservar integralmente a convivência segura com as coleções legadas do CIM no Firebase.
5. **Acessibilidade como requisito de serviço público:** garantir operação confiável por teclado, contraste adequado e previsibilidade compatíveis com WCAG AA / eMAG.

## Accessibility & Inclusion

- Conformidade formal requerida com **WCAG 2.1/2.2 nível AA** e diretrizes brasileiras de acessibilidade em governo digital (**eMAG**) para atendimento aos servidores públicos municipais.
- Suporte completo a navegação por teclado, indicadores claros de foco (`:focus-visible`), feedback semântico para leitores de tela (`aria-live`, rótulos explícitos em formulários e tabelas) e respeito a `prefers-reduced-motion`.
