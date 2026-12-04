import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Check,
  Globe2,
  Loader2,
  Pencil,
  Plus,
  Power,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import { PortalShell } from '../../core/layout/PortalShell';
import { useTools } from '../../core/registry/ToolsContext';
import { portalBackend } from '../../core/repositories';
import {
  USER_ROLE_LABELS,
  type CreateUserInput,
  type DepartmentId,
  type ToolDefinition,
  type ToolIconName,
  type ToolIntegrationMode,
  type UserProfile,
  type UserRole,
} from '../../core/types';
import { ToolIcon } from '../../shared/components/ToolIcon';

type AdminTab = 'users' | 'tools';

interface UserFormState {
  uid?: string;
  nome: string;
  email: string;
  password: string;
  matricula: string;
  cargo: string;
  role: UserRole;
  departments: DepartmentId[];
  active: boolean;
}

const EMPTY_USER_FORM: UserFormState = {
  nome: '',
  email: '',
  password: '',
  matricula: '',
  cargo: '',
  role: 'servidor',
  departments: ['decater'],
  active: true,
};

interface ToolFormState {
  id?: string;
  departmentId: DepartmentId;
  slug: string;
  name: string;
  shortName: string;
  description: string;
  category: string;
  iconName: ToolIconName;
  integrationMode: ToolIntegrationMode;
  routeOrUrl: string;
  enabled: boolean;
  sortOrder: number;
}

const EMPTY_TOOL_FORM: ToolFormState = {
  departmentId: 'decater',
  slug: '',
  name: '',
  shortName: '',
  description: '',
  category: 'Ferramenta Departamental',
  iconName: 'wrench',
  integrationMode: 'embed',
  routeOrUrl: '',
  enabled: true,
  sortOrder: 10,
};

export const AdminPage: React.FC = () => {
  const { user: currentUser, provider } = useAuth();
  const { tools, upsertTool, toggleTool, removeTool } = useTools();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab: AdminTab = searchParams.get('tab') === 'tools' ? 'tools' : 'users';
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);

  // Estado de Usuários
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [userSearch, setUserSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<'all' | DepartmentId>('all');
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState<UserFormState>(EMPTY_USER_FORM);
  const [savingUser, setSavingUser] = useState(false);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  // Estado de Ferramentas
  const [toolModalOpen, setToolModalOpen] = useState(false);
  const [toolForm, setToolForm] = useState<ToolFormState>(EMPTY_TOOL_FORM);
  const [savingTool, setSavingTool] = useState(false);
  const [confirmDeleteToolId, setConfirmDeleteToolId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param === 'tools') setActiveTab('tools');
    else if (param === 'users') setActiveTab('users');
  }, [searchParams]);

  const switchTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const list = await portalBackend.users.list();
      setUsers(list);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao listar usuários.');
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (deptFilter !== 'all' && u.role !== 'admin' && !u.departments.includes(deptFilter)) {
        return false;
      }
      if (q) {
        const hay = `${u.nome} ${u.email} ${u.matricula} ${u.cargo}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, userSearch, deptFilter]);

  const userStats = useMemo(() => {
    const total = users.length;
    const ativos = users.filter((u) => u.active).length;
    const decater = users.filter((u) => u.role === 'admin' || u.departments.includes('decater')).length;
    const degeo = users.filter((u) => u.role === 'admin' || u.departments.includes('degeo')).length;
    return { total, ativos, decater, degeo };
  }, [users]);

  const openCreateUser = () => {
    setUserForm(EMPTY_USER_FORM);
    setUserModalOpen(true);
  };

  const openEditUser = (target: UserProfile) => {
    setUserForm({
      uid: target.uid,
      nome: target.nome,
      email: target.email,
      password: '',
      matricula: target.matricula || '',
      cargo: target.cargo || '',
      role: target.role,
      departments: target.role === 'admin' ? ['decater', 'degeo'] : [...target.departments],
      active: target.active,
    });
    setUserModalOpen(true);
  };

  const toggleFormDepartment = (dept: DepartmentId) => {
    setUserForm((prev) => {
      const exists = prev.departments.includes(dept);
      const next = exists
        ? prev.departments.filter((d) => d !== dept)
        : [...prev.departments, dept];
      return { ...prev, departments: next };
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    if (userForm.role !== 'admin' && userForm.departments.length === 0) {
      showToast('error', 'Selecione pelo menos um departamento (DECATER e/ou DEGEO).');
      return;
    }

    setSavingUser(true);
    try {
      if (userForm.uid) {
        const isSelf = userForm.uid === currentUser.uid;
        if (isSelf && (userForm.role !== 'admin' || !userForm.active)) {
          throw new Error('Você não pode remover seu próprio papel de administrador ou se desativar.');
        }

        const updated = await portalBackend.users.update(userForm.uid, {
          nome: userForm.nome.trim(),
          matricula: userForm.matricula.trim(),
          cargo: userForm.cargo.trim(),
          role: userForm.role,
          departments: userForm.role === 'admin' ? ['decater', 'degeo'] : userForm.departments,
          active: userForm.active,
        });
        setUsers((prev) =>
          prev
            .map((u) => (u.uid === updated.uid ? updated : u))
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
        );
        showToast('success', `Permissões de ${updated.nome} atualizadas.`);
      } else {
        if (userForm.password.length < 6) {
          throw new Error('A senha inicial deve possuir no mínimo 6 caracteres.');
        }
        const payload: CreateUserInput = {
          nome: userForm.nome.trim(),
          email: userForm.email.trim(),
          password: userForm.password,
          matricula: userForm.matricula.trim(),
          cargo: userForm.cargo.trim(),
          role: userForm.role,
          departments: userForm.role === 'admin' ? ['decater', 'degeo'] : userForm.departments,
          active: userForm.active,
        };
        const created = await portalBackend.users.create(payload, currentUser.uid);
        setUsers((prev) => [...prev, created].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
        showToast('success', `Servidor ${created.nome} cadastrado com sucesso.`);
      }
      setUserModalOpen(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar usuário.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleActive = async (target: UserProfile) => {
    if (target.uid === currentUser?.uid) {
      showToast('error', 'Não é possível desativar sua própria conta de administrador.');
      return;
    }
    try {
      const updated = await portalBackend.users.update(target.uid, { active: !target.active });
      setUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
      showToast(
        'success',
        `${updated.nome} ${updated.active ? 'reativado(a)' : 'desativado(a)'} com sucesso.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao alterar status.');
    }
  };

  const handleDeleteUser = async (uid: string) => {
    if (uid === currentUser?.uid) {
      showToast('error', 'Não é possível excluir a conta em uso.');
      return;
    }
    try {
      await portalBackend.users.remove(uid);
      setUsers((prev) => prev.filter((u) => u.uid !== uid));
      setConfirmDeleteUid(null);
      showToast('success', 'Usuário removido do portal.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao remover usuário.');
    }
  };

  // --- Gestão de Ferramentas ---
  const openCreateTool = () => {
    setToolForm(EMPTY_TOOL_FORM);
    setToolModalOpen(true);
  };

  const openEditTool = (tool: ToolDefinition) => {
    setToolForm({
      id: tool.id,
      departmentId: tool.departmentId,
      slug: tool.slug,
      name: tool.name,
      shortName: tool.shortName,
      description: tool.description,
      category: tool.category,
      iconName: tool.iconName,
      integrationMode: tool.integrationMode,
      routeOrUrl: tool.routeOrUrl,
      enabled: tool.enabled,
      sortOrder: tool.sortOrder,
    });
    setToolModalOpen(true);
  };

  const handleSaveTool = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSlug = toolForm.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-|-$/g, '');

    if (!cleanSlug || !toolForm.name.trim()) {
      showToast('error', 'Informe o nome e o identificador (slug) da ferramenta.');
      return;
    }

    setSavingTool(true);
    try {
      const id = toolForm.id || `${toolForm.departmentId}-${cleanSlug}`;
      await upsertTool({
        id,
        departmentId: toolForm.departmentId,
        slug: cleanSlug,
        name: toolForm.name.trim(),
        shortName: toolForm.shortName.trim() || toolForm.name.trim(),
        description: toolForm.description.trim(),
        category: toolForm.category.trim() || 'Ferramenta Departamental',
        iconName: toolForm.iconName,
        integrationMode: toolForm.integrationMode,
        routeOrUrl: toolForm.routeOrUrl.trim(),
        enabled: toolForm.enabled,
        sortOrder: Number(toolForm.sortOrder) || 10,
      });
      setToolModalOpen(false);
      showToast('success', `Ferramenta "${toolForm.name.trim()}" salva no catálogo modular.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar ferramenta.');
    } finally {
      setSavingTool(false);
    }
  };

  return (
    <PortalShell>
      {/* Cabeçalho da Área Admin */}
      <div className="bg-brand-darker text-white border-b border-white/15">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/12 border border-white/20 text-[11px] font-extrabold uppercase tracking-[0.14em] text-brand-sky">
              <ShieldCheck size={13} aria-hidden="true" />
              <span>Administração &amp; RBAC</span>
            </span>
            <h1 className="mt-2 text-xl sm:text-2xl font-extrabold tracking-tight">
              Painel Administrativo do Portal SMPU
            </h1>
            <p className="text-xs sm:text-sm text-white/80 mt-0.5">
              Gerencie servidores, alocações departamentais (DECATER / DEGEO) e o catálogo modular
              de ferramentas.
            </p>
          </div>

          <span className="self-start sm:self-center inline-flex items-center px-3 py-1.5 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white/90">
            Backend ativo:{' '}
            <strong className="ml-1 text-brand-sky uppercase">
              {provider === 'firebase' ? 'Firebase (Auth + Firestore)' : 'Local (Demo)'}
            </strong>
          </span>
        </div>
      </div>

      {/* Abas */}
      <div className="bg-white border-b border-slate-200 sticky top-[74px] z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center gap-1 pt-2 -mb-px">
          <button
            type="button"
            onClick={() => switchTab('users')}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'users'
                ? 'border-brand-primary text-brand-dark bg-blue-50/40 rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users size={15} aria-hidden="true" />
            <span>Usuários e Permissões</span>
            <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] tabular-nums">
              {users.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('tools')}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'tools'
                ? 'border-brand-primary text-brand-dark bg-blue-50/40 rounded-t-lg'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wrench size={15} aria-hidden="true" />
            <span>Catálogo de Ferramentas</span>
            <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] tabular-nums">
              {tools.length}
            </span>
          </button>
        </div>
      </div>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Fechar mensagem"
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* ==================== ABA 1: USUÁRIOS E PERMISSÕES ==================== */}
        {activeTab === 'users' && (
          <div className="space-y-5 animate-fade-up">
            {/* Resumo */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-xs">
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-brand-dark flex items-center justify-center shrink-0">
                  <Users size={20} aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Servidores Cadastrados
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                    {userStats.total}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-xs">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <ShieldCheck size={20} aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Contas Ativas
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                    {userStats.ativos}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-xs">
                <div className="w-11 h-11 rounded-xl bg-indigo-50 text-brand-primary flex items-center justify-center shrink-0">
                  <Building2 size={20} aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Acesso ao DECATER
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                    {userStats.decater}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-xs">
                <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                  <Globe2 size={20} aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Acesso ao DEGEO
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                    {userStats.degeo}
                  </p>
                </div>
              </div>
            </div>

            {/* Tabela de Usuários */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-1 items-center gap-2.5 flex-wrap">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <label htmlFor="admin-user-search" className="sr-only">
                      Buscar servidor
                    </label>
                    <Search
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-user-search"
                      type="search"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Buscar por nome, e-mail, matrícula..."
                      className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>

                  <select
                    aria-label="Filtrar por departamento"
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value as 'all' | DepartmentId)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="all">Todos os departamentos</option>
                    <option value="decater">Alocados no DECATER</option>
                    <option value="degeo">Alocados no DEGEO</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={openCreateUser}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <UserPlus size={15} aria-hidden="true" />
                  <span>Cadastrar Servidor</span>
                </button>
              </div>

              {loadingUsers ? (
                <div className="py-16 flex flex-col items-center gap-2 text-slate-600">
                  <Loader2 size={24} className="animate-spin text-brand-dark" />
                  <span className="text-xs font-medium">Carregando usuários...</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        <th className="px-5 py-3">Servidor</th>
                        <th className="px-4 py-3">Matrícula / Cargo</th>
                        <th className="px-4 py-3">Perfil (Role)</th>
                        <th className="px-4 py-3">Alocação no Portal</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredUsers.map((item) => {
                        const isSelf = item.uid === currentUser?.uid;
                        const effectiveDepts: DepartmentId[] =
                          item.role === 'admin' ? ['decater', 'degeo'] : item.departments;

                        return (
                          <tr key={item.uid} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-5 py-3.5">
                              <p className="font-bold text-slate-900">
                                {item.nome}
                                {isSelf && (
                                  <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-brand-primary border border-blue-200">
                                    Você
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                                {item.email}
                              </p>
                            </td>

                            <td className="px-4 py-3.5">
                              <p className="font-mono text-slate-700 font-semibold">
                                {item.matricula || '—'}
                              </p>
                              <p className="text-[11px] text-slate-500">{item.cargo || '—'}</p>
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-bold ${
                                  item.role === 'admin'
                                    ? 'bg-blue-50 text-brand-dark border-blue-200'
                                    : item.role === 'gestor'
                                      ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                      : 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {USER_ROLE_LABELS[item.role]}
                              </span>
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {effectiveDepts.includes('decater') && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-brand-dark border border-blue-200 text-[11px] font-bold">
                                    <Building2 size={11} aria-hidden="true" />
                                    DECATER
                                  </span>
                                )}
                                {effectiveDepts.includes('degeo') && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-bold">
                                    <Globe2 size={11} aria-hidden="true" />
                                    DEGEO
                                  </span>
                                )}
                                {effectiveDepts.length === 0 && (
                                  <span className="text-slate-400">Sem alocação</span>
                                )}
                              </div>
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                  item.active
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    item.active ? 'bg-emerald-500' : 'bg-rose-500'
                                  }`}
                                />
                                {item.active ? 'Ativo' : 'Inativo'}
                              </span>
                            </td>

                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              {confirmDeleteUid === item.uid ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(item.uid)}
                                    className="px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Excluir
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUid(null)}
                                    className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditUser(item)}
                                    className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-brand-dark hover:bg-blue-50 cursor-pointer"
                                    title="Editar permissões"
                                    aria-label={`Editar ${item.nome}`}
                                  >
                                    <Pencil size={15} />
                                  </button>
                                  {!isSelf && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleToggleActive(item)}
                                        className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                                        title={item.active ? 'Desativar conta' : 'Reativar conta'}
                                        aria-label={
                                          item.active
                                            ? `Desativar ${item.nome}`
                                            : `Reativar ${item.nome}`
                                        }
                                      >
                                        <Power size={15} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteUid(item.uid)}
                                        className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                        title="Excluir servidor"
                                        aria-label={`Excluir ${item.nome}`}
                                      >
                                        <Trash2 size={15} />
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== ABA 2: CATÁLOGO DE FERRAMENTAS ==================== */}
        {activeTab === 'tools' && (
          <div className="space-y-5 animate-fade-up">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Ferramentas Departamentais (Plug-and-Play)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Ative, desative, configure a URL do CIM / Geoportal ou cadastre novas ferramentas
                  em DECATER ou DEGEO sem impactar o núcleo do portal.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateTool}
                className="inline-flex items-center gap-1.5 self-start sm:self-center min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Plus size={15} aria-hidden="true" />
                <span>Nova Ferramenta</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {tools.map((tool) => (
                <div
                  key={tool.id}
                  className={`bg-white rounded-2xl border p-5 shadow-xs transition-opacity ${
                    tool.enabled ? 'border-slate-200' : 'border-slate-200 opacity-65'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-brand-dark flex items-center justify-center shrink-0">
                        <ToolIcon name={tool.iconName} size={20} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-brand-dark text-white text-[10px] font-extrabold uppercase tracking-wider">
                            {tool.departmentId}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                            {tool.integrationMode}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              tool.enabled
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {tool.enabled ? 'Ativa' : 'Desativada'}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-extrabold text-slate-900">
                          {tool.name}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1">{tool.description}</p>
                        <p className="text-[11px] font-mono text-slate-500 mt-2 truncate">
                          Destino: {tool.routeOrUrl || '(URL não definida)'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleTool(tool.id, !tool.enabled);
                        showToast(
                          'success',
                          `Ferramenta "${tool.shortName}" ${!tool.enabled ? 'ativada' : 'desativada'}.`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <Power size={13} aria-hidden="true" />
                      <span>{tool.enabled ? 'Desativar' : 'Ativar'}</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditTool(tool)}
                        className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-brand-dark text-xs font-bold cursor-pointer"
                      >
                        <Pencil size={13} aria-hidden="true" />
                        <span>Editar / URL</span>
                      </button>

                      {!tool.isCore &&
                        (confirmDeleteToolId === tool.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await removeTool(tool.id);
                              setConfirmDeleteToolId(null);
                              showToast('success', 'Ferramenta removida.');
                            }}
                            className="min-h-[34px] px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Confirmar Exclusão
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteToolId(tool.id)}
                            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                            aria-label={`Excluir ferramenta ${tool.name}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* ==================== MODAL DE USUÁRIO ==================== */}
      {userModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-user-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 id="admin-user-modal-title" className="text-base font-extrabold text-slate-900">
                {userForm.uid ? 'Editar Servidor e Permissões' : 'Cadastrar Novo Servidor'}
              </h3>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                aria-label="Fechar modal"
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="p-6 space-y-4">
              <div>
                <label
                  htmlFor="uf-nome"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Nome Completo *
                </label>
                <input
                  id="uf-nome"
                  type="text"
                  required
                  value={userForm.nome}
                  onChange={(e) => setUserForm((p) => ({ ...p, nome: e.target.value }))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="uf-email"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    E-mail Institucional *
                  </label>
                  <input
                    id="uf-email"
                    type="email"
                    required
                    disabled={Boolean(userForm.uid)}
                    value={userForm.email}
                    onChange={(e) => setUserForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 text-sm"
                  />
                </div>

                {!userForm.uid && (
                  <div>
                    <label
                      htmlFor="uf-pass"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                    >
                      Senha Inicial *
                    </label>
                    <input
                      id="uf-pass"
                      type="password"
                      required
                      minLength={6}
                      placeholder="Mínimo 6 caracteres"
                      value={userForm.password}
                      onChange={(e) => setUserForm((p) => ({ ...p, password: e.target.value }))}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="uf-mat"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Matrícula
                  </label>
                  <input
                    id="uf-mat"
                    type="text"
                    placeholder="Ex: DEC-0115"
                    value={userForm.matricula}
                    onChange={(e) => setUserForm((p) => ({ ...p, matricula: e.target.value }))}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>

                <div>
                  <label
                    htmlFor="uf-cargo"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Cargo / Função
                  </label>
                  <input
                    id="uf-cargo"
                    type="text"
                    placeholder="Ex: Analista de Geoprocessamento"
                    value={userForm.cargo}
                    onChange={(e) => setUserForm((p) => ({ ...p, cargo: e.target.value }))}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="uf-role"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Nível de Permissão (RBAC) *
                </label>
                <select
                  id="uf-role"
                  value={userForm.role}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setUserForm((p) => ({
                      ...p,
                      role: nextRole,
                      departments: nextRole === 'admin' ? ['decater', 'degeo'] : p.departments,
                    }));
                  }}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                >
                  <option value="servidor">Servidor Técnico (acesso aos setores alocados)</option>
                  <option value="gestor">Gestor Departamental (pode gerenciar atividades do setor)</option>
                  <option value="admin">Administrador (acesso total + gestão de usuários e ferramentas)</option>
                </select>
              </div>

              <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <legend className="px-1 text-xs font-bold uppercase tracking-wider text-slate-700">
                  Alocação por Departamento
                </legend>
                <p className="text-[11px] text-slate-600 mb-3">
                  Define quais painéis verticais aparecerão no Hub e quais rotas serão liberadas.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      ['decater', 'DECATER', 'Cadastro Territorial'],
                      ['degeo', 'DEGEO', 'Geoprocessamento'],
                    ] as [DepartmentId, string, string][]
                  ).map(([deptId, sigla, label]) => {
                    const checked =
                      userForm.role === 'admin' || userForm.departments.includes(deptId);
                    return (
                      <label
                        key={deptId}
                        className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-blue-50 border-brand-primary/50 text-brand-dark'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={userForm.role === 'admin'}
                          onChange={() => toggleFormDepartment(deptId)}
                          className="mt-0.5 w-4 h-4 accent-brand-primary"
                        />
                        <span>
                          <span className="block text-xs font-extrabold">{sigla}</span>
                          <span className="block text-[11px] text-slate-600">{label}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {savingUser ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                  <span>{userForm.uid ? 'Salvar Permissões' : 'Cadastrar Servidor'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL DE FERRAMENTA ==================== */}
      {toolModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-tool-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 id="admin-tool-modal-title" className="text-base font-extrabold text-slate-900">
                {toolForm.id ? 'Configurar Ferramenta' : 'Registrar Nova Ferramenta'}
              </h3>
              <button
                type="button"
                onClick={() => setToolModalOpen(false)}
                aria-label="Fechar modal"
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveTool} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tf-dept"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Departamento *
                  </label>
                  <select
                    id="tf-dept"
                    value={toolForm.departmentId}
                    disabled={Boolean(toolForm.id)}
                    onChange={(e) =>
                      setToolForm((p) => ({ ...p, departmentId: e.target.value as DepartmentId }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 text-sm font-semibold"
                  >
                    <option value="decater">DECATER</option>
                    <option value="degeo">DEGEO</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tf-slug"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Identificador (slug) *
                  </label>
                  <input
                    id="tf-slug"
                    type="text"
                    required
                    disabled={Boolean(toolForm.id)}
                    placeholder="ex: cim, geoportal"
                    value={toolForm.slug}
                    onChange={(e) => setToolForm((p) => ({ ...p, slug: e.target.value }))}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="tf-name"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Nome da Ferramenta *
                </label>
                <input
                  id="tf-name"
                  type="text"
                  required
                  value={toolForm.name}
                  onChange={(e) => setToolForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="tf-desc"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Descrição
                </label>
                <textarea
                  id="tf-desc"
                  rows={2}
                  value={toolForm.description}
                  onChange={(e) => setToolForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tf-mode"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Modo de Integração *
                  </label>
                  <select
                    id="tf-mode"
                    value={toolForm.integrationMode}
                    onChange={(e) =>
                      setToolForm((p) => ({
                        ...p,
                        integrationMode: e.target.value as ToolIntegrationMode,
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                  >
                    <option value="embed">Embutido no Portal (iframe)</option>
                    <option value="external">Link Externo (nova aba)</option>
                    <option value="internal">Módulo React Nativo</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tf-icon"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Ícone
                  </label>
                  <select
                    id="tf-icon"
                    value={toolForm.iconName}
                    onChange={(e) =>
                      setToolForm((p) => ({ ...p, iconName: e.target.value as ToolIconName }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                  >
                    <option value="clipboard">Prancheta (Cadastro/CIM)</option>
                    <option value="map">Mapa (WebGIS)</option>
                    <option value="layers">Camadas (GIS)</option>
                    <option value="database">Banco de Dados</option>
                    <option value="file-search">Consulta / Documentos</option>
                    <option value="compass">Cartografia</option>
                    <option value="wrench">Ferramenta Geral</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="tf-url"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  URL ou Rota de Destino
                </label>
                <input
                  id="tf-url"
                  type="text"
                  placeholder="https://censo-imobiliario-i-nline.vercel.app"
                  value={toolForm.routeOrUrl}
                  onChange={(e) => setToolForm((p) => ({ ...p, routeOrUrl: e.target.value }))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setToolModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingTool}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {savingTool ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                  <span>Salvar Ferramenta</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PortalShell>
  );
};
