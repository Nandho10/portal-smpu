import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  Check,
  Clock,
  Globe2,
  Loader2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import { PortalShell } from '../../core/layout/PortalShell';
import { useTools } from '../../core/registry/ToolsContext';
import { portalBackend } from '../../core/repositories';
import {
  SERVER_TYPE_LABELS,
  getToolDepartments,
  USER_ROLE_LABELS,
  type CreateUserInput,
  type DepartmentId,
  type ServerType,
  type ToolDefinition,
  type ToolIconName,
  type ToolIntegrationMode,
  type UserProfile,
  type UserRole,
} from '../../core/types';
import { ConfirmDialog, Modal } from '../../shared/components/Modal';
import { ToolBrandBadge } from '../../shared/components/ToolIcon';
import { useSlidingIndicator } from '../../shared/hooks/useSlidingIndicator';
import { parseValidDate } from '../../shared/utils/date';
import { isSafeToolTarget } from '../../shared/utils/safeUrl';

type AdminTab = 'users' | 'tools';
type UserStatusFilter = 'all' | 'pending' | 'active' | 'inactive';

interface UserFormState {
  uid?: string;
  nome: string;
  email: string;
  password: string;
  matricula: string;
  cargo: string;
  serverType: ServerType | '';
  role: UserRole;
  departments: DepartmentId[];
  active: boolean;
  isApprovalFlow?: boolean;
  requestedDiretor?: boolean;
}

const EMPTY_USER_FORM: UserFormState = {
  nome: '',
  email: '',
  password: '',
  matricula: '',
  cargo: '',
  serverType: 'cadastrador',
  role: 'servidor',
  departments: ['decater'],
  active: true,
};

interface ToolFormState {
  id?: string;
  departmentId: DepartmentId;
  departments: DepartmentId[];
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
  departments: ['decater'],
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
  const [localTab, setLocalTab] = useState<AdminTab>(initialTab);
  const urlTabParam = searchParams.get('tab');
  const activeTab: AdminTab =
    urlTabParam === 'tools' ? 'tools' : urlTabParam === 'users' ? 'users' : localTab;

  // Estado de Usuários
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [usersLoadError, setUsersLoadError] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<'all' | DepartmentId>('all');
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>('all');
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState<UserFormState>(EMPTY_USER_FORM);
  const [savingUser, setSavingUser] = useState(false);
  const savingUserRef = useRef(false);
  const [busyUserUid, setBusyUserUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<UserProfile | null>(null);

  // Estado de Ferramentas
  const [toolModalOpen, setToolModalOpen] = useState(false);
  const [toolForm, setToolForm] = useState<ToolFormState>(EMPTY_TOOL_FORM);
  const [savingTool, setSavingTool] = useState(false);
  const savingToolRef = useRef(false);
  const [busyToolId, setBusyToolId] = useState<string | null>(null);
  const [confirmDeleteToolId, setConfirmDeleteToolId] = useState<string | null>(null);
  const [toolDeptFilter, setToolDeptFilter] = useState<'all' | DepartmentId>('all');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  const switchTab = (tab: AdminTab) => {
    setLocalTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    setUsersLoadError('');
    try {
      const list = await portalBackend.users.list();
      setUsers(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao listar usuários.';
      setUsersLoadError(msg);
      showToast('error', msg);
    } finally {
      setLoadingUsers(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    portalBackend.users
      .list()
      .then((list) => {
        if (!active) return;
        setUsers(list);
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Erro ao listar usuários.';
        setUsersLoadError(msg);
        showToast('error', msg);
      })
      .finally(() => {
        if (active) setLoadingUsers(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const pendingUsers = useMemo(
    () =>
      users
        .filter((u) => !u.active && u.approvalStatus === 'pending')
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const isPending = !u.active && u.approvalStatus === 'pending';
      if (statusFilter === 'pending' && !isPending) return false;
      if (statusFilter === 'active' && !u.active) return false;
      if (statusFilter === 'inactive' && (u.active || isPending)) return false;

      if (deptFilter !== 'all' && u.role !== 'admin' && !u.departments.includes(deptFilter)) {
        return false;
      }
      if (q) {
        const typeLabel = u.serverType ? SERVER_TYPE_LABELS[u.serverType] : '';
        const hay = `${u.nome} ${u.email} ${u.matricula} ${u.cargo} ${typeLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, userSearch, deptFilter, statusFilter]);

  const userStats = useMemo(() => {
    const total = users.length;
    const ativos = users.filter((u) => u.active).length;
    const pendentes = pendingUsers.length;
    const decater = users.filter((u) => u.active && (u.role === 'admin' || u.departments.includes('decater'))).length;
    const degeo = users.filter((u) => u.active && (u.role === 'admin' || u.departments.includes('degeo'))).length;
    return { total, ativos, pendentes, decater, degeo };
  }, [users, pendingUsers.length]);

  const openCreateUser = () => {
    setUserForm(EMPTY_USER_FORM);
    setUserModalOpen(true);
  };

  const openApproveUser = (target: UserProfile) => {
    setUserForm({
      uid: target.uid,
      nome: target.nome,
      email: target.email,
      password: '',
      matricula: target.matricula || '',
      cargo: target.cargo || (target.serverType ? SERVER_TYPE_LABELS[target.serverType] : ''),
      serverType: target.serverType || 'cadastrador',
      role: 'servidor',
      departments: ['decater'],
      active: true,
      isApprovalFlow: true,
      requestedDiretor: target.serverType === 'diretor',
    });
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
      serverType: target.serverType || '',
      role: target.role,
      departments: target.role === 'admin' ? ['decater', 'degeo'] : [...target.departments],
      active: target.active,
      isApprovalFlow: !target.active && target.approvalStatus === 'pending',
      requestedDiretor: target.serverType === 'diretor',
    });
    setUserModalOpen(true);
  };

  const handleRejectPending = async () => {
    if (!rejectTarget || !currentUser || busyUserUid) return;
    setBusyUserUid(rejectTarget.uid);
    try {
      const updated = await portalBackend.users.update(rejectTarget.uid, {
        active: false,
        approvalStatus: 'rejected',
        approvedBy: currentUser.uid,
        approvedAt: new Date().toISOString(),
      });
      setUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
      showToast('success', `Solicitação de ${updated.nome} recusada.`);
      setRejectTarget(null);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao recusar solicitação.');
    } finally {
      setBusyUserUid(null);
    }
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
    if (!currentUser || savingUserRef.current) return;

    if (userForm.role !== 'admin' && userForm.departments.length === 0) {
      showToast('error', 'Selecione pelo menos um departamento (DECATER e/ou DEGEO).');
      return;
    }

    savingUserRef.current = true;
    setSavingUser(true);
    try {
      if (userForm.uid) {
        const isSelf = userForm.uid === currentUser.uid;
        if (isSelf && (userForm.role !== 'admin' || !userForm.active)) {
          throw new Error('Você não pode remover seu próprio papel de administrador ou se desativar.');
        }

        const now = new Date().toISOString();
        const updated = await portalBackend.users.update(userForm.uid, {
          nome: userForm.nome.trim(),
          matricula: userForm.matricula.trim(),
          cargo:
            userForm.cargo.trim() ||
            (userForm.serverType ? SERVER_TYPE_LABELS[userForm.serverType] : ''),
          ...(userForm.serverType ? { serverType: userForm.serverType } : {}),
          role: userForm.role,
          departments: userForm.role === 'admin' ? ['decater', 'degeo'] : userForm.departments,
          active: userForm.isApprovalFlow ? true : userForm.active,
          ...(userForm.isApprovalFlow
            ? {
                approvalStatus: 'approved',
                approvedBy: currentUser.uid,
                approvedAt: now,
              }
            : {}),
        });
        setUsers((prev) =>
          prev
            .map((u) => (u.uid === updated.uid ? updated : u))
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
        );
        showToast(
          'success',
          userForm.isApprovalFlow
            ? `Cadastro de ${updated.nome} aprovado e acesso liberado.`
            : `Permissões de ${updated.nome} atualizadas.`
        );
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
          ...(userForm.serverType ? { serverType: userForm.serverType } : {}),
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
      savingUserRef.current = false;
      setSavingUser(false);
    }
  };

  const handleToggleActive = async (target: UserProfile) => {
    if (busyUserUid) return;
    if (target.uid === currentUser?.uid) {
      showToast('error', 'Não é possível desativar sua própria conta de administrador.');
      return;
    }
    if (!target.active && target.approvalStatus === 'pending') {
      openApproveUser(target);
      return;
    }
    setBusyUserUid(target.uid);
    try {
      const nextActive = !target.active;
      const updated = await portalBackend.users.update(target.uid, {
        active: nextActive,
        ...(nextActive && target.approvalStatus === 'rejected' && currentUser
          ? {
              approvalStatus: 'approved',
              approvedBy: currentUser.uid,
              approvedAt: new Date().toISOString(),
            }
          : {}),
      });
      setUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
      showToast(
        'success',
        `${updated.nome} ${updated.active ? 'reativado(a)' : 'desativado(a)'} com sucesso.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao alterar status.');
    } finally {
      setBusyUserUid(null);
    }
  };

  const handleDeleteUser = async (uid: string) => {
    if (busyUserUid) return;
    if (uid === currentUser?.uid) {
      showToast('error', 'Não é possível excluir a conta em uso.');
      return;
    }
    setBusyUserUid(uid);
    try {
      await portalBackend.users.remove(uid);
      setUsers((prev) => prev.filter((u) => u.uid !== uid));
      setConfirmDeleteUid(null);
      showToast('success', 'Usuário removido do portal.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao remover usuário.');
    } finally {
      setBusyUserUid(null);
    }
  };

  // --- Gestão de Ferramentas ---
  const openCreateTool = () => {
    setToolForm(EMPTY_TOOL_FORM);
    setToolModalOpen(true);
  };

  const openEditTool = (tool: ToolDefinition) => {
    const depts = getToolDepartments(tool);
    setToolForm({
      id: tool.id,
      departmentId: tool.departmentId,
      departments: depts,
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

  const toggleToolFormDepartment = (dept: DepartmentId) => {
    setToolForm((prev) => {
      const exists = prev.departments.includes(dept);
      const next = exists
        ? prev.departments.filter((d) => d !== dept)
        : [...prev.departments, dept];
      return {
        ...prev,
        departments: next,
        departmentId: prev.id ? prev.departmentId : (next[0] ?? prev.departmentId),
      };
    });
  };

  const handleToggleToolDepartment = async (tool: ToolDefinition, dept: DepartmentId) => {
    const currentDepts = getToolDepartments(tool);
    const exists = currentDepts.includes(dept);
    const nextDepts = exists
      ? currentDepts.filter((d) => d !== dept)
      : [...currentDepts, dept];

    try {
      await upsertTool({
        ...tool,
        departments: nextDepts,
      });
      showToast(
        'success',
        `Ferramenta "${tool.shortName}" ${exists ? 'desabilitada' : 'habilitada'} no ${dept.toUpperCase()}.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao atualizar departamento da ferramenta.');
    }
  };

  const filteredTools = useMemo(() => {
    if (toolDeptFilter === 'all') return tools;
    return tools.filter((t) => getToolDepartments(t).includes(toolDeptFilter));
  }, [tools, toolDeptFilter]);

  const handleSaveTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingToolRef.current) return;
    const cleanSlug = toolForm.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-|-$/g, '');

    if (!cleanSlug || !toolForm.name.trim()) {
      showToast('error', 'Informe o nome e o identificador (slug) da ferramenta.');
      return;
    }

    const allowRelative = toolForm.integrationMode === 'internal';
    if (toolForm.routeOrUrl.trim() && !isSafeToolTarget(toolForm.routeOrUrl, allowRelative)) {
      showToast(
        'error',
        allowRelative
          ? 'Informe uma rota iniciada com "/" ou uma URL válida com https:// ou http://.'
          : 'Por segurança, informe uma URL iniciada com https:// ou http://.'
      );
      return;
    }

    savingToolRef.current = true;
    setSavingTool(true);
    try {
      const primaryDept = toolForm.departments[0] ?? toolForm.departmentId;
      const id = toolForm.id || `${primaryDept}-${cleanSlug}`;
      await upsertTool({
        id,
        departmentId: toolForm.id ? toolForm.departmentId : primaryDept,
        departments: toolForm.departments,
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
      savingToolRef.current = false;
      setSavingTool(false);
    }
  };

  const handleAdminTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, current: AdminTab) => {
    const order: AdminTab[] = ['users', 'tools'];
    const idx = order.indexOf(current);
    let nextTab: AdminTab | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      nextTab = order[(idx + (e.key === 'ArrowRight' ? 1 : -1) + order.length) % order.length];
    } else if (e.key === 'Home') {
      nextTab = order[0];
    } else if (e.key === 'End') {
      nextTab = order[order.length - 1];
    }
    if (nextTab) {
      e.preventDefault();
      switchTab(nextTab);
      requestAnimationFrame(() => document.getElementById(`admin-tab-${nextTab}`)?.focus());
    }
  };

  const adminTabsRef = useRef<HTMLDivElement>(null);
  const adminTabIndicator = useSlidingIndicator(adminTabsRef, `${activeTab}:${users.length}:${tools.length}`);

  return (
    <PortalShell>
      {/* Cabeçalho da Área Admin */}
      <div className="relative overflow-hidden bg-gradient-to-r from-brand-deepest via-brand-darker to-brand-dark text-white border-b border-white/15">
        <img
          src="/assets/branding/limite-municipal.svg"
          alt=""
          width={500}
          height={500}
          decoding="async"
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-10 -top-12 w-60 h-auto opacity-[0.12] brightness-0 invert"
        />
        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.11] border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand-sky">
              <ShieldCheck size={13} aria-hidden="true" />
              <span>Administração &amp; RBAC</span>
            </span>
            <h1 className="mt-2 text-xl sm:text-2xl font-extrabold tracking-[-0.025em]">
              Painel Administrativo do Portal SMPU
            </h1>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed max-w-[65ch] mt-0.5">
              Gerencie servidores, alocações departamentais (DECATER / DEGEO) e o catálogo modular
              de ferramentas.
            </p>
          </div>

          <span className="self-start sm:self-center inline-flex items-center px-3 py-1.5 rounded-lg bg-white/[0.09] border border-white/15 font-mono text-[11px] font-semibold text-white/90">
            Backend:{' '}
            <strong className="ml-1.5 text-brand-sky uppercase">
              {provider === 'firebase' ? 'Firebase (Auth + Firestore)' : 'Local (Demo)'}
            </strong>
          </span>
        </div>
      </div>

      {/* Abas Translúcidas com Indicador Deslizante */}
      <div className="surface-glass-nav sticky top-[var(--portal-header-h)] z-30">
        <div
          ref={adminTabsRef}
          role="tablist"
          aria-label="Seções do painel administrativo"
          className="relative max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto scroll-px-4 pt-1.5"
        >
          {adminTabIndicator.ready && (
            <span
              aria-hidden="true"
              style={{
                transform: `translate3d(${adminTabIndicator.left}px, 0, 0)`,
                width: `${adminTabIndicator.width}px`,
              }}
              className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] rounded-full bg-brand-primary sliding-indicator"
            />
          )}
          <button
            type="button"
            role="tab"
            id="admin-tab-users"
            data-no-press="true"
            data-active={activeTab === 'users' ? 'true' : undefined}
            tabIndex={activeTab === 'users' ? 0 : -1}
            aria-selected={activeTab === 'users'}
            aria-controls="admin-panel-users"
            onClick={() => switchTab('users')}
            onKeyDown={(e) => handleAdminTabKeyDown(e, 'users')}
            className={`inline-flex items-center gap-2 min-h-[44px] sm:min-h-[42px] px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 rounded-t-lg transition-colors cursor-pointer ${
              activeTab === 'users'
                ? 'text-brand-dark'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/[0.03]'
            }`}
          >
            <Users size={15} aria-hidden="true" />
            <span>Usuários e Permissões</span>
            <span className="px-1.5 py-0.5 rounded-full bg-surface-subtle text-slate-700 font-mono text-[11px] tabular-nums">
              {users.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id="admin-tab-tools"
            data-no-press="true"
            data-active={activeTab === 'tools' ? 'true' : undefined}
            tabIndex={activeTab === 'tools' ? 0 : -1}
            aria-selected={activeTab === 'tools'}
            aria-controls="admin-panel-tools"
            onClick={() => switchTab('tools')}
            onKeyDown={(e) => handleAdminTabKeyDown(e, 'tools')}
            className={`inline-flex items-center gap-2 min-h-[44px] sm:min-h-[42px] px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 rounded-t-lg transition-colors cursor-pointer ${
              activeTab === 'tools'
                ? 'text-brand-dark'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/[0.03]'
            }`}
          >
            <Wrench size={15} aria-hidden="true" />
            <span>Catálogo de Ferramentas</span>
            <span className="px-1.5 py-0.5 rounded-full bg-surface-subtle text-slate-700 font-mono text-[11px] tabular-nums">
              {tools.length}
            </span>
          </button>
        </div>
      </div>

      <main id="main-content" tabIndex={-1} className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6 outline-none">
        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2 ${
              feedback.type === 'success'
                ? 'bg-status-success-bg border-status-success-border text-status-success'
                : 'bg-status-danger-bg border-status-danger-border text-status-danger'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Fechar mensagem"
              className="touch-icon-btn min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center rounded-md hover:bg-black/5 cursor-pointer"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* ==================== ABA 1: USUÁRIOS E PERMISSÕES ==================== */}
        {activeTab === 'users' && (
          <div
            id="admin-panel-users"
            role="tabpanel"
            aria-labelledby="admin-tab-users"
            className="space-y-5 animate-fade-up"
          >
            {/* Faixa de Métricas Unificada */}
            <div className="surface-card rounded-2xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-900/[0.06]">
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((prev) => (prev === 'pending' ? 'all' : 'pending'))
                }
                aria-pressed={statusFilter === 'pending'}
                className={`relative text-left px-4 sm:px-5 py-3.5 transition-colors cursor-pointer ${
                  statusFilter === 'pending'
                    ? 'bg-status-warning-bg/90'
                    : userStats.pendentes > 0
                      ? 'bg-status-warning-bg/50 hover:bg-status-warning-bg/80'
                      : 'bg-white hover:bg-surface-page/75'
                }`}
              >
                {statusFilter === 'pending' && (
                  <span aria-hidden="true" className="absolute top-0 inset-x-0 h-[2.5px] bg-status-warning-dot" />
                )}
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
                  <Clock size={13} className="text-status-warning shrink-0" aria-hidden="true" />
                  <span>Pendentes</span>
                </p>
                <p className="font-display text-2xl sm:text-[1.65rem] font-extrabold tracking-[-0.03em] text-status-warning-strong tabular-nums mt-0.5">
                  {userStats.pendentes}
                </p>
              </button>

              <div className="bg-white px-4 sm:px-5 py-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
                  <ShieldCheck size={13} className="text-status-success shrink-0" aria-hidden="true" />
                  <span>Contas Ativas</span>
                </p>
                <p className="font-display text-2xl sm:text-[1.65rem] font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums mt-0.5">
                  {userStats.ativos}
                </p>
              </div>

              <div className="bg-white px-4 sm:px-5 py-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
                  <Building2 size={13} className="text-brand-primary shrink-0" aria-hidden="true" />
                  <span>DECATER</span>
                </p>
                <p className="font-display text-2xl sm:text-[1.65rem] font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums mt-0.5">
                  {userStats.decater}
                </p>
              </div>

              <div className="bg-white px-4 sm:px-5 py-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
                  <Globe2 size={13} className="text-brand-dark shrink-0" aria-hidden="true" />
                  <span>DEGEO</span>
                </p>
                <p className="font-display text-2xl sm:text-[1.65rem] font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums mt-0.5">
                  {userStats.degeo}
                </p>
              </div>
            </div>

            {/* Painel Destacado: Solicitações Aguardando Aprovação do Diretor */}
            {pendingUsers.length > 0 && (
              <section
                aria-label="Solicitações de cadastro aguardando aprovação do diretor"
                className="bg-status-warning-bg/85 border border-status-warning-border rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-status-warning-subtle border border-status-warning-border text-status-warning flex items-center justify-center shrink-0">
                      <Clock size={18} aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold text-status-warning-strong flex items-center gap-2 flex-wrap">
                        <span>Solicitações Aguardando Aprovação do Diretor</span>
                        <span className="px-2 py-0.5 rounded-full bg-status-warning-subtle border border-status-warning-border text-status-warning-strong text-[11px] font-extrabold tabular-nums">
                          {pendingUsers.length}
                        </span>
                      </h2>
                      <p className="text-xs text-status-warning mt-0.5">
                        Analise o tipo de servidor informado e defina o nível de acesso e
                        departamentos antes de liberar o login.
                      </p>
                    </div>
                  </div>
                </div>

                <ul className="divide-y divide-status-warning-border/70 bg-white rounded-xl border border-status-warning-border overflow-hidden">
                  {pendingUsers.map((req) => {
                    const parsedCreated = parseValidDate(req.createdAt);
                    const createdLabel = parsedCreated
                      ? parsedCreated.toLocaleDateString('pt-BR')
                      : '';
                    return (
                      <li
                        key={req.uid}
                        className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-bold text-slate-900">{req.nome}</p>
                            {req.serverType && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 text-brand-dark border border-blue-200 text-[11px] font-bold">
                                {SERVER_TYPE_LABELS[req.serverType]}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 font-mono truncate mt-0.5">
                            {req.email}
                            {createdLabel && (
                              <span className="font-sans text-slate-600">
                                {' '}
                                · solicitado em {createdLabel}
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <button
                            type="button"
                            disabled={busyUserUid === req.uid}
                            onClick={() => openApproveUser(req)}
                            className="inline-flex items-center gap-1.5 min-h-[42px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl bg-brand-dark hover:bg-brand-darker disabled:opacity-50 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                          >
                            <UserCheck size={14} aria-hidden="true" />
                            <span>Aprovar e Definir Acesso</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyUserUid === req.uid}
                            onClick={() => setRejectTarget(req)}
                            className="inline-flex items-center gap-1.5 min-h-[42px] sm:min-h-[36px] px-3 py-1.5 rounded-xl border border-status-danger-border bg-white hover:bg-status-danger-bg disabled:opacity-50 text-status-danger text-xs font-bold transition-colors cursor-pointer"
                          >
                            <UserX size={14} aria-hidden="true" />
                            <span>Recusar</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Tabela de Usuários */}
            <section className="surface-card rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-1 items-center gap-2.5 flex-wrap">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <label htmlFor="admin-user-search" className="sr-only">
                      Buscar servidor
                    </label>
                    <Search
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-user-search"
                      type="search"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Buscar por nome, e-mail, matrícula..."
                      className="w-full min-h-[44px] sm:min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-base sm:text-xs font-medium"
                    />
                  </div>

                  <select
                    aria-label="Filtrar por departamento"
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value as 'all' | DepartmentId)}
                    className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-semibold text-slate-700"
                  >
                    <option value="all">Todos os departamentos</option>
                    <option value="decater">Alocados no DECATER</option>
                    <option value="degeo">Alocados no DEGEO</option>
                  </select>

                  <select
                    aria-label="Filtrar por situação da conta"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as UserStatusFilter)}
                    className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-semibold text-slate-700"
                  >
                    <option value="all">Todas as situações</option>
                    <option value="pending">
                      Aguardando aprovação ({userStats.pendentes})
                    </option>
                    <option value="active">Contas ativas</option>
                    <option value="inactive">Inativos / Recusados</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={openCreateUser}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <UserPlus size={15} aria-hidden="true" />
                  <span>Cadastrar Servidor</span>
                </button>
              </div>

              {loadingUsers ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="py-16 flex flex-col items-center gap-2 text-slate-600"
                >
                  <Loader2 size={24} className="animate-spin text-brand-dark" aria-hidden="true" />
                  <span className="text-xs font-medium">Carregando usuários...</span>
                </div>
              ) : usersLoadError ? (
                <div
                  role="alert"
                  className="py-16 px-6 text-center flex flex-col items-center gap-2.5"
                >
                  <AlertCircle size={32} className="text-status-danger-solid" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Erro ao carregar lista de servidores
                  </h3>
                  <p className="text-xs text-slate-600 max-w-md">{usersLoadError}</p>
                  <button
                    type="button"
                    onClick={loadUsers}
                    className="mt-2 inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>Tentar novamente</span>
                  </button>
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="py-14 px-6 text-center">
                  <Users size={32} className="mx-auto text-slate-500" aria-hidden="true" />
                  <h3 className="mt-3 text-sm font-bold text-slate-800">
                    Nenhum servidor encontrado
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {userSearch || deptFilter !== 'all' || statusFilter !== 'all'
                      ? 'Nenhum registro corresponde aos filtros aplicados.'
                      : 'Cadastre o primeiro servidor clicando em "Cadastrar Servidor".'}
                  </p>
                  {(userSearch || deptFilter !== 'all' || statusFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setUserSearch('');
                        setDeptFilter('all');
                        setStatusFilter('all');
                      }}
                      className="mt-4 inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <X size={14} aria-hidden="true" />
                      <span>Limpar filtros</span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Visualização Mobile em Cartões Empilhados (< md) */}
                  <ul className="md:hidden divide-y divide-slate-200" aria-label="Lista de servidores">
                    {filteredUsers.map((item) => {
                      const isSelf = item.uid === currentUser?.uid;
                      const effectiveDepts: DepartmentId[] =
                        item.role === 'admin' ? ['decater', 'degeo'] : item.departments;

                      return (
                        <li key={item.uid} className="p-4 space-y-3 bg-white">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900">
                                {item.nome}
                                {isSelf && (
                                  <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-brand-dark border border-blue-200">
                                    Você
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-slate-600 font-mono truncate mt-0.5">
                                {item.email}
                              </p>
                            </div>

                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                                item.active
                                  ? 'bg-status-success-bg text-status-success border border-status-success-border'
                                  : item.approvalStatus === 'pending'
                                    ? 'bg-status-warning-bg text-status-warning border border-status-warning-border'
                                    : 'bg-status-danger-bg text-status-danger border border-status-danger-border'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  item.active
                                    ? 'bg-status-success-dot'
                                    : item.approvalStatus === 'pending'
                                      ? 'bg-status-warning-dot'
                                      : 'bg-status-danger-dot'
                                }`}
                              />
                              {item.active
                                ? 'Ativo'
                                : item.approvalStatus === 'pending'
                                  ? 'Pendente'
                                  : item.approvalStatus === 'rejected'
                                    ? 'Recusado'
                                    : 'Inativo'}
                            </span>
                          </div>

                          {(item.serverType || item.matricula || item.cargo) && (
                            <p className="text-xs text-slate-600">
                              {item.serverType && (
                                <span className="font-bold text-brand-dark">
                                  {SERVER_TYPE_LABELS[item.serverType]}
                                </span>
                              )}
                              {item.serverType && (item.matricula || item.cargo) ? ' · ' : ''}
                              {item.matricula && (
                                <span className="font-mono font-semibold text-slate-800">
                                  {item.matricula}
                                </span>
                              )}
                              {item.matricula && item.cargo ? ' · ' : ''}
                              {item.cargo}
                            </p>
                          )}

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${
                                item.role === 'admin'
                                  ? 'bg-blue-50 text-brand-dark border-blue-200'
                                  : item.role === 'gestor'
                                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {USER_ROLE_LABELS[item.role]}
                            </span>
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
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2 flex-wrap">
                            {confirmDeleteUid === item.uid ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busyUserUid === item.uid}
                                  onClick={() => handleDeleteUser(item.uid)}
                                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-status-danger-solid hover:bg-status-danger-solid-hover disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                                >
                                  {busyUserUid === item.uid ? 'Excluindo...' : 'Confirmar Exclusão'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUid(null)}
                                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditUser(item)}
                                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-blue-50 text-xs font-semibold text-slate-700 hover:text-brand-dark cursor-pointer"
                                >
                                  <Pencil size={14} aria-hidden="true" />
                                  <span>Editar</span>
                                </button>
                                {!isSelf && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busyUserUid === item.uid}
                                      onClick={() => handleToggleActive(item)}
                                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-status-warning-bg disabled:opacity-50 text-xs font-semibold text-slate-700 hover:text-status-warning cursor-pointer"
                                    >
                                      <Power size={14} aria-hidden="true" />
                                      <span>{item.active ? 'Desativar' : 'Reativar'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUid(item.uid)}
                                      aria-label={`Excluir ${item.nome}`}
                                      className="min-w-[40px] min-h-[40px] rounded-lg border border-slate-200 bg-white hover:bg-status-danger-bg text-slate-600 hover:text-status-danger inline-flex items-center justify-center cursor-pointer"
                                    >
                                      <Trash2 size={15} aria-hidden="true" />
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Tabela Desktop/Tablet (md+) */}
                  <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        <th className="px-5 py-3">Servidor</th>
                        <th className="px-4 py-3">Tipo / Matrícula</th>
                        <th className="px-4 py-3">Nível de Acesso</th>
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
                                  <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-brand-dark border border-blue-200">
                                    Você
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-slate-600 font-mono mt-0.5">
                                {item.email}
                              </p>
                            </td>

                            <td className="px-4 py-3.5">
                              {item.serverType && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-800 mb-1">
                                  {SERVER_TYPE_LABELS[item.serverType]}
                                </span>
                              )}
                              <p className="font-mono text-slate-700 font-semibold">
                                {item.matricula || '—'}
                              </p>
                              <p className="text-[11px] text-slate-600">{item.cargo || '—'}</p>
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
                                  <span className="text-slate-600">Sem alocação</span>
                                )}
                              </div>
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                  item.active
                                    ? 'bg-status-success-bg text-status-success border border-status-success-border'
                                    : item.approvalStatus === 'pending'
                                      ? 'bg-status-warning-bg text-status-warning border border-status-warning-border'
                                      : 'bg-status-danger-bg text-status-danger border border-status-danger-border'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    item.active
                                      ? 'bg-status-success-dot'
                                      : item.approvalStatus === 'pending'
                                        ? 'bg-status-warning-dot'
                                        : 'bg-status-danger-dot'
                                  }`}
                                />
                                {item.active
                                  ? 'Ativo'
                                  : item.approvalStatus === 'pending'
                                    ? 'Aguardando aprovação'
                                    : item.approvalStatus === 'rejected'
                                      ? 'Recusado'
                                      : 'Inativo'}
                              </span>
                            </td>

                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              {confirmDeleteUid === item.uid ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busyUserUid === item.uid}
                                    onClick={() => handleDeleteUser(item.uid)}
                                    className="px-2.5 py-1 rounded-md bg-status-danger-solid hover:bg-status-danger-solid-hover disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    {busyUserUid === item.uid ? 'Excluindo...' : 'Excluir'}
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
                                    className="touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-brand-dark hover:bg-blue-50 cursor-pointer"
                                    title="Editar permissões"
                                    aria-label={`Editar ${item.nome}`}
                                  >
                                    <Pencil size={15} aria-hidden="true" />
                                  </button>
                                  {!isSelf && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={busyUserUid === item.uid}
                                        onClick={() => handleToggleActive(item)}
                                        className="touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-status-warning hover:bg-status-warning-bg disabled:opacity-50 cursor-pointer"
                                        title={item.active ? 'Desativar conta' : 'Reativar conta'}
                                        aria-label={
                                          item.active
                                            ? `Desativar ${item.nome}`
                                            : `Reativar ${item.nome}`
                                        }
                                      >
                                        <Power size={15} aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteUid(item.uid)}
                                        className="touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-status-danger hover:bg-status-danger-bg cursor-pointer"
                                        title="Excluir servidor"
                                        aria-label={`Excluir ${item.nome}`}
                                      >
                                        <Trash2 size={15} aria-hidden="true" />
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
                </>
              )}
            </section>
          </div>
        )}

        {/* ==================== ABA 2: CATÁLOGO DE FERRAMENTAS ==================== */}
        {activeTab === 'tools' && (
          <div
            id="admin-panel-tools"
            role="tabpanel"
            aria-labelledby="admin-tab-tools"
            className="space-y-5 animate-fade-up"
          >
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
              <div className="flex items-center gap-2.5 self-start sm:self-center flex-wrap">
                <select
                  aria-label="Filtrar ferramentas por departamento"
                  value={toolDeptFilter}
                  onChange={(e) => setToolDeptFilter(e.target.value as 'all' | DepartmentId)}
                  className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-base sm:text-xs font-semibold text-slate-700"
                >
                  <option value="all">Todos os departamentos</option>
                  <option value="decater">Habilitadas no DECATER</option>
                  <option value="degeo">Habilitadas no DEGEO</option>
                </select>
                <button
                  type="button"
                  onClick={openCreateTool}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>Nova Ferramenta</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredTools.map((tool) => {
                const toolDepts = getToolDepartments(tool);
                return (
                <div
                  key={tool.id}
                  className={`group rounded-2xl border p-5 shadow-xs transition-[box-shadow,border-color,background-color] duration-300 hover:shadow-md ${
                    tool.enabled
                      ? 'bg-white border-slate-200'
                      : 'bg-slate-50/85 border-slate-300/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <ToolBrandBadge tool={tool} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                            {tool.integrationMode}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              tool.enabled
                                ? 'bg-status-success-bg text-status-success border border-status-success-border'
                                : 'bg-status-neutral-bg text-status-neutral border border-status-neutral-border'
                            }`}
                          >
                            {tool.enabled ? 'Ativa' : 'Desativada'}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-extrabold text-slate-900">
                          {tool.name}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1">{tool.description}</p>
                        <p className="text-[11px] font-mono text-slate-600 mt-2 truncate">
                          Destino: {tool.routeOrUrl || '(URL não definida)'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Habilitar / Desabilitar por Departamento */}
                  <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Departamentos:
                      </span>
                      {!tool.enabled && (
                        <span className="text-[11px] font-semibold text-status-warning bg-status-warning-bg border border-status-warning-border px-1.5 py-0.5 rounded">
                          Inativa globalmente
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          ['decater', 'DECATER'],
                          ['degeo', 'DEGEO'],
                        ] as [DepartmentId, string][]
                      ).map(([deptId, sigla]) => {
                        const isDeptEnabled = toolDepts.includes(deptId);
                        return (
                          <button
                            key={deptId}
                            type="button"
                            aria-pressed={isDeptEnabled}
                            onClick={() => handleToggleToolDepartment(tool, deptId)}
                            title={
                              !tool.enabled
                                ? 'Ferramenta desativada globalmente — reative abaixo para exibir nos setores'
                                : isDeptEnabled
                                  ? `Desabilitar ${tool.shortName} no ${sigla}`
                                  : `Habilitar ${tool.shortName} no ${sigla}`
                            }
                            className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-lg border text-[11px] font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${
                              isDeptEnabled
                                ? deptId === 'decater'
                                  ? 'bg-brand-dark text-white border-brand-dark hover:bg-brand-darker'
                                  : 'bg-sky-700 text-white border-sky-700 hover:bg-sky-800'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900 hover:border-slate-300'
                            }`}
                          >
                            {isDeptEnabled ? (
                              <Check size={12} aria-hidden="true" />
                            ) : (
                              <X size={12} aria-hidden="true" />
                            )}
                            <span>{sigla}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={busyToolId === tool.id}
                      onClick={async () => {
                        setBusyToolId(tool.id);
                        try {
                          await toggleTool(tool.id, !tool.enabled);
                          showToast(
                            'success',
                            `Ferramenta "${tool.shortName}" ${!tool.enabled ? 'ativada' : 'desativada'}.`
                          );
                        } catch (err) {
                          showToast(
                            'error',
                            err instanceof Error ? err.message : 'Erro ao alterar status da ferramenta.'
                          );
                        } finally {
                          setBusyToolId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <Power size={13} aria-hidden="true" />
                      <span>{tool.enabled ? 'Desativar' : 'Ativar'}</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyToolId === tool.id}
                        onClick={() => openEditTool(tool)}
                        className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-brand-dark text-xs font-bold cursor-pointer"
                      >
                        <Pencil size={13} aria-hidden="true" />
                        <span>Editar / URL</span>
                      </button>

                      {!tool.isCore &&
                        (confirmDeleteToolId === tool.id ? (
                          <button
                            type="button"
                            disabled={busyToolId === tool.id}
                            onClick={async () => {
                              setBusyToolId(tool.id);
                              try {
                                await removeTool(tool.id);
                                setConfirmDeleteToolId(null);
                                showToast('success', 'Ferramenta removida.');
                              } catch (err) {
                                showToast(
                                  'error',
                                  err instanceof Error ? err.message : 'Erro ao remover ferramenta.'
                                );
                              } finally {
                                setBusyToolId(null);
                              }
                            }}
                            className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-lg bg-status-danger-solid hover:bg-status-danger-solid-hover disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                          >
                            Confirmar Exclusão
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteToolId(tool.id)}
                            className="touch-icon-btn min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-status-danger hover:bg-status-danger-bg cursor-pointer"
                            aria-label={`Excluir ferramenta ${tool.name}`}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* ==================== MODAL DE USUÁRIO / APROVAÇÃO ==================== */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={
          userForm.isApprovalFlow
            ? 'Aprovar Cadastro e Definir Acesso'
            : userForm.uid
              ? 'Editar Servidor e Permissões'
              : 'Cadastrar Novo Servidor'
        }
        subtitle={
          userForm.isApprovalFlow
            ? 'Revise o tipo de servidor informado e defina o nível de permissão e departamentos.'
            : undefined
        }
        maxWidthClass="max-w-lg"
        closeDisabled={savingUser}
        onSubmit={handleSaveUser}
        footer={
          <>
            <button
              type="button"
              disabled={savingUser}
              onClick={() => setUserModalOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingUser}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {savingUser ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Check size={15} aria-hidden="true" />
              )}
              <span>
                {userForm.isApprovalFlow
                  ? 'Aprovar e Liberar Acesso'
                  : userForm.uid
                    ? 'Salvar Permissões'
                    : 'Cadastrar Servidor'}
              </span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {userForm.isApprovalFlow && userForm.requestedDiretor && (
            <div className="rounded-xl bg-status-warning-bg border border-status-warning-border p-3 text-xs text-status-warning-strong flex items-start gap-2">
              <AlertCircle size={15} className="text-status-warning shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Este solicitante informou o tipo <strong>Diretor</strong>. Confirme manualmente
                abaixo o nível de permissão (RBAC) que deseja conceder.
              </span>
            </div>
          )}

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
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm"
            />
          </div>

          <div className={`grid grid-cols-1 gap-3 ${userForm.uid ? '' : 'sm:grid-cols-2'}`}>
            <div>
              <label
                htmlFor="uf-email"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                E-mail *
              </label>
              <input
                id="uf-email"
                type="email"
                required
                disabled={Boolean(userForm.uid)}
                value={userForm.email}
                onChange={(e) => setUserForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 text-base sm:text-sm"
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
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm placeholder:text-slate-500"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="uf-server-type"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Tipo de Servidor
              </label>
              <select
                id="uf-server-type"
                value={userForm.serverType}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, serverType: e.target.value as ServerType | '' }))
                }
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-base sm:text-sm font-semibold"
              >
                <option value="">Não definido</option>
                <option value="cadastrador">Cadastrador</option>
                <option value="estagiario">Estagiário</option>
                <option value="frente_de_trabalho">Frente de Trabalho</option>
                <option value="diretor">Diretor</option>
              </select>
            </div>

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
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm font-mono placeholder:text-slate-500"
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
                placeholder="Ex: Cadastrador"
                value={userForm.cargo}
                onChange={(e) => setUserForm((p) => ({ ...p, cargo: e.target.value }))}
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm placeholder:text-slate-500"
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
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm font-semibold"
            >
              <option value="servidor">Servidor Técnico (acesso aos setores alocados)</option>
              <option value="gestor">Gestor Departamental (pode gerenciar atividades do setor)</option>
              <option value="admin">
                Diretor / Administrador (acesso total + aprovar cadastros e gerenciar ferramentas)
              </option>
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
        </div>
      </Modal>

      {/* ==================== MODAL DE FERRAMENTA ==================== */}
      <Modal
        open={toolModalOpen}
        onClose={() => setToolModalOpen(false)}
        title={toolForm.id ? 'Configurar Ferramenta' : 'Registrar Nova Ferramenta'}
        maxWidthClass="max-w-lg"
        closeDisabled={savingTool}
        onSubmit={handleSaveTool}
        footer={
          <>
            <button
              type="button"
              disabled={savingTool}
              onClick={() => setToolModalOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingTool}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {savingTool ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
              <span>Salvar Ferramenta</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <legend className="px-1 text-xs font-bold uppercase tracking-wider text-slate-700">
              Departamentos Habilitados
            </legend>
            <p className="text-[11px] text-slate-600 mb-2.5">
              Escolha em quais departamentos esta ferramenta ficará disponível.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['decater', 'DECATER', 'Cadastro Territorial'],
                  ['degeo', 'DEGEO', 'Geoprocessamento'],
                ] as [DepartmentId, string, string][]
              ).map(([deptId, sigla, label]) => {
                const checked = toolForm.departments.includes(deptId);
                return (
                  <label
                    key={deptId}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-blue-50 border-brand-primary/50 text-brand-dark'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleToolFormDepartment(deptId)}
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
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 text-base sm:text-sm font-mono placeholder:text-slate-500"
            />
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
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm"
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
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm"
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
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm font-semibold"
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
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm font-semibold"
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
              placeholder="https://geoportal.itaquaquecetuba.sp.gov.br"
              value={toolForm.routeOrUrl}
              onChange={(e) => setToolForm((p) => ({ ...p, routeOrUrl: e.target.value }))}
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm font-mono placeholder:text-slate-500"
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleRejectPending}
        busy={Boolean(rejectTarget && busyUserUid === rejectTarget.uid)}
        title="Recusar solicitação de cadastro"
        confirmLabel="Confirmar Recusa"
        description={
          rejectTarget
            ? `Tem certeza de que deseja recusar o cadastro de ${rejectTarget.nome} (${rejectTarget.email})?\n\nA conta permanecerá inativa e o solicitante não terá acesso ao portal.`
            : ''
        }
      />
    </PortalShell>
  );
};
