import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BellRing,
  Building2,
  Check,
  ChevronDown,
  Globe2,
  Home,
  KeyRound,
  Loader2,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { canManageUsers, getAccessibleDepartments } from '../auth/rbac';
import { useTaskNotifications } from '../notifications/TaskNotificationsContext';
import { ACTIVITY_STATUS_META, USER_ROLE_LABELS } from '../types';
import { Modal } from '../../shared/components/Modal';
import { usePresence } from '../../shared/hooks/usePresence';

export const InstitutionalHeader: React.FC = () => {
  const { user, signOut, changePassword, provider } = useAuth();
  const {
    assignedTasks,
    unreadIds,
    unreadCount,
    browserPermission,
    requestBrowserPermission,
    markTaskSeen,
    markAllSeen,
  } = useTaskNotifications();
  const location = useLocation();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileNavPath, setMobileNavPath] = useState<string | null>(null);
  const mobileNavOpen = mobileNavPath === location.pathname;
  const notifPresence = usePresence(notifOpen, 140);
  const menuPresence = usePresence(menuOpen, 140);
  const mobileNavPresence = usePresence(mobileNavOpen, 170);
  const setMobileNavOpen = (next: React.SetStateAction<boolean>) => {
    setMobileNavPath((prev) => {
      const current = prev === location.pathname;
      const resolved = typeof next === 'function' ? next(current) : next;
      return resolved ? location.pathname : null;
    });
  };
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdFeedback, setPwdFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifDropdownRef = useRef<HTMLDivElement>(null);
  const notifTriggerRef = useRef<HTMLButtonElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);

  const accessibleDepartments = getAccessibleDepartments(user);
  const userIsAdmin = canManageUsers(user);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotifOpen(false);
        notifTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [notifOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavPath(null);
        mobileMenuTriggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [mobileNavOpen]);

  const handleUserMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const container = menuContainerRef.current;
    if (!container) return;
    const items = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
    if (items.length === 0) return;

    const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(currentIdx + 1) % items.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(currentIdx - 1 + items.length) % items.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await signOut();
    navigate('/login');
  };

  const openPasswordModal = () => {
    setMenuOpen(false);
    setCurrentPwd('');
    setNewPwd('');
    setConfirmPwd('');
    setPwdFeedback(null);
    setPasswordModalOpen(true);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdFeedback(null);
    if (newPwd.length < 6) {
      setPwdFeedback({ type: 'error', text: 'A nova senha deve ter no mínimo 6 caracteres.' });
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdFeedback({ type: 'error', text: 'A confirmação da nova senha não coincide.' });
      return;
    }

    setPwdSaving(true);
    try {
      await changePassword(currentPwd, newPwd);
      setPwdFeedback({ type: 'success', text: 'Senha alterada com sucesso.' });
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
    } catch (err) {
      setPwdFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível alterar a senha.',
      });
    } finally {
      setPwdSaving(false);
    }
  };

  const initials =
    user?.nome
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'U';

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  return (
    <>
    <header className="institutional-header sticky top-0 z-40 text-white border-b-2 border-b-brand-primary shadow-md">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6">
        <div className="h-[74px] flex items-center justify-between gap-4">
          {/* Bloco de Marca Institucional (Assinatura Conjunta conforme MIV_PMI.pdf) */}
          <Link
            to="/"
            className="flex items-center gap-3 py-2 rounded-lg focus-visible:outline-2 focus-visible:outline-white shrink-0"
            aria-label="Ir para a página inicial do Portal SMPU"
          >
            {/* Desktop/Tablet: Assinatura conjunta oficial negativa sobre fundo azul escuro */}
            <img
              src="/assets/branding/logo-planejamento-dark.png"
              alt="Secretaria de Planejamento Urbano — Prefeitura Municipal de Itaquaquecetuba"
              width={900}
              height={193}
              decoding="async"
              fetchPriority="high"
              className="hidden sm:block h-11 md:h-12 w-auto object-contain"
            />

            {/* Mobile compacto: Brasão + Tipografia Sora conforme guia do Geoportal */}
            <div className="flex sm:hidden items-center gap-2.5">
              <img
                src="/assets/branding/brasao-pmi.png"
                alt="Brasão Prefeitura de Itaquaquecetuba"
                width={103}
                height={103}
                decoding="async"
                fetchPriority="high"
                className="h-10 w-10 object-contain"
              />
              <div className="flex flex-col items-end leading-[1.05] font-display">
                <span className="text-[11px] font-normal text-white/90">Secretaria de</span>
                <span className="text-sm font-extrabold tracking-tight text-white">
                  Planejamento
                </span>
                <span className="text-sm font-extrabold tracking-tight text-white">Urbano</span>
              </div>
            </div>

            <div
              className="hidden xl:block h-8 w-px bg-white/20 mx-1"
              aria-hidden="true"
            />
            <div className="hidden xl:flex flex-col leading-tight">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-sky">
                Portal Unificado
              </span>
              <span className="text-xs font-medium text-white/90 tracking-[0.01em]">
                Atividades &amp; Ferramentas
              </span>
            </div>
          </Link>

          {/* Navegação Departamental (filtrada estritamente por RBAC) */}
          {user && (
            <nav
              aria-label="Navegação principal do portal"
              className="hidden md:flex items-center gap-1"
            >
              <Link
                to="/"
                aria-current={isActive('/') ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  isActive('/')
                    ? 'bg-white/18 text-white shadow-xs'
                    : 'text-white/90 hover:text-white hover:bg-white/10'
                }`}
              >
                <Home size={15} aria-hidden="true" />
                <span>Início</span>
              </Link>

              {accessibleDepartments.includes('decater') && (
                <Link
                  to="/decater"
                  aria-current={isActive('/decater') ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    isActive('/decater')
                      ? 'bg-white/18 text-white shadow-xs'
                      : 'text-white/90 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Building2 size={15} aria-hidden="true" />
                  <span>DECATER</span>
                </Link>
              )}

              {accessibleDepartments.includes('degeo') && (
                <Link
                  to="/degeo"
                  aria-current={isActive('/degeo') ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    isActive('/degeo')
                      ? 'bg-white/18 text-white shadow-xs'
                      : 'text-white/90 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Globe2 size={15} aria-hidden="true" />
                  <span>DEGEO</span>
                </Link>
              )}

              {userIsAdmin && (
                <Link
                  to="/admin"
                  aria-current={isActive('/admin') ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    isActive('/admin')
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'text-brand-sky hover:text-white hover:bg-white/10'
                  }`}
                >
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>Administração</span>
                </Link>
              )}
            </nav>
          )}

          {/* Área do Usuário + Notificações de Tarefas */}
          {user && (
            <div className="flex items-center gap-2">
              {/* Sino de Notificações (Alertas no Windows / Navegador + Tarefas Atribuídas) */}
              <div className="relative" ref={notifDropdownRef}>
                <button
                  ref={notifTriggerRef}
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setNotifOpen((prev) => !prev);
                  }}
                  aria-expanded={notifOpen}
                  aria-haspopup="dialog"
                  aria-label={`Notificações de tarefas${unreadCount > 0 ? ` (${unreadCount} novas)` : ''}`}
                  title="Minhas tarefas e notificações no Windows"
                  className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-white/20 bg-white/10 hover:bg-white/18 text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  {unreadCount > 0 ? (
                    <BellRing size={17} className="text-brand-sky" aria-hidden="true" />
                  ) : (
                    <Bell size={17} aria-hidden="true" />
                  )}
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-status-danger-solid text-white text-[10px] font-extrabold flex items-center justify-center shadow-xs tabular-nums">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifPresence.present && (
                  <div
                    role="dialog"
                    aria-label="Minhas tarefas e notificações"
                    data-state={notifPresence.state}
                    className="fixed inset-x-3 top-[calc(var(--portal-header-h)+0.5rem)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 bg-white/98 backdrop-blur-md text-slate-800 rounded-2xl border border-slate-900/10 overflow-hidden z-50 ui-popover"
                  >
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-slate-900">
                          Minhas Tarefas ({assignedTasks.length})
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Tarefas abertas direcionadas para você
                        </p>
                      </div>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllSeen}
                          className="text-[11px] font-bold text-brand-primary hover:underline cursor-pointer"
                        >
                          Marcar lidas
                        </button>
                      )}
                    </div>

                    {/* Status / Ativação de Notificações no Windows / Navegador */}
                    {browserPermission !== 'unsupported' && (
                      <div className="px-4 py-2.5 border-b border-slate-200 bg-blue-50/55">
                        {browserPermission === 'granted' ? (
                          <div className="flex items-center gap-2 text-[11px] font-bold text-status-success">
                            <Check size={14} aria-hidden="true" />
                            <span>Alertas no Windows e navegador ativados</span>
                          </div>
                        ) : browserPermission === 'denied' ? (
                          <p className="text-[11px] text-status-warning leading-snug">
                            Alertas bloqueados no navegador. Libere em{' '}
                            <strong>Configurações do site → Notificações</strong> para receber avisos no Windows.
                          </p>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-700 leading-snug">
                              Receba alertas no Windows quando chegar tarefa:
                            </span>
                            <button
                              type="button"
                              onClick={requestBrowserPermission}
                              className="px-2.5 py-1.5 rounded-lg bg-brand-dark hover:bg-brand-darker text-white text-[11px] font-bold shrink-0 cursor-pointer"
                            >
                              Ativar
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Lista de Tarefas Atribuídas */}
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {assignedTasks.length === 0 ? (
                        <div className="px-4 py-8 text-center">
                          <Bell size={22} className="mx-auto text-slate-400" aria-hidden="true" />
                          <p className="text-xs font-bold text-slate-700 mt-2">
                            Nenhuma tarefa pendente
                          </p>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Quando a Diretoria atribuir uma tarefa, ela aparecerá aqui.
                          </p>
                        </div>
                      ) : (
                        assignedTasks.slice(0, 12).map((task) => {
                          const isUnread = unreadIds.has(task.id);
                          const statusMeta = ACTIVITY_STATUS_META[task.status];
                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => {
                                markTaskSeen(task.id);
                                setNotifOpen(false);
                                navigate(`/${task.departmentId}/atividades?mine=1`);
                              }}
                              className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                                isUnread ? 'bg-blue-50/40' : 'bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5">
                                  {isUnread && (
                                    <span
                                      aria-hidden="true"
                                      className="w-2 h-2 rounded-full bg-brand-primary shrink-0"
                                    />
                                  )}
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-extrabold uppercase">
                                    {task.departmentId}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${statusMeta.bgClass} ${statusMeta.textClass}`}
                                  >
                                    {statusMeta.label}
                                  </span>
                                </span>
                                <span className="text-[10px] font-mono text-slate-600 tabular-nums">
                                  {task.data ? task.data.split('-').reverse().join('/') : ''}
                                </span>
                              </div>
                              <p className="text-xs font-bold text-slate-900 mt-1 line-clamp-2">
                                {task.atividade}
                              </p>
                              {(task.numero || task.origem) && (
                                <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                                  {[task.origem, task.numero].filter(Boolean).join(' • ')}
                                </p>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="relative" ref={dropdownRef}>
                <button
                  ref={menuTriggerRef}
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setMenuOpen(true);
                      requestAnimationFrame(() => {
                        menuContainerRef.current
                          ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
                          ?.focus();
                      });
                    }
                  }}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  aria-label={`Menu do servidor ${user.nome}`}
                  className="flex items-center gap-2.5 min-h-[44px] pl-2 pr-3 py-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/18 transition-colors cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-lg bg-brand-primary text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {initials}
                  </span>
                  <div className="hidden sm:flex flex-col items-start text-left leading-tight max-w-[160px]">
                    <span className="text-xs font-bold text-white truncate w-full">
                      {user.nome}
                    </span>
                    <span className="text-[11px] text-white/75 truncate w-full">
                      {USER_ROLE_LABELS[user.role]}
                    </span>
                  </div>
                  <ChevronDown
                    size={15}
                    aria-hidden="true"
                    className={`text-white/80 transition-transform ${menuOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {menuPresence.present && (
                  <div
                    ref={menuContainerRef}
                    role="menu"
                    data-state={menuPresence.state}
                    onKeyDown={handleUserMenuKeyDown}
                    className="absolute right-0 mt-2 w-64 bg-white/98 backdrop-blur-md text-slate-800 rounded-2xl border border-slate-900/10 overflow-hidden z-50 ui-popover"
                  >
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                      <p className="text-xs font-bold text-slate-900 truncate">{user.nome}</p>
                      <p className="text-[11px] text-slate-600 truncate mt-0.5">{user.email}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 text-brand-dark border border-blue-200 text-[11px] font-semibold">
                          {USER_ROLE_LABELS[user.role]}
                        </span>
                        {accessibleDepartments.map((dept) => (
                          <span
                            key={dept}
                            className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold uppercase"
                          >
                            {dept}
                          </span>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-600 mt-2">
                        Ambiente:{' '}
                        <strong className="font-semibold text-slate-700">
                          {provider === 'firebase' ? 'Firebase (Produção)' : 'Local (Demonstração)'}
                        </strong>
                      </p>
                    </div>

                    <div className="p-1.5 space-y-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={openPasswordModal}
                        className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-lg text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <KeyRound size={15} aria-hidden="true" />
                        <span>Alterar minha senha</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-lg text-left text-xs font-semibold text-status-danger hover:bg-status-danger-bg flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <LogOut size={15} aria-hidden="true" />
                        <span>Sair do Portal</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Botão Mobile */}
              <button
                ref={mobileMenuTriggerRef}
                type="button"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                aria-expanded={mobileNavOpen}
                aria-controls="portal-mobile-nav"
                aria-label={mobileNavOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'}
                className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                {mobileNavOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Gaveta Mobile em Overlay (interrompível, não altera altura do header) */}
      {user && mobileNavPresence.present && (
        <>
          <div
            aria-hidden="true"
            data-state={mobileNavPresence.state}
            onClick={() => setMobileNavOpen(false)}
            className="md:hidden fixed inset-0 top-[var(--portal-header-h)] bg-brand-deepest/50 backdrop-blur-[2px] z-30 ui-backdrop"
          />
          <nav
            id="portal-mobile-nav"
            aria-label="Navegação mobile"
            data-state={mobileNavPresence.state}
            className="md:hidden absolute inset-x-0 top-full z-40 bg-brand-darker/98 backdrop-blur-xl border-t border-white/15 border-b-2 border-b-brand-primary shadow-2xl px-4 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex flex-col gap-1 ui-drawer-top"
          >
            <Link
              to="/"
              aria-current={isActive('/') ? 'page' : undefined}
              className={`flex items-center gap-2.5 min-h-[44px] px-3.5 rounded-xl text-sm font-semibold ${
                isActive('/') ? 'bg-white/20 text-white' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <Home size={16} aria-hidden="true" />
              <span>Início (Hub Departamental)</span>
            </Link>

            {accessibleDepartments.includes('decater') && (
              <Link
                to="/decater"
                aria-current={isActive('/decater') ? 'page' : undefined}
                className={`flex items-center gap-2.5 min-h-[44px] px-3.5 rounded-xl text-sm font-semibold ${
                  isActive('/decater')
                    ? 'bg-white/20 text-white'
                    : 'text-white/90 hover:bg-white/10'
                }`}
              >
                <Building2 size={16} aria-hidden="true" />
                <span>DECATER — Cadastro Territorial</span>
              </Link>
            )}

            {accessibleDepartments.includes('degeo') && (
              <Link
                to="/degeo"
                aria-current={isActive('/degeo') ? 'page' : undefined}
                className={`flex items-center gap-2.5 min-h-[44px] px-3.5 rounded-xl text-sm font-semibold ${
                  isActive('/degeo') ? 'bg-white/20 text-white' : 'text-white/90 hover:bg-white/10'
                }`}
              >
                <Globe2 size={16} aria-hidden="true" />
                <span>DEGEO — Geoprocessamento</span>
              </Link>
            )}

            {userIsAdmin && (
              <Link
                to="/admin"
                aria-current={isActive('/admin') ? 'page' : undefined}
                className={`flex items-center gap-2.5 min-h-[44px] px-3.5 rounded-xl text-sm font-semibold ${
                  isActive('/admin')
                    ? 'bg-brand-primary text-white'
                    : 'text-brand-sky hover:bg-white/10'
                }`}
              >
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Painel Administrativo</span>
              </Link>
            )}
          </nav>
        </>
      )}
    </header>

      {/* Modal de Alteração de Senha */}
      <Modal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        title="Alterar Minha Senha"
        maxWidthClass="max-w-md"
        closeDisabled={pwdSaving}
        onSubmit={handleChangePassword}
        footer={
          <>
            <button
              type="button"
              disabled={pwdSaving}
              onClick={() => setPasswordModalOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="submit"
              disabled={pwdSaving}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {pwdSaving ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
              <span>Atualizar Senha</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {pwdFeedback && (
            <div
              role={pwdFeedback.type === 'error' ? 'alert' : 'status'}
              className={`p-3 rounded-xl border text-xs font-semibold ${
                pwdFeedback.type === 'success'
                  ? 'bg-status-success-bg border-status-success-border text-status-success'
                  : 'bg-status-danger-bg border-status-danger-border text-status-danger'
              }`}
            >
              {pwdFeedback.text}
            </div>
          )}

          <div>
            <label
              htmlFor="cp-current"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
            >
              Senha Atual *
            </label>
            <input
              id="cp-current"
              type="password"
              autoComplete="current-password"
              required
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="cp-new"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
            >
              Nova Senha *
            </label>
            <input
              id="cp-new"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              placeholder="Mínimo 6 caracteres"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm placeholder:text-slate-500"
            />
          </div>

          <div>
            <label
              htmlFor="cp-confirm"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
            >
              Confirmar Nova Senha *
            </label>
            <input
              id="cp-confirm"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm"
            />
          </div>
        </div>
      </Modal>
    </>
  );
};
