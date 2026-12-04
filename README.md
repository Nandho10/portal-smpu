# Portal Unificado SMPU — DECATER & DEGEO

**Prefeitura Municipal de Itaquaquecetuba · Secretaria Municipal de Planejamento Urbano**

Portal modular para controle diário de atividades dos servidores e acesso centralizado às ferramentas internas dos departamentos **DECATER** (Cadastro Territorial) e **DEGEO** (Geoprocessamento).

## Stack Tecnológica
- **React 19 + TypeScript + Vite 8 + React Router DOM 7 + Tailwind CSS v4** (alinhada ao CIM e ao GeoItaqua WebGIS)
- **Camada de Dados Desacoplada (`src/core/repositories/`):**
  - **Modo Local (padrão imediato sem `.env`):** persiste em `localStorage` com 4 perfis prontos para validar o RBAC (`Admin`, `Gestor Ambos`, `Apenas DECATER`, `Apenas DEGEO`).
  - **Modo Firebase (preferencial em produção):** Firebase Authentication + Cloud Firestore (`portal_users`, `portal_activities`, `portal_tools`), com regras RBAC em `firestore.rules`. Pode usar um projeto Spark gratuito ou compartilhar o projeto `censoimobiliario` sem conflito de coleções.
  - **Alternativa Supabase:** schema SQL com RLS pronto em `supabase/schema.sql`.

## Como Executar Localmente
```bash
npm install
npm run dev
```

## Como Conectar ao Firebase (Produção)
1. Copie `.env.example` para `.env`.
2. Defina `VITE_BACKEND_PROVIDER=firebase` e preencha as chaves `VITE_FIREBASE_*`.
3. Publique `firestore.rules` (caso utilize o projeto `censoimobiliario`, mescle mantendo as regras existentes das coleções `censos` e `bairros`).
4. Crie o primeiro administrador no Firebase Authentication e o documento correspondente em `portal_users/{uid}` com `role: "admin"`, `active: true` e `departments: ["decater", "degeo"]`. A partir daí, os demais servidores são cadastrados diretamente pelo **Painel Administrativo** do portal.

## Arquitetura Plug-and-Play
- **Adicionar colunas extras na planilha de um setor:** adicione entradas no array `extraColumns` em `src/modules/decater/module.config.ts` ou `src/modules/degeo/module.config.ts`.
- **Adicionar/editar/desativar ferramentas:** pelo **Painel Administrativo → Catálogo de Ferramentas** ou via `defaultTools` no `module.config.ts` do respectivo departamento.
