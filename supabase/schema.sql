-- ============================================================================
-- Portal Unificado SMPU (DECATER & DEGEO) — Schema Alternativo Supabase (PostgreSQL)
-- Use este script caso opte pelo Supabase em vez de Firebase Cloud Firestore.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Departamentos
create table if not exists public.portal_departments (
  id text primary key check (id in ('decater', 'degeo')),
  sigla text not null,
  nome text not null,
  descricao text not null,
  extra_columns_schema jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.portal_departments (id, sigla, nome, descricao)
values
  ('decater', 'DECATER', 'Departamento de Cadastro Territorial', 'Gestão do cadastro imobiliário, censos, atualizações cadastrais e demandas territoriais.'),
  ('degeo', 'DEGEO', 'Departamento de Geoprocessamento', 'Inteligência geográfica, cartografia municipal, bases espaciais e WebGIS.')
on conflict (id) do nothing;

-- 2. Perfis de Usuários e Permissões (vinculados ao auth.users)
create table if not exists public.portal_users (
  uid uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  email text not null unique,
  matricula text default '',
  cargo text default '',
  role text not null check (role in ('admin', 'gestor', 'servidor')) default 'servidor',
  departments text[] not null default '{}',
  disabled_tools text[] not null default '{}',
  active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Registro de Atividades (Planilha Unificada + campos extensíveis em JSONB)
create table if not exists public.portal_activities (
  id uuid primary key default gen_random_uuid(),
  department_id text not null references public.portal_departments(id),
  data date not null default current_date,
  atividade text not null,
  origem text not null default '',
  numero text not null default '',
  inscricao text not null default '',
  funcionario_id text not null default '',
  funcionario_nome text not null,
  status text not null check (status in ('pendente', 'em_andamento', 'concluida', 'arquivada')) default 'em_andamento',
  descricao text not null default '',
  observacoes text not null default '',
  custom_fields jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_portal_activities_dept_date
  on public.portal_activities (department_id, data desc);

-- 4. Catálogo Dinâmico de Ferramentas
create table if not exists public.portal_tools (
  id text primary key,
  department_id text not null references public.portal_departments(id),
  slug text not null,
  name text not null,
  description text not null default '',
  integration_mode text not null check (integration_mode in ('internal', 'embed', 'external')),
  route_or_url text not null default '',
  enabled boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

-- 5. Row Level Security (RBAC por Departamento)
alter table public.portal_users enable row level security;
alter table public.portal_activities enable row level security;
alter table public.portal_tools enable row level security;

create or replace function public.portal_is_admin()
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.portal_users
    where uid = auth.uid() and active = true and role = 'admin'
  );
$$;

create or replace function public.portal_has_department(dept text)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.portal_users
    where uid = auth.uid()
      and active = true
      and (role = 'admin' or dept = any(departments))
  );
$$;

create policy "users_select_authenticated" on public.portal_users
  for select using (
    uid = auth.uid() or exists (
      select 1 from public.portal_users me where me.uid = auth.uid() and me.active = true
    )
  );

create policy "users_admin_write" on public.portal_users
  for all using (public.portal_is_admin()) with check (public.portal_is_admin());

create policy "activities_dept_select" on public.portal_activities
  for select using (public.portal_has_department(department_id));

create policy "activities_dept_insert" on public.portal_activities
  for insert with check (public.portal_has_department(department_id));

create policy "activities_dept_update" on public.portal_activities
  for update using (public.portal_has_department(department_id))
  with check (public.portal_has_department(department_id));

create policy "activities_dept_delete" on public.portal_activities
  for delete using (
    public.portal_is_admin()
    or (public.portal_has_department(department_id) and created_by = auth.uid())
  );

create policy "tools_dept_select" on public.portal_tools
  for select using (public.portal_has_department(department_id));

create policy "tools_admin_write" on public.portal_tools
  for all using (public.portal_is_admin()) with check (public.portal_is_admin());
