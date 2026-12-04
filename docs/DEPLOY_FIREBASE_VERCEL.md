# Guia de Ativação em Produção — Firebase + Vercel

Este guia descreve os passos objetivos para sair do **Modo Local (`localStorage`)** e colocar o **Portal Unificado SMPU (DECATER & DEGEO)** em produção real com **Firebase Authentication + Cloud Firestore** e hospedagem na **Vercel**.

---

## 1. Escolha do Projeto Firebase (Custo Zero)

Você tem duas opções gratuitas no plano **Spark**:

- **Opção A (Recomendada — Custo Zero / Sem criar novo projeto):** reutilizar o projeto `censoimobiliario` já existente.
  - O Portal usa exclusivamente as coleções `portal_users`, `portal_activities` e `portal_tools`, sem conflitar com `censos` e `bairros` do CIM.
- **Opção B:** criar um novo projeto Spark gratuito no [Firebase Console](https://console.firebase.google.com/) (ex.: `portal-smpu-itaqua`).

---

## 2. Configurar Firebase Authentication

1. No Firebase Console, acesse **Build → Authentication → Sign-in method**.
2. Ative o provedor **E-mail/senha** (*Email/Password*).
3. Na aba **Users**, clique em **Add user** para criar o primeiro administrador (ex.: `admin@itaquaquecetuba.sp.gov.br`) e copie o **User UID** gerado.

---

## 3. Criar o Primeiro Administrador no Cloud Firestore

1. Acesse **Build → Firestore Database → Dados**.
2. Crie a coleção `portal_users` com o **Document ID igual ao User UID** copiado no passo anterior e os campos:

```json
{
  "uid": "<COLE_O_UID_AQUI>",
  "nome": "Luiz Araujo",
  "email": "admin@itaquaquecetuba.sp.gov.br",
  "matricula": "SMPU-0001",
  "cargo": "Administrador do Portal",
  "role": "admin",
  "departments": ["decater", "degeo"],
  "disabledTools": [],
  "active": true,
  "createdAt": "2026-12-03T12:00:00.000Z",
  "updatedAt": "2026-12-03T12:00:00.000Z"
}
```

> **A partir daqui**, todos os demais servidores (DECATER, DEGEO ou ambos) serão cadastrados diretamente pelo **Painel Administrativo** do próprio Portal, sem precisar abrir o Firebase Console novamente.

---

## 4. Publicar as Regras de Segurança (`firestore.rules`)

1. No Firebase Console, acesse **Firestore Database → Regras (Rules)**.
2. Copie o conteúdo de `portal-smpu/firestore.rules`.
3. **Importante (se estiver usando a Opção A — projeto `censoimobiliario`):** antes de clicar em **Publicar**, mantenha dentro do bloco `match /databases/{database}/documents` as regras já existentes das coleções `censos` e `bairros` do CIM acima do `match /{document=**}` final.

---

## 5. Configurar Variáveis de Ambiente Localmente (`.env`)

1. Copie `portal-smpu/.env.example` para `portal-smpu/.env`.
2. Preencha com as credenciais do Web App no Firebase Console (**Configurações do Projeto → Seus apps → SDK setup**):

```env
VITE_BACKEND_PROVIDER=firebase
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...

# Opcional: URL do GeoItaqua WebGIS para o DEGEO
VITE_GEOPORTAL_URL=
```

3. Reinicie `npm run dev`. O cabeçalho do usuário passará a exibir **Ambiente: Firebase (Produção)** e a caixa de contas demo na tela de Login desaparecerá automaticamente.

---

## 6. Deploy na Vercel

1. Inicialize o Git em `portal-smpu/` e envie para o GitHub (repositório privado da equipe).
2. Na Vercel, importe o repositório selecionando o diretório `portal-smpu` (Framework Preset: **Vite**).
3. Em **Settings → Environment Variables**, adicione todas as variáveis `VITE_*` do passo 5.
4. Faça o deploy — o arquivo `vercel.json` já está configurado com rewrite SPA (`/(.*) → /index.html`).
5. No Firebase Console (**Authentication → Settings → Authorized domains**), adicione o domínio final da Vercel (ex.: `portal-smpu.vercel.app`) para liberar os e-mails de redefinição de senha.
