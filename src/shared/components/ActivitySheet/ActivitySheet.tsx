import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../../../core/auth/AuthContext';
import { usePresence } from '../../hooks/usePresence';
import {
  canArchiveActivity,
  canCreateActivity,
  canDeleteActivity,
  canEditActivity,
  canReopenActivity,
  isActivityAssignedToUser,
  isActivityClosed,
  isDirector,
} from '../../../core/auth/rbac';
import { portalBackend } from '../../../core/repositories';
import { FIREBASE_ENV } from '../../../core/config/env';
import {
  ACTIVITY_STATUS_META,
  type ActivityInput,
  type ActivityRecord,
  type ActivityStatus,
  type DepartmentModuleConfig,
  type UserProfile,
} from '../../../core/types';
import { exportActivitiesToCsv, exportActivitiesToXlsx } from '../../utils/exportActivities';
import { getLocalIsoDate } from '../../utils/date';
import { Modal } from '../Modal';
import { ImportActivitiesModal } from './ImportActivitiesModal';

interface ActivitySheetProps {
  config: DepartmentModuleConfig;
}

type SortField =
  | 'data'
  | 'dataEntrega'
  | 'atividade'
  | 'origem'
  | 'numero'
  | 'inscricao'
  | 'funcionarioNome'
  | 'status';

function todayIso(): string {
  return getLocalIsoDate();
}

function formatDateBr(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatActivityUpdateError(
  err: unknown,
  fallback: string,
  context?: Record<string, unknown>
): string {
  if (!(err instanceof Error)) {
    console.error('[ActivitySheet] Erro inesperado ao atualizar tarefa:', err, context);
    return fallback;
  }
  const code = (err as { code?: string }).code || '';
  const msg = err.message || '';
  console.error('[ActivitySheet] Falha ao atualizar tarefa no Firestore:', {
    projectId: FIREBASE_ENV.projectId || '(local)',
    code,
    message: msg,
    ...context,
  });
  if (code.includes('permission-denied') || msg.toLowerCase().includes('insufficient permissions')) {
    return `Sem permissão no Firestore (${code || 'permission-denied'}). Veja o detalhe técnico no Console (F12) e confirme se o botão Publicar foi clicado em Regras.`;
  }
  return msg || fallback;
}

export const ActivitySheet: React.FC<ActivitySheetProps> = ({ config }) => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const userIsDirector = isDirector(user);
  const userCanCreate = canCreateActivity(user);
  const userCanReopen = canReopenActivity(user);
  const userCanArchive = canArchiveActivity(user);

  const [records, setRecords] = useState<ActivityRecord[]>([]);
  const [departmentUsers, setDepartmentUsers] = useState<UserProfile[]>([]);
  const [syncedDept, setSyncedDept] = useState<string | null>(null);
  const [manualLoading, setManualLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const loading = manualLoading || syncedDept !== config.id;
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuPresence = usePresence(exportMenuOpen, 140);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const exportTriggerRef = useRef<HTMLButtonElement>(null);
  const exportMenuListRef = useRef<HTMLDivElement>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [updatingStatusIds, setUpdatingStatusIds] = useState<Record<string, boolean>>({});
  const [confirmBulkArchive, setConfirmBulkArchive] = useState(false);
  const [archivingBulk, setArchivingBulk] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearch = useDeferredValue(searchTerm);
  const [statusFilter, setStatusFilter] = useState<ActivityStatus | 'all'>('all');
  const [servidorFilter, setServidorFilter] = useState<string>('all');
  const urlMine = searchParams.get('mine') === '1';
  const [mineState, setMineState] = useState(() => ({ urlMine, value: urlMine }));
  const onlyMine = urlMine && mineState.urlMine !== urlMine ? true : mineState.value;
  const setOnlyMine = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setMineState((prev) => {
        const current = urlMine && prev.urlMine !== urlMine ? true : prev.value;
        return {
          urlMine,
          value: typeof next === 'function' ? next(current) : next,
        };
      });
    },
    [urlMine]
  );
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Ordenação e Paginação
  const [sortField, setSortField] = useState<SortField>('data');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [pageSize, setPageSize] = useState(50);
  const filterKey = `${deferredSearch}\0${statusFilter}\0${servidorFilter}\0${onlyMine}\0${dateFrom}\0${dateTo}\0${sortField}\0${sortDir}\0${pageSize}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const currentPage = pageState.key === filterKey ? pageState.page : 1;
  const setCurrentPage = useCallback(
    (next: number | ((prev: number) => number)) => {
      setPageState((prev) => {
        const base = prev.key === filterKey ? prev.page : 1;
        return {
          key: filterKey,
          page: typeof next === 'function' ? next(base) : next,
        };
      });
    },
    [filterKey]
  );

  // Linha rápida inline no topo da planilha
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const quickAddPresence = usePresence(showQuickAdd, 230);
  const [quickForm, setQuickForm] = useState<ActivityInput>(() => ({
    departmentId: config.id,
    data: todayIso(),
    atividade: '',
    origem: '',
    numero: '',
    inscricao: '',
    funcionarioId: user?.uid || '',
    funcionarioNome: user?.nome || '',
    status: 'pendente',
    descricao: '',
    observacoes: '',
    customFields: {},
  }));

  // Modal de edição detalhada, entrega rápida e importação
  const [editingRecord, setEditingRecord] = useState<ActivityRecord | null>(null);
  const [editDraft, setEditDraft] = useState<ActivityInput | null>(null);
  const [deliveryTarget, setDeliveryTarget] = useState<ActivityRecord | null>(null);
  const [deliveryDate, setDeliveryDate] = useState('');
  const [deliveryObs, setDeliveryObs] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);

  const loadActivities = useCallback(async () => {
    setManualLoading(true);
    setLoadError('');
    try {
      const list = await portalBackend.activities.listByDepartment(config.id);
      setRecords(list);
      setSyncedDept(config.id);
    } catch (err) {
      console.error('Erro ao carregar atividades:', err);
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os registros de atividades.'
      );
      setSyncedDept(config.id);
    } finally {
      setManualLoading(false);
    }
  }, [config.id]);

  useEffect(() => {
    const unsubscribe = portalBackend.activities.subscribeByDepartment(
      config.id,
      (list) => {
        setRecords(list);
        setSyncedDept(config.id);
        setLoadError('');
      },
      (err) => {
        console.error('Erro ao sincronizar atividades:', err);
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar os registros de atividades.'
        );
        setSyncedDept(config.id);
      }
    );
    return () => unsubscribe();
  }, [config.id]);

  // Carrega servidores ativos do departamento para direcionamento de tarefas pelos diretores
  useEffect(() => {
    let active = true;
    const loadDepartmentUsers = async () => {
      try {
        const allUsers = await portalBackend.users.list();
        if (!active) return;
        const eligible = allUsers.filter(
          (u) => u.active && (u.role === 'admin' || u.departments.includes(config.id))
        );
        setDepartmentUsers(eligible);
      } catch {
        // fallback silencioso caso falhe listagem
      }
    };
    loadDepartmentUsers();
    return () => {
      active = false;
    };
  }, [config.id]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExportMenuOpen(false);
        exportTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [exportMenuOpen]);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  }, []);

  // Base visível por perfil:
  // - Diretor enxerga todas as tarefas do departamento (ativas/finalizadas na visão principal, e arquivadas no filtro Arquivadas)
  // - Servidor enxerga sua fila de tarefas abertas por padrão, podendo consultar suas entregas no filtro "Entregues por mim"
  const scopedRecords = useMemo(() => {
    if (userIsDirector) return records;
    return records.filter((row) => isActivityAssignedToUser(user, row));
  }, [records, userIsDirector, user]);

  const activeScopedRecords = useMemo(() => {
    if (userIsDirector) return scopedRecords.filter((row) => row.status !== 'arquivada');
    return scopedRecords.filter((row) => !isActivityClosed(row.status));
  }, [scopedRecords, userIsDirector]);

  const scopeForCurrentView = useMemo(() => {
    if (userIsDirector) {
      return statusFilter === 'arquivada'
        ? scopedRecords.filter((row) => row.status === 'arquivada')
        : activeScopedRecords;
    }
    return statusFilter === 'concluida'
      ? scopedRecords.filter((row) => row.status === 'concluida')
      : activeScopedRecords;
  }, [scopedRecords, activeScopedRecords, statusFilter, userIsDirector]);

  const uniqueServidores = useMemo(() => {
    const names = new Set<string>();
    scopedRecords.forEach((r) => {
      if (r.funcionarioNome) names.add(r.funcionarioNome);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [scopedRecords]);

  const filteredRecords = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();

    return scopedRecords
      .filter((row) => {
        if (statusFilter === 'all') {
          if (userIsDirector ? row.status === 'arquivada' : isActivityClosed(row.status)) {
            return false;
          }
        } else if (row.status !== statusFilter) {
          return false;
        }
        if (userIsDirector && onlyMine && !isActivityAssignedToUser(user, row)) {
          return false;
        }
        if (userIsDirector && servidorFilter !== 'all' && row.funcionarioNome !== servidorFilter) {
          return false;
        }
        if (dateFrom && row.data < dateFrom) return false;
        if (dateTo && row.data > dateTo) return false;

        if (q) {
          const haystack = [
            row.data,
            row.dataEntrega || '',
            row.atividade,
            row.origem,
            row.numero,
            row.inscricao,
            row.funcionarioNome,
            row.descricao,
            row.observacoes,
            ...Object.values(row.customFields || {}),
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const valA = (a[sortField] || '').toString().toLowerCase();
        const valB = (b[sortField] || '').toString().toLowerCase();
        const cmp = valA.localeCompare(valB, 'pt-BR', { numeric: true });
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [
    scopedRecords,
    deferredSearch,
    statusFilter,
    servidorFilter,
    onlyMine,
    userIsDirector,
    user,
    dateFrom,
    dateTo,
    sortField,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, safePage, pageSize]);

  const stats = useMemo(() => {
    const total = activeScopedRecords.length;
    const pendentes = activeScopedRecords.filter((r) => r.status === 'pendente').length;
    const emAndamento = activeScopedRecords.filter((r) => r.status === 'em_andamento').length;
    const concluidas = userIsDirector
      ? activeScopedRecords.filter((r) => r.status === 'concluida').length
      : scopedRecords.filter((r) => r.status === 'concluida').length;
    const arquivadas = scopedRecords.filter((r) => r.status === 'arquivada').length;
    return { total, pendentes, emAndamento, concluidas, arquivadas };
  }, [activeScopedRecords, scopedRecords, userIsDirector]);

  const hasActiveFilters = Boolean(
    searchTerm || statusFilter !== 'all' || servidorFilter !== 'all' || onlyMine || dateFrom || dateTo
  );

  const clearFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setServidorFilter('all');
    setOnlyMine(false);
    setDateFrom('');
    setDateTo('');
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'data' ? 'desc' : 'asc');
    }
  };

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !userCanCreate || savingRef.current) return;
    if (!quickForm.atividade.trim()) {
      showToast('error', 'Informe o nome da atividade ou demanda.');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const assignedUser = departmentUsers.find((u) => u.uid === quickForm.funcionarioId);
      const isFinalized = quickForm.status === 'concluida';
      const created = await portalBackend.activities.create(
        {
          ...quickForm,
          departmentId: config.id,
          atividade: quickForm.atividade.trim(),
          origem: quickForm.origem.trim(),
          numero: quickForm.numero.trim(),
          inscricao: quickForm.inscricao.trim(),
          funcionarioId: assignedUser ? assignedUser.uid : quickForm.funcionarioId || user.uid,
          funcionarioNome: assignedUser
            ? assignedUser.nome
            : quickForm.funcionarioNome.trim() || user.nome,
          dataEntrega: isFinalized ? quickForm.dataEntrega || quickForm.data || todayIso() : '',
          entreguePor: isFinalized ? user.uid : '',
          descricao: quickForm.descricao.trim(),
          observacoes: quickForm.observacoes.trim(),
        },
        user.uid
      );
      setRecords((prev) => [created, ...prev]);
      setQuickForm({
        departmentId: config.id,
        data: todayIso(),
        atividade: '',
        origem: '',
        numero: '',
        inscricao: '',
        funcionarioId: user.uid,
        funcionarioNome: user.nome,
        status: 'pendente',
        dataEntrega: '',
        descricao: '',
        observacoes: '',
        customFields: {},
      });
      setShowQuickAdd(false);
      showToast('success', `Tarefa criada e direcionada para ${created.funcionarioNome}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao registrar tarefa.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleInlineStatusChange = async (record: ActivityRecord, nextStatus: ActivityStatus) => {
    if (record.status === nextStatus || updatingStatusIds[record.id]) return;

    // Ao selecionar "Finalizada" no dropdown, abre o modal enxuto de entrega com a data de entrega
    if (nextStatus === 'concluida') {
      openDeliveryModal(record);
      return;
    }

    if (!userCanReopen && (isActivityClosed(record.status) || nextStatus === 'arquivada')) {
      showToast('error', 'Somente diretores podem reabrir ou arquivar tarefas.');
      return;
    }

    setUpdatingStatusIds((prev) => ({ ...prev, [record.id]: true }));
    try {
      const patch: Partial<ActivityInput> = {
        status: nextStatus,
        ...(nextStatus === 'pendente' || nextStatus === 'em_andamento' ? { dataEntrega: '' } : {}),
      };
      const updated = await portalBackend.activities.update(record.id, patch);
      setRecords((prev) => prev.map((r) => (r.id === record.id ? updated : r)));
      if (nextStatus === 'arquivada') {
        showToast('success', 'Tarefa arquivada. Acesse pelo filtro Arquivadas.');
      }
    } catch (err) {
      showToast(
        'error',
        formatActivityUpdateError(err, 'Erro ao atualizar status.', {
          action: 'inlineStatus',
          activityId: record.id,
          recordDepartmentId: record.departmentId,
          recordStatus: record.status,
          recordFuncionarioId: record.funcionarioId,
          recordFuncionarioNome: record.funcionarioNome,
          recordCreatedBy: record.createdBy,
          actorUid: user?.uid,
          actorRole: user?.role,
          actorDepartments: user?.departments,
          nextStatus,
        })
      );
    } finally {
      setUpdatingStatusIds((prev) => {
        const next = { ...prev };
        delete next[record.id];
        return next;
      });
    }
  };

  const handleToggleArchiveRecord = async (record: ActivityRecord) => {
    if (!userCanArchive || updatingStatusIds[record.id]) return;
    const nextStatus: ActivityStatus = record.status === 'arquivada' ? 'concluida' : 'arquivada';
    setUpdatingStatusIds((prev) => ({ ...prev, [record.id]: true }));
    try {
      const updated = await portalBackend.activities.update(record.id, { status: nextStatus });
      setRecords((prev) => prev.map((r) => (r.id === record.id ? updated : r)));
      showToast(
        'success',
        nextStatus === 'arquivada'
          ? 'Tarefa concluída arquivada. Acesse pelo filtro Arquivadas.'
          : 'Tarefa restaurada para Finalizadas.'
      );
    } catch (err) {
      showToast(
        'error',
        formatActivityUpdateError(err, 'Erro ao arquivar tarefa.', {
          action: 'toggleArchive',
          activityId: record.id,
          actorUid: user?.uid,
          nextStatus,
        })
      );
    } finally {
      setUpdatingStatusIds((prev) => {
        const next = { ...prev };
        delete next[record.id];
        return next;
      });
    }
  };

  const handleBulkArchiveCompleted = async () => {
    if (!userCanArchive || archivingBulk) return;
    const completedIds = activeScopedRecords
      .filter((r) => r.status === 'concluida')
      .map((r) => r.id);
    if (completedIds.length === 0) {
      setConfirmBulkArchive(false);
      return;
    }

    setArchivingBulk(true);
    try {
      await portalBackend.activities.archiveMany(completedIds);
      const now = new Date().toISOString();
      const idSet = new Set(completedIds);
      setRecords((prev) =>
        prev.map((r) => (idSet.has(r.id) ? { ...r, status: 'arquivada', updatedAt: now } : r))
      );
      setConfirmBulkArchive(false);
      showToast(
        'success',
        `${completedIds.length} ${
          completedIds.length === 1 ? 'tarefa concluída arquivada' : 'tarefas concluídas arquivadas'
        }.`
      );
    } catch (err) {
      showToast(
        'error',
        formatActivityUpdateError(err, 'Erro ao arquivar tarefas concluídas.', {
          action: 'bulkArchive',
          count: completedIds.length,
          actorUid: user?.uid,
        })
      );
    } finally {
      setArchivingBulk(false);
    }
  };

  const openDeliveryModal = (record: ActivityRecord) => {
    if (!canEditActivity(user, record)) {
      showToast('error', 'Esta tarefa já foi finalizada. Somente diretores podem alterá-la.');
      return;
    }
    setDeliveryTarget(record);
    setDeliveryDate(record.dataEntrega || todayIso());
    setDeliveryObs(record.observacoes || '');
  };

  const handleConfirmDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryTarget || !user || savingRef.current) return;
    const normalizedDate = deliveryDate || todayIso();

    savingRef.current = true;
    setSaving(true);
    const patch: Partial<ActivityInput> = {
      status: 'concluida',
      dataEntrega: normalizedDate,
      entreguePor: deliveryTarget.entreguePor || user.uid,
      observacoes: deliveryObs.trim(),
    };

    try {
      const updated = await portalBackend.activities.update(deliveryTarget.id, patch);
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setDeliveryTarget(null);
      showToast(
        'success',
        userIsDirector
          ? `Tarefa finalizada com data de entrega em ${formatDateBr(normalizedDate)}.`
          : `Tarefa entregue em ${formatDateBr(normalizedDate)}. Confira em "Entregues por mim".`
      );
    } catch (err) {
      showToast(
        'error',
        formatActivityUpdateError(err, 'Erro ao finalizar tarefa.', {
          action: 'confirmDelivery',
          activityId: deliveryTarget.id,
          recordDepartmentId: deliveryTarget.departmentId,
          actorUid: user.uid,
        })
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const openEditModal = (record: ActivityRecord, presetStatus?: ActivityStatus) => {
    if (!canEditActivity(user, record)) {
      showToast('error', 'Esta tarefa já foi finalizada. Somente diretores podem alterá-la.');
      return;
    }
    const nextStatus = presetStatus || record.status;
    setEditingRecord(record);
    setEditDraft({
      departmentId: record.departmentId,
      data: record.data,
      dataEntrega:
        nextStatus === 'concluida'
          ? record.dataEntrega || todayIso()
          : record.dataEntrega || '',
      entreguePor: record.entreguePor || '',
      atividade: record.atividade,
      origem: record.origem,
      numero: record.numero,
      inscricao: record.inscricao,
      funcionarioId: record.funcionarioId,
      funcionarioNome: record.funcionarioNome,
      status: nextStatus,
      descricao: record.descricao,
      observacoes: record.observacoes,
      customFields: { ...(record.customFields || {}) },
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord || !editDraft || !user || savingRef.current) return;
    if (!editDraft.atividade.trim()) {
      showToast('error', 'Informe o nome da atividade ou demanda.');
      return;
    }
    if (!userCanReopen && (isActivityClosed(editingRecord.status) || editDraft.status === 'arquivada')) {
      showToast('error', 'Somente diretores podem reabrir ou arquivar tarefas.');
      return;
    }
    if (editDraft.status === 'concluida' && !editDraft.dataEntrega) {
      showToast('error', 'Informe a data de entrega para finalizar a tarefa.');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    const assignedUser = departmentUsers.find((u) => u.uid === editDraft.funcionarioId);
    const isFinalizing = editDraft.status === 'concluida';
    const normalizedDeliveryDate = isFinalizing ? editDraft.dataEntrega || todayIso() : '';
    const patch: Partial<ActivityInput> = userIsDirector
      ? {
          ...editDraft,
          atividade: editDraft.atividade.trim(),
          origem: editDraft.origem.trim(),
          numero: editDraft.numero.trim(),
          inscricao: editDraft.inscricao.trim(),
          funcionarioId: assignedUser ? assignedUser.uid : editDraft.funcionarioId,
          funcionarioNome: assignedUser ? assignedUser.nome : editDraft.funcionarioNome.trim(),
          dataEntrega: normalizedDeliveryDate,
          ...(isFinalizing ? { entreguePor: editDraft.entreguePor || user.uid } : {}),
          descricao: editDraft.descricao.trim(),
          observacoes: editDraft.observacoes.trim(),
        }
      : {
          // Servidores podem alterar apenas Status, Data de Entrega e Observações
          status: editDraft.status,
          dataEntrega: isFinalizing ? normalizedDeliveryDate : editDraft.dataEntrega || '',
          ...(isFinalizing ? { entreguePor: user.uid } : {}),
          observacoes: editDraft.observacoes.trim(),
        };

    try {
      const updated = await portalBackend.activities.update(editingRecord.id, patch);
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setEditingRecord(null);
      setEditDraft(null);
      showToast(
        'success',
        isFinalizing
          ? userIsDirector
            ? `Tarefa finalizada com data de entrega em ${formatDateBr(normalizedDeliveryDate)}.`
            : `Tarefa entregue e finalizada em ${formatDateBr(normalizedDeliveryDate)}. Ela saiu da sua lista.`
          : 'Tarefa atualizada com sucesso.'
      );
    } catch (err) {
      showToast(
        'error',
        formatActivityUpdateError(err, 'Erro ao salvar alterações.', {
          action: 'saveEdit',
          activityId: editingRecord.id,
          recordDepartmentId: editingRecord.departmentId,
          recordStatus: editingRecord.status,
          recordFuncionarioId: editingRecord.funcionarioId,
          recordFuncionarioNome: editingRecord.funcionarioNome,
          recordCreatedBy: editingRecord.createdBy,
          actorUid: user.uid,
          actorRole: user.role,
          actorDepartments: user.departments,
          patchKeys: Object.keys(patch),
          patchStatus: patch.status,
          patchDataEntrega: patch.dataEntrega,
          patchEntreguePor: patch.entreguePor,
        })
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    try {
      await portalBackend.activities.remove(id);
      setRecords((prev) => prev.filter((r) => r.id !== id));
      setPendingDeleteId(null);
      showToast('success', 'Registro removido da planilha.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao remover registro.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleBulkImport = async (rows: ActivityInput[]) => {
    if (!user || rows.length === 0) return;
    const createdList = await portalBackend.activities.createBatch(rows, user.uid);
    setRecords((prev) =>
      [...createdList, ...prev].sort((a, b) => {
        if (a.data !== b.data) return b.data.localeCompare(a.data);
        return b.createdAt.localeCompare(a.createdAt);
      })
    );
    showToast(
      'success',
      `${createdList.length} ${createdList.length === 1 ? 'registro importado' : 'registros importados'} com sucesso.`
    );
  };

  const handleExportXlsx = async () => {
    if (filteredRecords.length === 0 || exportingXlsx) return;
    setExportingXlsx(true);
    try {
      await exportActivitiesToXlsx(filteredRecords, config.sigla, config.extraColumns);
    } catch (err) {
      console.error('Erro ao exportar Excel:', err);
      showToast('error', 'Não foi possível gerar o arquivo Excel. Tente novamente.');
    } finally {
      setExportingXlsx(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredRecords.length === 0) return;
    try {
      exportActivitiesToCsv(filteredRecords, config.sigla, config.extraColumns);
    } catch (err) {
      console.error('Erro ao exportar CSV:', err);
      showToast('error', 'Não foi possível gerar o arquivo CSV. Tente novamente.');
    }
  };

  const handleExportMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const container = exportMenuListRef.current;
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

  const activityDatalistId = `activities-list-${config.id}`;
  const origemDatalistId = `origens-list-${config.id}`;

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Sugestões reutilizáveis do departamento */}
      <datalist id={activityDatalistId}>
        {config.suggestedActivities.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id={origemDatalistId}>
        {config.suggestedOrigens.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>

      {/* Notificação discreta */}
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
            aria-label="Fechar aviso"
            className="touch-icon-btn min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center rounded-md hover:bg-black/5 cursor-pointer"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Faixa de Métricas Unificada (estilo trilho arquitetônico com filtro rápido por status) */}
      <div
        className={`surface-card rounded-2xl overflow-hidden grid grid-cols-2 ${
          userIsDirector ? 'lg:grid-cols-4' : 'sm:grid-cols-3'
        } divide-x divide-y lg:divide-y-0 divide-slate-900/[0.06]`}
        role="group"
        aria-label="Resumo e filtro rápido por status"
      >
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          aria-pressed={statusFilter === 'all'}
          className={`relative text-left px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            statusFilter === 'all'
              ? 'bg-blue-50/55'
              : 'bg-white hover:bg-surface-page/75'
          }`}
        >
          {statusFilter === 'all' && (
            <span aria-hidden="true" className="absolute top-0 inset-x-0 h-[2.5px] bg-brand-primary" />
          )}
          <div className="min-w-0">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
              <ClipboardList size={13} className="text-brand-dark shrink-0" aria-hidden="true" />
              <span className="truncate">{userIsDirector ? 'Total de Tarefas' : 'Tarefas Abertas'}</span>
            </span>
            <span className="block font-display text-2xl sm:text-[1.65rem] font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums mt-0.5">
              {stats.total}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'pendente' ? 'all' : 'pendente'))}
          aria-pressed={statusFilter === 'pendente'}
          className={`relative text-left px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            statusFilter === 'pendente'
              ? 'bg-status-warning-bg/85'
              : 'bg-white hover:bg-surface-page/75'
          }`}
        >
          {statusFilter === 'pendente' && (
            <span aria-hidden="true" className="absolute top-0 inset-x-0 h-[2.5px] bg-status-warning-dot" />
          )}
          <div className="min-w-0">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
              <Filter size={13} className="text-status-warning shrink-0" aria-hidden="true" />
              <span className="truncate">Pendentes</span>
            </span>
            <span className="block font-display text-2xl sm:text-[1.65rem] font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums mt-0.5">
              {stats.pendentes}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'em_andamento' ? 'all' : 'em_andamento'))}
          aria-pressed={statusFilter === 'em_andamento'}
          className={`relative text-left px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            statusFilter === 'em_andamento'
              ? 'bg-sky-50/80'
              : 'bg-white hover:bg-surface-page/75'
          }`}
        >
          {statusFilter === 'em_andamento' && (
            <span aria-hidden="true" className="absolute top-0 inset-x-0 h-[2.5px] bg-brand-cyan" />
          )}
          <div className="min-w-0">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
              <Clock size={13} className="text-brand-primary shrink-0" aria-hidden="true" />
              <span className="truncate">Em Andamento</span>
            </span>
            <span className="block font-display text-2xl sm:text-[1.65rem] font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums mt-0.5">
              {stats.emAndamento}
            </span>
          </div>
        </button>

        {userIsDirector && (
          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'concluida' ? 'all' : 'concluida'))}
            aria-pressed={statusFilter === 'concluida'}
            className={`relative text-left px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
              statusFilter === 'concluida'
                ? 'bg-status-success-bg/85'
                : 'bg-white hover:bg-surface-page/75'
            }`}
          >
            {statusFilter === 'concluida' && (
              <span aria-hidden="true" className="absolute top-0 inset-x-0 h-[2.5px] bg-status-success-dot" />
            )}
            <div className="min-w-0">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
                <CheckCircle2 size={13} className="text-status-success shrink-0" aria-hidden="true" />
                <span className="truncate">Finalizadas</span>
              </span>
              <span className="block font-display text-2xl sm:text-[1.65rem] font-extrabold tracking-[-0.03em] text-status-success tabular-nums mt-0.5">
                {stats.concluidas}
              </span>
            </div>
          </button>
        )}
      </div>

      {/* Painel do Gerenciador de Tarefas */}
      <section className="surface-card rounded-2xl overflow-hidden">
        {/* Toolbar Superior: Ações + Exportação */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {userIsDirector
                ? `Gerenciador de Tarefas — ${config.sigla}`
                : `Minhas Tarefas — ${config.sigla}`}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {userIsDirector
                ? 'Cadastre e direcione tarefas aos servidores, acompanhe entregas finalizadas com data e exporte relatórios.'
                : 'Tarefas atribuídas a você pela Diretoria. Ao entregar como finalizada com data de entrega, a tarefa sai da sua lista.'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap" data-print-hide="true">
            {userCanCreate && (
              <>
                <button
                  type="button"
                  onClick={() => setShowQuickAdd((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  {showQuickAdd ? <X size={15} /> : <Plus size={15} />}
                  <span>{showQuickAdd ? 'Fechar Formulário' : 'Nova Tarefa'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowImportModal(true)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-brand-dark text-xs font-bold transition-colors cursor-pointer"
                >
                  <UploadCloud size={15} aria-hidden="true" />
                  <span>Importar Planilha</span>
                </button>
              </>
            )}

            <div className="relative" ref={exportMenuRef}>
              <button
                ref={exportTriggerRef}
                type="button"
                onClick={() => setExportMenuOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setExportMenuOpen(true);
                    requestAnimationFrame(() => {
                      exportMenuListRef.current
                        ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
                        ?.focus();
                    });
                  }
                }}
                disabled={filteredRecords.length === 0 || exportingXlsx}
                aria-expanded={exportMenuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                {exportingXlsx ? (
                  <Loader2 size={15} className="animate-spin text-status-success" aria-hidden="true" />
                ) : (
                  <Download size={15} className="text-brand-dark" aria-hidden="true" />
                )}
                <span>{exportingXlsx ? 'Exportando...' : 'Exportar'}</span>
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className={`text-slate-500 transition-transform ${exportMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {exportMenuPresence.present && (
                <div
                  ref={exportMenuListRef}
                  role="menu"
                  aria-label="Opções de exportação"
                  data-state={exportMenuPresence.state}
                  onKeyDown={handleExportMenuKeyDown}
                  className="absolute right-0 mt-1.5 w-52 bg-white/98 backdrop-blur-md rounded-xl border border-slate-900/10 py-1 z-30 ui-popover"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportMenuOpen(false);
                      void handleExportXlsx();
                    }}
                    className="w-full min-h-[40px] px-3.5 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <FileSpreadsheet size={15} className="text-status-success shrink-0" aria-hidden="true" />
                    <span>Planilha Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportMenuOpen(false);
                      handleExportCsv();
                    }}
                    className="w-full min-h-[40px] px-3.5 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Download size={15} className="text-brand-dark shrink-0" aria-hidden="true" />
                    <span>Arquivo CSV (.csv)</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Formulário de Adição Rápida Inline com expansão contínua (exclusivo Diretores) */}
        {userCanCreate && quickAddPresence.present && (
          <div className="ui-collapse" data-state={quickAddPresence.state}>
            <div className="ui-collapse-inner">
              <form
                onSubmit={handleQuickCreate}
                className="bg-blue-50/55 border-b border-blue-200/80 px-4 sm:px-6 py-5 space-y-4"
              >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-brand-dark">
                Nova Tarefa ({config.sigla})
              </h3>
              <span className="text-[11px] text-slate-600">
                Campos marcados com * são obrigatórios
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label
                  htmlFor="qa-data"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Data *
                </label>
                <input
                  id="qa-data"
                  type="date"
                  required
                  value={quickForm.data}
                  onChange={(e) => setQuickForm((p) => ({ ...p, data: e.target.value }))}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-mono font-medium text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="qa-atividade"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Atividade / Demanda *
                </label>
                <input
                  id="qa-atividade"
                  type="text"
                  list={activityDatalistId}
                  required
                  placeholder="Selecione ou digite o tipo de atividade"
                  value={quickForm.atividade}
                  onChange={(e) => setQuickForm((p) => ({ ...p, atividade: e.target.value }))}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-medium text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="qa-status"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Status *
                </label>
                <select
                  id="qa-status"
                  value={quickForm.status}
                  onChange={(e) => {
                    const nextStatus = e.target.value as ActivityStatus;
                    setQuickForm((p) => ({
                      ...p,
                      status: nextStatus,
                      dataEntrega:
                        nextStatus === 'concluida' ? p.dataEntrega || todayIso() : '',
                    }));
                  }}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-semibold text-slate-900"
                >
                  <option value="pendente">Pendente</option>
                  <option value="em_andamento">Em andamento</option>
                  <option value="concluida">Finalizada</option>
                  <option value="arquivada">Arquivada</option>
                </select>
              </div>

              {quickForm.status === 'concluida' && (
                <div>
                  <label
                    htmlFor="qa-data-entrega"
                    className="block text-[11px] font-bold uppercase tracking-wider text-status-success mb-1"
                  >
                    Data de Entrega *
                  </label>
                  <input
                    id="qa-data-entrega"
                    type="date"
                    required
                    value={quickForm.dataEntrega || todayIso()}
                    onChange={(e) => setQuickForm((p) => ({ ...p, dataEntrega: e.target.value }))}
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-status-success-border bg-white text-base sm:text-xs font-mono font-semibold text-slate-900"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="qa-origem"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Origem
                </label>
                <input
                  id="qa-origem"
                  type="text"
                  list={origemDatalistId}
                  placeholder="Ex: 1Doc, Processo Físico"
                  value={quickForm.origem}
                  onChange={(e) => setQuickForm((p) => ({ ...p, origem: e.target.value }))}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-medium text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="qa-numero"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Número / Protocolo
                </label>
                <input
                  id="qa-numero"
                  type="text"
                  placeholder="Ex: 1DOC-14.820/2026"
                  value={quickForm.numero}
                  onChange={(e) => setQuickForm((p) => ({ ...p, numero: e.target.value }))}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-mono font-medium text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="qa-inscricao"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Inscrição Cadastral
                </label>
                <input
                  id="qa-inscricao"
                  type="text"
                  placeholder="Ex: 44442.12.018.0045"
                  value={quickForm.inscricao}
                  onChange={(e) => setQuickForm((p) => ({ ...p, inscricao: e.target.value }))}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-mono font-medium text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="qa-funcionario"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Direcionar para Servidor *
                </label>
                {departmentUsers.length > 0 ? (
                  <select
                    id="qa-funcionario"
                    required
                    value={quickForm.funcionarioId || user?.uid || ''}
                    onChange={(e) => {
                      const chosen = departmentUsers.find((u) => u.uid === e.target.value);
                      setQuickForm((p) => ({
                        ...p,
                        funcionarioId: chosen?.uid || e.target.value,
                        funcionarioNome: chosen?.nome || p.funcionarioNome,
                      }));
                    }}
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-semibold text-slate-900"
                  >
                    <option value="">Selecionar servidor...</option>
                    {departmentUsers.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.nome}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="qa-funcionario"
                    type="text"
                    required
                    value={quickForm.funcionarioNome}
                    onChange={(e) => setQuickForm((p) => ({ ...p, funcionarioNome: e.target.value }))}
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-medium text-slate-900"
                  />
                )}
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="qa-descricao"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Descrição da Atividade
                </label>
                <input
                  id="qa-descricao"
                  type="text"
                  placeholder="Resumo objetivo do serviço executado"
                  value={quickForm.descricao}
                  onChange={(e) => setQuickForm((p) => ({ ...p, descricao: e.target.value }))}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-medium text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="qa-obs"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Observações
                </label>
                <input
                  id="qa-obs"
                  type="text"
                  placeholder="Pendências, encaminhamentos ou notas técnicas"
                  value={quickForm.observacoes}
                  onChange={(e) => setQuickForm((p) => ({ ...p, observacoes: e.target.value }))}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-medium text-slate-900"
                />
              </div>

              {/* Colunas extras extensíveis configuradas no módulo do departamento */}
              {config.extraColumns.map((col) => (
                <div key={col.key}>
                  <label
                    htmlFor={`qa-extra-${col.key}`}
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    {col.label}
                  </label>
                  {col.type === 'select' && col.options ? (
                    <select
                      id={`qa-extra-${col.key}`}
                      value={quickForm.customFields[col.key] || ''}
                      onChange={(e) =>
                        setQuickForm((p) => ({
                          ...p,
                          customFields: { ...p.customFields, [col.key]: e.target.value },
                        }))
                      }
                      className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-medium text-slate-900"
                    >
                      <option value="">Selecionar...</option>
                      {col.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`qa-extra-${col.key}`}
                      type={col.type === 'number' ? 'number' : col.type === 'date' ? 'date' : 'text'}
                      placeholder={col.placeholder}
                      value={quickForm.customFields[col.key] || ''}
                      onChange={(e) =>
                        setQuickForm((p) => ({
                          ...p,
                          customFields: { ...p.customFields, [col.key]: e.target.value },
                        }))
                      }
                      className={`w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-medium text-slate-900 placeholder:text-slate-500 ${
                        col.mono ? 'font-mono' : ''
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowQuickAdd(false)}
                className="min-h-[38px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-5 py-2 rounded-lg bg-brand-primary hover:bg-brand-dark disabled:opacity-60 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                <span>Criar e Direcionar Tarefa</span>
              </button>
            </div>
              </form>
            </div>
          </div>
        )}

        {/* Barra de Filtros */}
        <div
          data-print-hide="true"
          className="px-4 sm:px-6 py-3.5 bg-surface-subtle/60 border-b border-slate-900/[0.07] flex flex-col gap-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            {/* Busca Livre */}
            <div className={`sm:col-span-2 ${userIsDirector ? 'lg:col-span-6' : 'lg:col-span-8'} relative`}>
              <label htmlFor="sheet-search" className="sr-only">
                Buscar registros
              </label>
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="sheet-search"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por atividade, protocolo, inscrição, servidor..."
                className="w-full min-h-[44px] sm:min-h-[38px] pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-medium text-slate-900 placeholder:text-slate-500"
              />
            </div>

            {/* Filtro Servidor (exclusivo Diretor) */}
            {userIsDirector && (
              <div className="lg:col-span-2">
                <label htmlFor="sheet-servidor" className="sr-only">
                  Filtrar por servidor
                </label>
                <select
                  id="sheet-servidor"
                  value={servidorFilter}
                  onChange={(e) => setServidorFilter(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-semibold text-slate-700"
                >
                  <option value="all">Todos os servidores</option>
                  {uniqueServidores.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Período De / Até */}
            <div className="lg:col-span-2 relative">
              <label htmlFor="sheet-date-from" className="sr-only">
                Data inicial
              </label>
              <Calendar
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="sheet-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                title="Data inicial"
                className="w-full min-h-[44px] sm:min-h-[38px] pl-8 pr-2 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-mono text-slate-700"
              />
            </div>

            <div className="lg:col-span-2 relative">
              <label htmlFor="sheet-date-to" className="sr-only">
                Data final
              </label>
              <Calendar
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="sheet-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                title="Data final"
                className="w-full min-h-[44px] sm:min-h-[38px] pl-8 pr-2 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-mono text-slate-700"
              />
            </div>
          </div>

          {dateFrom && dateTo && dateFrom > dateTo && (
            <div
              role="status"
              className="rounded-lg border border-status-warning-border bg-status-warning-bg px-3 py-2 text-xs font-semibold text-status-warning flex items-center justify-between gap-2 flex-wrap"
            >
              <span>
                A data inicial ({formatDateBr(dateFrom)}) é posterior à data final (
                {formatDateBr(dateTo)}).
              </span>
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="text-xs font-bold text-status-warning-strong underline hover:no-underline cursor-pointer"
              >
                Limpar período
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              {!userIsDirector && (
                <button
                  type="button"
                  onClick={() =>
                    setStatusFilter((prev) => (prev === 'concluida' ? 'all' : 'concluida'))
                  }
                  aria-pressed={statusFilter === 'concluida'}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[32px] px-3 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === 'concluida'
                      ? 'bg-status-success-solid text-white border-status-success-solid'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <CheckCircle2 size={13} aria-hidden="true" />
                  <span>Entregues por mim ({stats.concluidas})</span>
                </button>
              )}

              {userIsDirector && (
                <>
                  <button
                    type="button"
                    onClick={() => setOnlyMine((prev) => !prev)}
                    aria-pressed={onlyMine}
                    className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[32px] px-3 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      onlyMine
                        ? 'bg-brand-dark text-white border-brand-dark'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <UserIcon size={13} aria-hidden="true" />
                    <span>Minhas tarefas</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setStatusFilter((prev) => (prev === 'arquivada' ? 'all' : 'arquivada'))
                    }
                    aria-pressed={statusFilter === 'arquivada'}
                    className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[32px] px-3 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      statusFilter === 'arquivada'
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Archive size={13} aria-hidden="true" />
                    <span>Arquivadas ({stats.arquivadas})</span>
                  </button>

                  {userCanArchive && stats.concluidas > 0 && statusFilter !== 'arquivada' && (
                    confirmBulkArchive ? (
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-status-warning-border bg-status-warning-bg px-2 py-1">
                        <span className="text-[11px] font-bold text-status-warning-strong">
                          Arquivar {stats.concluidas}{' '}
                          {stats.concluidas === 1 ? 'concluída' : 'concluídas'}?
                        </span>
                        <button
                          type="button"
                          disabled={archivingBulk}
                          onClick={handleBulkArchiveCompleted}
                          className="min-h-[28px] px-2.5 py-0.5 rounded-md bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {archivingBulk ? 'Arquivando...' : 'Confirmar'}
                        </button>
                        <button
                          type="button"
                          disabled={archivingBulk}
                          onClick={() => setConfirmBulkArchive(false)}
                          className="min-h-[28px] px-2 py-0.5 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmBulkArchive(true)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[32px] px-3 py-1 rounded-lg border border-status-success-border bg-status-success-bg hover:bg-status-success-bg/80 text-status-success text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Archive size={13} aria-hidden="true" />
                        <span>Arquivar concluídas ({stats.concluidas})</span>
                      </button>
                    )
                  )}
                </>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 min-h-[40px] sm:min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold text-status-danger hover:bg-status-danger-bg transition-colors cursor-pointer"
                >
                  <X size={13} aria-hidden="true" />
                  <span>Limpar filtros</span>
                </button>
              )}
            </div>

            <span aria-live="polite" className="text-xs text-slate-600 tabular-nums">
              Exibindo <strong>{filteredRecords.length}</strong> de{' '}
              <strong>{scopeForCurrentView.length}</strong>{' '}
              {scopeForCurrentView.length === 1 ? 'tarefa' : 'tarefas'}
              {statusFilter === 'arquivada'
                ? ' arquivada(s)'
                : !userIsDirector && statusFilter === 'concluida'
                  ? ' entregue(s)'
                  : ''}
            </span>
          </div>
        </div>

        {/* Tabela Interativa Estilo Planilha */}
        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="py-16 flex flex-col items-center justify-center gap-3 text-slate-600"
          >
            <Loader2 size={28} className="animate-spin text-brand-dark" aria-hidden="true" />
            <span className="text-sm font-medium">Carregando registros do {config.sigla}...</span>
          </div>
        ) : loadError ? (
          <div role="alert" className="py-16 px-6 text-center flex flex-col items-center gap-2.5">
            <AlertCircle size={32} className="text-status-danger-solid" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">
              Erro ao carregar registros do {config.sigla}
            </h3>
            <p className="text-xs text-slate-600 max-w-md">{loadError}</p>
            <button
              type="button"
              onClick={loadActivities}
              className="mt-2 inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Tentar novamente</span>
            </button>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-16 px-6 text-center">
            {activeScopedRecords.length === 0 && !userIsDirector && statusFilter !== 'concluida' ? (
              <CheckCircle2 size={38} className="mx-auto text-status-success-solid" aria-hidden="true" />
            ) : statusFilter === 'arquivada' && stats.arquivadas === 0 ? (
              <Archive size={36} className="mx-auto text-slate-400" aria-hidden="true" />
            ) : (
              <ClipboardList size={36} className="mx-auto text-slate-400" aria-hidden="true" />
            )}
            <h3 className="mt-3 text-sm font-bold text-slate-800">
              {!userIsDirector && statusFilter === 'concluida' && stats.concluidas === 0
                ? 'Nenhuma tarefa entregue ainda'
                : activeScopedRecords.length === 0 && statusFilter !== 'arquivada'
                  ? userIsDirector
                    ? scopedRecords.length === 0
                      ? 'Nenhuma tarefa registrada neste departamento'
                      : 'Todas as tarefas foram arquivadas'
                    : 'Tudo em dia! Você não possui tarefas abertas no momento.'
                  : statusFilter === 'arquivada' && stats.arquivadas === 0
                    ? 'Nenhuma tarefa arquivada até o momento'
                    : 'Nenhuma tarefa corresponde aos filtros aplicados'}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              {!userIsDirector && statusFilter === 'concluida' && stats.concluidas === 0
                ? 'Quando você finalizar e entregar uma tarefa, ela ficará listada aqui para consulta.'
                : activeScopedRecords.length === 0 && statusFilter !== 'arquivada'
                  ? userCanCreate
                    ? scopedRecords.length === 0
                      ? 'Clique em "Nova Tarefa" para criar e direcionar demandas ao setor.'
                      : 'Clique em "Arquivadas" para consultar o histórico ou crie uma nova tarefa.'
                    : 'Quando a Diretoria atribuir novas tarefas para você, elas aparecerão aqui.'
                  : statusFilter === 'arquivada' && stats.arquivadas === 0
                    ? 'Quando você arquivar tarefas finalizadas, elas ficarão armazenadas aqui para consulta.'
                    : 'Ajuste a busca ou limpe os filtros para visualizar todas as tarefas.'}
            </p>
          </div>
        ) : (
          <div>
            {/* Visualização em Cartões Empilhados para Mobile (< md) */}
            <ul className="md:hidden divide-y divide-slate-200" aria-label="Lista de tarefas">
              {paginatedRecords.map((row) => {
                const statusMeta = ACTIVITY_STATUS_META[row.status];
                const canDelete = canDeleteActivity(user, row);
                const canEdit = canEditActivity(user, row);
                const rowLocked = !userCanReopen && isActivityClosed(row.status);

                return (
                  <li key={row.id} className="cv-auto-card p-4 space-y-3 bg-white">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 leading-snug break-words">
                          {row.atividade}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5 break-words">{row.funcionarioNome}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
                          {formatDateBr(row.data)}
                        </span>
                        {row.dataEntrega && (
                          <span className="font-mono text-[11px] font-bold text-status-success bg-status-success-bg border border-status-success-border px-2 py-0.5 rounded-md tabular-nums">
                            Entregue: {formatDateBr(row.dataEntrega)}
                          </span>
                        )}
                      </div>
                    </div>

                    {(row.origem || row.numero || row.inscricao) && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {row.origem && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-semibold text-slate-700 break-all">
                            {row.origem}
                          </span>
                        )}
                        {row.numero && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 font-mono text-slate-800 tabular-nums break-all">
                            {row.numero}
                          </span>
                        )}
                        {row.inscricao && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 font-mono font-semibold text-brand-dark tabular-nums break-all">
                            {row.inscricao}
                          </span>
                        )}
                      </div>
                    )}

                    {(row.descricao || row.observacoes) && (
                      <div className="text-xs space-y-1 break-words">
                        {row.descricao && <p className="text-slate-700">{row.descricao}</p>}
                        {row.observacoes && (
                          <p className="text-[11px] text-slate-600 italic">
                            Obs.: {row.observacoes}
                          </p>
                        )}
                      </div>
                    )}

                    {config.extraColumns.some((col) => row.customFields?.[col.key]) && (
                      <dl className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                        {config.extraColumns.map((col) => {
                          const val = row.customFields?.[col.key];
                          if (!val) return null;
                          return (
                            <div key={col.key} className="min-w-0">
                              <dt className="text-slate-500 font-semibold truncate">{col.label}</dt>
                              <dd
                                className={`text-slate-800 font-medium truncate ${
                                  col.mono ? 'font-mono tabular-nums' : ''
                                }`}
                              >
                                {val}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    )}

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                      {rowLocked ? (
                        <span
                          title="Tarefa finalizada — somente diretores podem alterar"
                          className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-full border text-xs font-bold ${statusMeta.bgClass} ${statusMeta.textClass}`}
                        >
                          <Lock size={12} aria-hidden="true" />
                          <span>{statusMeta.label}</span>
                        </span>
                      ) : (
                        <select
                          aria-label={`Alterar status da tarefa ${row.atividade}`}
                          disabled={Boolean(updatingStatusIds[row.id])}
                          value={row.status}
                          onChange={(e) =>
                            handleInlineStatusChange(row, e.target.value as ActivityStatus)
                          }
                          className={`min-h-[40px] px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer disabled:opacity-60 ${statusMeta.bgClass} ${statusMeta.textClass}`}
                        >
                          <option value="pendente">Pendente</option>
                          <option value="em_andamento">Em andamento</option>
                          <option value="concluida">Finalizada</option>
                          {userCanReopen && <option value="arquivada">Arquivada</option>}
                        </select>
                      )}

                      {pendingDeleteId === row.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === row.id}
                            onClick={() => handleConfirmDelete(row.id)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-status-danger-solid hover:bg-status-danger-solid-hover disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                          >
                            {deletingId === row.id ? 'Removendo...' : 'Confirmar'}
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === row.id}
                            onClick={() => setPendingDeleteId(null)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {userCanArchive &&
                            (row.status === 'concluida' || row.status === 'arquivada') && (
                              <button
                                type="button"
                                disabled={Boolean(updatingStatusIds[row.id])}
                                onClick={() => handleToggleArchiveRecord(row)}
                                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-60 text-xs font-semibold text-slate-700 cursor-pointer"
                              >
                                {row.status === 'arquivada' ? (
                                  <>
                                    <ArchiveRestore size={14} aria-hidden="true" />
                                    <span>Desarquivar</span>
                                  </>
                                ) : (
                                  <>
                                    <Archive size={14} aria-hidden="true" />
                                    <span>Arquivar</span>
                                  </>
                                )}
                              </button>
                            )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-blue-50 text-xs font-semibold text-slate-700 hover:text-brand-dark cursor-pointer"
                            >
                              <Pencil size={14} aria-hidden="true" />
                              <span>{userIsDirector ? 'Editar' : 'Atualizar'}</span>
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(row.id)}
                              aria-label={`Excluir tarefa ${row.atividade}`}
                              className="min-w-[40px] min-h-[40px] rounded-lg border border-slate-200 bg-white hover:bg-status-danger-bg text-slate-600 hover:text-status-danger inline-flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Tabela Densa para Tablet/Desktop (md+) */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-brand-dark text-white text-[11px] font-bold uppercase tracking-wider">
                  {(
                    [
                      ['data', 'Data'],
                      ...(userIsDirector ? ([['dataEntrega', 'Entrega']] as [SortField, string][]) : []),
                      ['atividade', 'Tarefa'],
                      ['origem', 'Origem'],
                      ['numero', 'Número'],
                      ['inscricao', 'Inscrição'],
                      ...(userIsDirector ? ([['funcionarioNome', 'Servidor']] as [SortField, string][]) : []),
                      ['status', 'Status'],
                    ] as [SortField, string][]
                  ).map(([field, label]) => {
                    const ariaSort: 'ascending' | 'descending' | 'none' =
                      sortField === field
                        ? sortDir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none';
                    return (
                      <th
                        key={field}
                        scope="col"
                        aria-sort={ariaSort}
                        className="px-3.5 py-2 whitespace-nowrap"
                      >
                        <button
                          type="button"
                          onClick={() => toggleSort(field)}
                          className="inline-flex items-center gap-1 min-h-[28px] py-1 hover:text-brand-sky transition-colors cursor-pointer"
                        >
                          <span>{label}</span>
                          <ArrowUpDown
                            size={12}
                            className={sortField === field ? 'text-brand-sky' : 'opacity-60'}
                            aria-hidden="true"
                          />
                        </button>
                      </th>
                    );
                  })}
                  <th scope="col" className="px-3.5 py-3 whitespace-nowrap">
                    Descrição / Obs.
                  </th>
                  {config.extraColumns.map((col) => (
                    <th key={col.key} scope="col" className="px-3.5 py-3 whitespace-nowrap">
                      {col.label}
                    </th>
                  ))}
                  <th scope="col" className="px-3.5 py-3 text-right whitespace-nowrap">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {paginatedRecords.map((row, idx) => {
                  const statusMeta = ACTIVITY_STATUS_META[row.status];
                  const canDelete = canDeleteActivity(user, row);
                  const canEdit = canEditActivity(user, row);
                  const rowLocked = !userCanReopen && isActivityClosed(row.status);

                  return (
                    <tr
                      key={row.id}
                      className={`hover:bg-blue-50/45 transition-colors ${
                        idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'
                      }`}
                    >
                      <td className="px-3.5 py-3 font-mono font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                        {formatDateBr(row.data)}
                      </td>

                      {userIsDirector && (
                        <td className="px-3.5 py-3 font-mono whitespace-nowrap tabular-nums">
                          {row.dataEntrega ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-status-success-bg border border-status-success-border text-status-success text-[11px] font-bold">
                              <CheckCircle2 size={11} aria-hidden="true" />
                              {formatDateBr(row.dataEntrega)}
                            </span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                      )}

                      <td className="px-3.5 py-3 font-bold text-slate-900 min-w-[200px] max-w-[320px] break-words">
                        {row.atividade}
                      </td>

                      <td className="px-3.5 py-3 text-slate-700 whitespace-nowrap max-w-[180px]">
                        {row.origem ? (
                          <span
                            title={row.origem}
                            className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 max-w-full truncate"
                          >
                            {row.origem}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      <td
                        className="px-3.5 py-3 font-mono text-slate-800 whitespace-nowrap tabular-nums max-w-[180px] truncate"
                        title={row.numero || undefined}
                      >
                        {row.numero || <span className="text-slate-500">—</span>}
                      </td>

                      <td
                        className="px-3.5 py-3 font-mono text-brand-dark font-semibold whitespace-nowrap tabular-nums max-w-[180px] truncate"
                        title={row.inscricao || undefined}
                      >
                        {row.inscricao || <span className="text-slate-500 font-normal">—</span>}
                      </td>

                      {userIsDirector && (
                        <td
                          className="px-3.5 py-3 text-slate-800 font-medium whitespace-nowrap max-w-[200px] truncate"
                          title={row.funcionarioNome || undefined}
                        >
                          {row.funcionarioNome}
                        </td>
                      )}

                      {/* Edição rápida de status direto na célula */}
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        {rowLocked ? (
                          <span
                            title="Tarefa finalizada — somente diretores podem alterar"
                            className={`inline-flex items-center gap-1.5 min-h-[30px] px-2.5 py-1 rounded-full border text-[11px] font-bold ${statusMeta.bgClass} ${statusMeta.textClass}`}
                          >
                            <Lock size={11} aria-hidden="true" />
                            <span>{statusMeta.label}</span>
                          </span>
                        ) : (
                          <select
                            aria-label={`Alterar status da tarefa ${row.atividade}`}
                            disabled={Boolean(updatingStatusIds[row.id])}
                            value={row.status}
                            onChange={(e) =>
                              handleInlineStatusChange(row, e.target.value as ActivityStatus)
                            }
                            className={`min-h-[30px] px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer disabled:opacity-60 ${statusMeta.bgClass} ${statusMeta.textClass}`}
                          >
                            <option value="pendente">Pendente</option>
                            <option value="em_andamento">Em andamento</option>
                            <option value="concluida">Finalizada</option>
                            {userCanReopen && <option value="arquivada">Arquivada</option>}
                          </select>
                        )}
                      </td>

                      <td className="px-3.5 py-3 text-slate-600 max-w-[280px]">
                        {row.descricao && (
                          <p className="text-slate-800 line-clamp-2" title={row.descricao}>
                            {row.descricao}
                          </p>
                        )}
                        {row.observacoes && (
                          <p
                            className="text-[11px] text-slate-600 mt-0.5 line-clamp-1 italic"
                            title={row.observacoes}
                          >
                            Obs.: {row.observacoes}
                          </p>
                        )}
                        {!row.descricao && !row.observacoes && (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      {config.extraColumns.map((col) => (
                        <td
                          key={col.key}
                          className={`px-3.5 py-3 text-slate-700 whitespace-nowrap ${
                            col.mono ? 'font-mono tabular-nums' : ''
                          }`}
                        >
                          {row.customFields?.[col.key] || <span className="text-slate-500">—</span>}
                        </td>
                      ))}

                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        {pendingDeleteId === row.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingId === row.id}
                              onClick={() => handleConfirmDelete(row.id)}
                              className="min-h-[28px] px-2.5 py-1 rounded-md bg-status-danger-solid hover:bg-status-danger-solid-hover disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {deletingId === row.id ? 'Removendo...' : 'Confirmar'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === row.id}
                              onClick={() => setPendingDeleteId(null)}
                              className="min-h-[28px] px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            {userCanArchive &&
                              (row.status === 'concluida' || row.status === 'arquivada') && (
                                <button
                                  type="button"
                                  disabled={Boolean(updatingStatusIds[row.id])}
                                  onClick={() => handleToggleArchiveRecord(row)}
                                  aria-label={
                                    row.status === 'arquivada'
                                      ? `Desarquivar tarefa ${row.atividade}`
                                      : `Arquivar tarefa ${row.atividade}`
                                  }
                                  title={
                                    row.status === 'arquivada'
                                      ? 'Restaurar para Finalizadas'
                                      : 'Arquivar tarefa concluída'
                                  }
                                  className="touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-60 transition-colors cursor-pointer"
                                >
                                  {row.status === 'arquivada' ? (
                                    <ArchiveRestore size={15} aria-hidden="true" />
                                  ) : (
                                    <Archive size={15} aria-hidden="true" />
                                  )}
                                </button>
                              )}
                            {canEdit ? (
                              <button
                                type="button"
                                onClick={() => openEditModal(row)}
                                aria-label={`Editar tarefa ${row.atividade}`}
                                className="touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-brand-dark hover:bg-blue-50 transition-colors cursor-pointer"
                                title={userIsDirector ? 'Editar tarefa' : 'Atualizar status, data de entrega e observações'}
                              >
                                <Pencil size={15} aria-hidden="true" />
                              </button>
                            ) : (
                              <span
                                title="Tarefa finalizada"
                                className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center text-slate-500"
                              >
                                <Lock size={14} aria-hidden="true" />
                              </span>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(row.id)}
                                aria-label={`Excluir tarefa ${row.atividade}`}
                                className="touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-status-danger hover:bg-status-danger-bg transition-colors cursor-pointer"
                                title="Excluir tarefa"
                              >
                                <Trash2 size={15} aria-hidden="true" />
                              </button>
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

            {/* Barra de Paginação */}
            <div
              data-print-hide="true"
              className="bg-slate-50 border-t border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-slate-700"
            >
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  aria-label="Página anterior"
                  className="touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center bg-white border border-slate-300 rounded-md shadow-2xs hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                  .map((p, i, arr) => (
                    <React.Fragment key={p}>
                      {i > 0 && arr[i - 1] !== p - 1 && (
                        <span className="px-1.5 text-slate-500">...</span>
                      )}
                      <button
                        type="button"
                        onClick={() => setCurrentPage(p)}
                        aria-label={`Ir para página ${p}`}
                        aria-current={safePage === p ? 'page' : undefined}
                        className={`touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] px-2 border rounded-md shadow-2xs tabular-nums cursor-pointer ${
                          safePage === p
                            ? 'bg-brand-dark text-white border-brand-dark'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {p}
                      </button>
                    </React.Fragment>
                  ))}

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Próxima página"
                  className="touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center bg-white border border-slate-300 rounded-md shadow-2xs hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="sheet-page-size" className="text-slate-600">
                    Exibir
                  </label>
                  <select
                    id="sheet-page-size"
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="min-h-[40px] sm:min-h-[32px] bg-white border border-slate-300 rounded-md px-2 py-1 text-slate-800 cursor-pointer"
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                  <span className="text-slate-600">por página</span>
                </div>
                <div className="h-4 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />
                <span className="tabular-nums text-slate-600">
                  Página <strong className="text-slate-900">{safePage}</strong> de{' '}
                  <strong className="text-slate-900">{totalPages}</strong>
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Modal Enxuto de Entrega / Finalização Rápida */}
      <Modal
        open={Boolean(deliveryTarget)}
        onClose={() => setDeliveryTarget(null)}
        closeDisabled={saving}
        closeLabel="Fechar modal de entrega"
        maxWidthClass="max-w-lg"
        title={`Finalizar e Entregar Tarefa (${config.sigla})`}
        icon={
          <div className="w-9 h-9 rounded-xl bg-status-success-bg border border-status-success-border text-status-success flex items-center justify-center">
            <CheckCircle2 size={18} aria-hidden="true" />
          </div>
        }
        onSubmit={handleConfirmDelivery}
        footer={
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => setDeliveryTarget(null)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !deliveryDate}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-status-success-solid hover:bg-status-success disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {saving ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 size={15} aria-hidden="true" />
              )}
              <span>Confirmar Entrega</span>
            </button>
          </>
        }
      >
        {deliveryTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
              <p className="text-xs font-bold text-slate-900 leading-snug">
                {deliveryTarget.atividade}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                <span>Abertura: <strong className="font-mono">{formatDateBr(deliveryTarget.data)}</strong></span>
                {deliveryTarget.numero && (
                  <span>Protocolo: <strong className="font-mono text-slate-800">{deliveryTarget.numero}</strong></span>
                )}
                {deliveryTarget.inscricao && (
                  <span>Inscrição: <strong className="font-mono text-brand-dark">{deliveryTarget.inscricao}</strong></span>
                )}
              </div>
              {deliveryTarget.descricao && (
                <p className="text-xs text-slate-700 pt-1 border-t border-slate-200/80">
                  {deliveryTarget.descricao}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="del-data-entrega"
                className="block text-xs font-bold uppercase tracking-wider text-status-success mb-1"
              >
                Data de Entrega *
              </label>
              <input
                id="del-data-entrega"
                type="date"
                required
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-status-success-border bg-status-success-bg/45 text-base sm:text-sm font-mono font-semibold text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="del-obs"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Observações da Entrega
              </label>
              <textarea
                id="del-obs"
                rows={3}
                placeholder="Descreva o parecer final, encaminhamento ou observação (opcional)"
                value={deliveryObs}
                onChange={(e) => setDeliveryObs(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm placeholder:text-slate-500"
              />
            </div>

            {!userIsDirector && (
              <p className="rounded-lg bg-status-success-bg border border-status-success-border px-3 py-2 text-xs text-status-success">
                Ao confirmar, esta tarefa sairá da fila aberta e ficará disponível para conferência
                em <strong>Entregues por mim</strong>.
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Modal de Edição / Atualização de Tarefa */}
      <Modal
        open={Boolean(editingRecord && editDraft)}
        onClose={() => {
          setEditingRecord(null);
          setEditDraft(null);
        }}
        closeDisabled={saving}
        closeLabel="Fechar modal de edição"
        maxWidthClass="max-w-2xl"
        title={`${userIsDirector ? 'Editar Tarefa' : 'Atualizar Tarefa'} (${config.sigla})`}
        onSubmit={handleSaveEdit}
        footer={
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setEditingRecord(null);
                setEditDraft(null);
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || (editDraft?.status === 'concluida' && !editDraft?.dataEntrega)}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl disabled:opacity-60 text-white text-xs font-bold cursor-pointer ${
                editDraft?.status === 'concluida'
                  ? 'bg-status-success-solid hover:bg-status-success'
                  : 'bg-brand-dark hover:bg-brand-darker'
              }`}
            >
              {saving ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : editDraft?.status === 'concluida' ? (
                <CheckCircle2 size={15} aria-hidden="true" />
              ) : (
                <Check size={15} aria-hidden="true" />
              )}
              <span>
                {editDraft?.status === 'concluida' ? 'Finalizar e Salvar' : 'Salvar Alterações'}
              </span>
            </button>
          </>
        }
      >
        {editDraft && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="ed-data"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Data *
              </label>
              <input
                id="ed-data"
                type="date"
                required
                disabled={!userIsDirector}
                value={editDraft.data}
                onChange={(e) => setEditDraft((p) => (p ? { ...p, data: e.target.value } : p))}
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed text-base sm:text-sm font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="ed-status"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Status *
              </label>
              <select
                id="ed-status"
                value={editDraft.status}
                onChange={(e) => {
                  const nextStatus = e.target.value as ActivityStatus;
                  setEditDraft((p) =>
                    p
                      ? {
                          ...p,
                          status: nextStatus,
                          dataEntrega:
                            nextStatus === 'concluida'
                              ? p.dataEntrega || todayIso()
                              : userIsDirector &&
                                  (nextStatus === 'pendente' || nextStatus === 'em_andamento')
                                ? ''
                                : p.dataEntrega,
                        }
                      : p
                  );
                }}
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm font-semibold"
              >
                <option value="pendente">Pendente</option>
                <option value="em_andamento">Em andamento</option>
                <option value="concluida">Finalizada</option>
                {userCanReopen && <option value="arquivada">Arquivada</option>}
              </select>
            </div>

            {(!userIsDirector || editDraft.status === 'concluida') && (
              <div className="sm:col-span-2">
                <label
                  htmlFor="ed-data-entrega"
                  className={`block text-xs font-bold uppercase tracking-wider mb-1 ${
                    editDraft.status === 'concluida' ? 'text-status-success' : 'text-slate-700'
                  }`}
                >
                  Data de Entrega {editDraft.status === 'concluida' ? '*' : ''}
                </label>
                <input
                  id="ed-data-entrega"
                  type="date"
                  required={editDraft.status === 'concluida'}
                  value={editDraft.dataEntrega || ''}
                  onChange={(e) =>
                    setEditDraft((p) => (p ? { ...p, dataEntrega: e.target.value } : p))
                  }
                  className={`w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border text-base sm:text-sm font-mono font-semibold text-slate-900 ${
                    editDraft.status === 'concluida'
                      ? 'border-status-success-border bg-status-success-bg/45'
                      : 'border-slate-300 bg-white'
                  }`}
                />
                {!userIsDirector && editDraft.status === 'concluida' && (
                  <p className="mt-1.5 rounded-lg bg-status-success-bg border border-status-success-border px-3 py-1.5 text-xs text-status-success">
                    Ao salvar como <strong>Finalizada</strong>, a tarefa será entregue com a data
                    informada e sairá da sua lista.
                  </p>
                )}
              </div>
            )}

            <div className="sm:col-span-2">
              <label
                htmlFor="ed-atividade"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Atividade / Demanda *
              </label>
              <input
                id="ed-atividade"
                type="text"
                list={activityDatalistId}
                required
                disabled={!userIsDirector}
                value={editDraft.atividade}
                onChange={(e) =>
                  setEditDraft((p) => (p ? { ...p, atividade: e.target.value } : p))
                }
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed text-base sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="ed-origem"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Origem
              </label>
              <input
                id="ed-origem"
                type="text"
                list={origemDatalistId}
                disabled={!userIsDirector}
                value={editDraft.origem}
                onChange={(e) =>
                  setEditDraft((p) => (p ? { ...p, origem: e.target.value } : p))
                }
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed text-base sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="ed-numero"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Número / Protocolo
              </label>
              <input
                id="ed-numero"
                type="text"
                disabled={!userIsDirector}
                value={editDraft.numero}
                onChange={(e) =>
                  setEditDraft((p) => (p ? { ...p, numero: e.target.value } : p))
                }
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed text-base sm:text-sm font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="ed-inscricao"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Inscrição Cadastral
              </label>
              <input
                id="ed-inscricao"
                type="text"
                disabled={!userIsDirector}
                value={editDraft.inscricao}
                onChange={(e) =>
                  setEditDraft((p) => (p ? { ...p, inscricao: e.target.value } : p))
                }
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed text-base sm:text-sm font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="ed-funcionario"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Servidor Responsável *
              </label>
              {userIsDirector && departmentUsers.length > 0 ? (
                <select
                  id="ed-funcionario"
                  required
                  value={editDraft.funcionarioId}
                  onChange={(e) => {
                    const chosen = departmentUsers.find((u) => u.uid === e.target.value);
                    setEditDraft((p) =>
                      p
                        ? {
                            ...p,
                            funcionarioId: chosen?.uid || e.target.value,
                            funcionarioNome: chosen?.nome || p.funcionarioNome,
                          }
                        : p
                    );
                  }}
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm font-semibold"
                >
                  {!departmentUsers.some((u) => u.uid === editDraft.funcionarioId) && (
                    <option value={editDraft.funcionarioId}>{editDraft.funcionarioNome}</option>
                  )}
                  {departmentUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.nome}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="ed-funcionario"
                  type="text"
                  required
                  disabled={!userIsDirector}
                  value={editDraft.funcionarioNome}
                  onChange={(e) =>
                    setEditDraft((p) => (p ? { ...p, funcionarioNome: e.target.value } : p))
                  }
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed text-base sm:text-sm"
                />
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="ed-descricao"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Descrição
              </label>
              <textarea
                id="ed-descricao"
                rows={3}
                disabled={!userIsDirector}
                value={editDraft.descricao}
                onChange={(e) =>
                  setEditDraft((p) => (p ? { ...p, descricao: e.target.value } : p))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed text-base sm:text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="ed-obs"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Observações
              </label>
              <textarea
                id="ed-obs"
                rows={2}
                value={editDraft.observacoes}
                onChange={(e) =>
                  setEditDraft((p) => (p ? { ...p, observacoes: e.target.value } : p))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm"
              />
            </div>

            {config.extraColumns.map((col) => (
              <div key={col.key}>
                <label
                  htmlFor={`ed-extra-${col.key}`}
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  {col.label}
                </label>
                {col.type === 'select' && col.options ? (
                  <select
                    id={`ed-extra-${col.key}`}
                    disabled={!userIsDirector}
                    value={editDraft.customFields?.[col.key] || ''}
                    onChange={(e) =>
                      setEditDraft((p) =>
                        p
                          ? {
                              ...p,
                              customFields: {
                                ...(p.customFields || {}),
                                [col.key]: e.target.value,
                              },
                            }
                          : p
                      )
                    }
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed text-base sm:text-sm font-medium"
                  >
                    <option value="">Selecionar...</option>
                    {col.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`ed-extra-${col.key}`}
                    type={col.type === 'number' ? 'number' : col.type === 'date' ? 'date' : 'text'}
                    disabled={!userIsDirector}
                    placeholder={col.placeholder}
                    value={editDraft.customFields?.[col.key] || ''}
                    onChange={(e) =>
                      setEditDraft((p) =>
                        p
                          ? {
                              ...p,
                              customFields: {
                                ...(p.customFields || {}),
                                [col.key]: e.target.value,
                              },
                            }
                          : p
                      )
                    }
                    className={`w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed text-base sm:text-sm placeholder:text-slate-500 ${
                      col.mono ? 'font-mono' : ''
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
      {/* Modal de Importação de Excel / CSV */}
      {showImportModal && user && (
        <ImportActivitiesModal
          config={config}
          currentUser={{ uid: user.uid, nome: user.nome }}
          departmentUsers={departmentUsers}
          onClose={() => setShowImportModal(false)}
          onImportConfirm={handleBulkImport}
        />
      )}
    </div>
  );
};
