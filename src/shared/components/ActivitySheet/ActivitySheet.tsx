import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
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
import {
  canCreateActivity,
  canDeleteActivity,
  canDeliverActivity,
  canEditActivity,
  canReopenActivity,
  isActivityAssignedToUser,
  isActivityClosed,
  isDirector,
} from '../../../core/auth/rbac';
import { portalBackend } from '../../../core/repositories';
import {
  ACTIVITY_STATUS_META,
  type ActivityInput,
  type ActivityRecord,
  type ActivityStatus,
  type DepartmentModuleConfig,
  type UserProfile,
} from '../../../core/types';
import { exportActivitiesToCsv, exportActivitiesToXlsx } from '../../utils/exportActivities';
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
  return new Date().toISOString().slice(0, 10);
}

function formatDateBr(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const ActivitySheet: React.FC<ActivitySheetProps> = ({ config }) => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const userIsDirector = isDirector(user);
  const userCanCreate = canCreateActivity(user);
  const userCanReopen = canReopenActivity(user);

  const [records, setRecords] = useState<ActivityRecord[]>([]);
  const [departmentUsers, setDepartmentUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [updatingStatusIds, setUpdatingStatusIds] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearch = useDeferredValue(searchTerm);
  const [statusFilter, setStatusFilter] = useState<ActivityStatus | 'all'>('all');
  const [servidorFilter, setServidorFilter] = useState<string>('all');
  const [onlyMine, setOnlyMine] = useState(() => searchParams.get('mine') === '1');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Ordenação e Paginação
  const [sortField, setSortField] = useState<SortField>('data');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  // Linha rápida inline no topo da planilha
  const [showQuickAdd, setShowQuickAdd] = useState(false);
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

  // Modal de entrega (finalização), edição detalhada e importação
  const [deliverTarget, setDeliverTarget] = useState<ActivityRecord | null>(null);
  const [deliverDate, setDeliverDate] = useState(todayIso);
  const [deliverNotes, setDeliverNotes] = useState('');
  const [delivering, setDelivering] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ActivityRecord | null>(null);
  const [editDraft, setEditDraft] = useState<ActivityInput | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);

  const loadActivities = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const list = await portalBackend.activities.listByDepartment(config.id);
      setRecords(list);
    } catch (err) {
      console.error('Erro ao carregar atividades:', err);
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os registros de atividades.'
      );
    } finally {
      setLoading(false);
    }
  }, [config.id]);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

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

  // Ativa "Minhas atividades" automaticamente ao abrir via notificação (?mine=1)
  useEffect(() => {
    if (searchParams.get('mine') === '1') {
      setOnlyMine(true);
    }
  }, [searchParams]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setQuickForm((prev) => ({
      ...prev,
      departmentId: config.id,
      funcionarioId: user?.uid || '',
      funcionarioNome: user?.nome || '',
    }));
  }, [config.id, user?.uid, user?.nome]);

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
  // - Diretor enxerga todas as tarefas do departamento (abertas, finalizadas com data de entrega e arquivadas)
  // - Servidor enxerga apenas sua fila de tarefas abertas (ao finalizar/entregar, ela sai da lista)
  const scopedRecords = useMemo(() => {
    if (userIsDirector) return records;
    return records.filter((row) => isActivityAssignedToUser(user, row) && !isActivityClosed(row.status));
  }, [records, userIsDirector, user]);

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
        if (statusFilter !== 'all' && row.status !== statusFilter) return false;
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

  useEffect(() => {
    setCurrentPage(1);
  }, [deferredSearch, statusFilter, servidorFilter, onlyMine, dateFrom, dateTo, sortField, sortDir, pageSize]);

  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, safePage, pageSize]);

  const stats = useMemo(() => {
    const total = scopedRecords.length;
    const pendentes = scopedRecords.filter((r) => r.status === 'pendente').length;
    const emAndamento = scopedRecords.filter((r) => r.status === 'em_andamento').length;
    const concluidas = scopedRecords.filter((r) => r.status === 'concluida').length;
    return { total, pendentes, emAndamento, concluidas };
  }, [scopedRecords]);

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
    if (!user || !userCanCreate || !quickForm.atividade.trim()) return;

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
      setSaving(false);
    }
  };

  const openDeliverModal = (record: ActivityRecord) => {
    if (!canDeliverActivity(user, record)) {
      showToast('error', 'Você não tem permissão para finalizar esta tarefa.');
      return;
    }
    setDeliverTarget(record);
    setDeliverDate(todayIso());
    setDeliverNotes(record.observacoes || '');
  };

  const handleConfirmDeliver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliverTarget || !user || !deliverDate || delivering) return;

    setDelivering(true);
    try {
      const updated = await portalBackend.activities.update(deliverTarget.id, {
        status: 'concluida',
        dataEntrega: deliverDate,
        entreguePor: user.uid,
        observacoes: deliverNotes.trim(),
      });
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      const deliveredDateLabel = formatDateBr(deliverDate);
      setDeliverTarget(null);
      showToast(
        'success',
        userIsDirector
          ? `Tarefa marcada como finalizada com entrega em ${deliveredDateLabel}.`
          : `Tarefa entregue e finalizada em ${deliveredDateLabel}. Ela saiu da sua lista de tarefas.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao entregar tarefa.');
    } finally {
      setDelivering(false);
    }
  };

  const handleInlineStatusChange = async (record: ActivityRecord, nextStatus: ActivityStatus) => {
    if (record.status === nextStatus || updatingStatusIds[record.id]) return;

    // Ao selecionar "Finalizada" no dropdown, abre o modal para registrar a Data de Entrega
    if (nextStatus === 'concluida') {
      openDeliverModal(record);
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
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setUpdatingStatusIds((prev) => {
        const next = { ...prev };
        delete next[record.id];
        return next;
      });
    }
  };

  const openEditModal = (record: ActivityRecord) => {
    if (!canEditActivity(user, record)) {
      showToast('error', 'Esta tarefa já foi finalizada. Somente diretores podem alterá-la.');
      return;
    }
    setEditingRecord(record);
    setEditDraft({
      departmentId: record.departmentId,
      data: record.data,
      dataEntrega: record.dataEntrega || '',
      entreguePor: record.entreguePor || '',
      atividade: record.atividade,
      origem: record.origem,
      numero: record.numero,
      inscricao: record.inscricao,
      funcionarioId: record.funcionarioId,
      funcionarioNome: record.funcionarioNome,
      status: record.status,
      descricao: record.descricao,
      observacoes: record.observacoes,
      customFields: { ...(record.customFields || {}) },
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord || !editDraft || !editDraft.atividade.trim() || !user) return;
    if (!userCanReopen && (isActivityClosed(editingRecord.status) || editDraft.status === 'arquivada')) {
      showToast('error', 'Somente diretores podem reabrir ou arquivar tarefas.');
      return;
    }
    if (editDraft.status === 'concluida' && !editDraft.dataEntrega) {
      showToast('error', 'Informe a data de entrega para finalizar a tarefa.');
      return;
    }

    setSaving(true);
    try {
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
            // Servidores atualizam progresso, dados e podem entregar (finalizar) com data de entrega
            data: editDraft.data,
            status: editDraft.status,
            ...(isFinalizing ? { dataEntrega: normalizedDeliveryDate, entreguePor: user.uid } : {}),
            numero: editDraft.numero.trim(),
            inscricao: editDraft.inscricao.trim(),
            descricao: editDraft.descricao.trim(),
            observacoes: editDraft.observacoes.trim(),
            customFields: editDraft.customFields,
          };

      const updated = await portalBackend.activities.update(editingRecord.id, patch);
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setEditingRecord(null);
      setEditDraft(null);
      showToast(
        'success',
        isFinalizing && !userIsDirector
          ? `Tarefa entregue e finalizada em ${formatDateBr(normalizedDeliveryDate)}. Ela saiu da sua lista.`
          : 'Tarefa atualizada com sucesso.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar alterações.');
    } finally {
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
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-md hover:bg-black/5 cursor-pointer"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Faixa de Resumo Interativa (filtra rapidamente por status) */}
      <div
        className={`grid grid-cols-2 ${userIsDirector ? 'lg:grid-cols-4' : 'sm:grid-cols-3'} gap-2.5 sm:gap-3`}
        role="group"
        aria-label="Resumo e filtro rápido por status"
      >
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          aria-pressed={statusFilter === 'all'}
          className={`text-left rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            statusFilter === 'all'
              ? 'bg-blue-50/70 border-brand-primary/50 shadow-2xs'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-brand-dark flex items-center justify-center shrink-0">
              <ClipboardList size={16} aria-hidden="true" />
            </span>
            <span className="text-xs font-bold text-slate-700 truncate">
              {userIsDirector ? 'Total de Tarefas' : 'Tarefas Abertas'}
            </span>
          </div>
          <span className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums shrink-0">
            {stats.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'pendente' ? 'all' : 'pendente'))}
          aria-pressed={statusFilter === 'pendente'}
          className={`text-left rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            statusFilter === 'pendente'
              ? 'bg-amber-50 border-amber-400 shadow-2xs'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Filter size={16} aria-hidden="true" />
            </span>
            <span className="text-xs font-bold text-slate-700 truncate">Pendentes</span>
          </div>
          <span className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums shrink-0">
            {stats.pendentes}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'em_andamento' ? 'all' : 'em_andamento'))}
          aria-pressed={statusFilter === 'em_andamento'}
          className={`text-left rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            statusFilter === 'em_andamento'
              ? 'bg-sky-50 border-brand-primary/50 shadow-2xs'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 text-brand-primary flex items-center justify-center shrink-0">
              <Clock size={16} aria-hidden="true" />
            </span>
            <span className="text-xs font-bold text-slate-700 truncate">Em Andamento</span>
          </div>
          <span className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums shrink-0">
            {stats.emAndamento}
          </span>
        </button>

        {userIsDirector && (
          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'concluida' ? 'all' : 'concluida'))}
            aria-pressed={statusFilter === 'concluida'}
            className={`text-left rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
              statusFilter === 'concluida'
                ? 'bg-emerald-50 border-emerald-400 shadow-2xs'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 size={16} aria-hidden="true" />
              </span>
              <span className="text-xs font-bold text-slate-700 truncate">Finalizadas</span>
            </div>
            <span className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums shrink-0">
              {stats.concluidas}
            </span>
          </button>
        )}
      </div>

      {/* Painel do Gerenciador de Tarefas */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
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

            <button
              type="button"
              onClick={handleExportXlsx}
              disabled={filteredRecords.length === 0 || exportingXlsx}
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              {exportingXlsx ? (
                <Loader2 size={15} className="animate-spin text-emerald-700" aria-hidden="true" />
              ) : (
                <FileSpreadsheet size={15} className="text-emerald-700" aria-hidden="true" />
              )}
              <span>{exportingXlsx ? 'Exportando...' : 'Exportar Excel'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRecords.length === 0}
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Download size={15} className="text-brand-dark" aria-hidden="true" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        {/* Formulário de Adição Rápida Inline (exclusivo Diretores) */}
        {userCanCreate && showQuickAdd && (
          <form
            onSubmit={handleQuickCreate}
            className="bg-blue-50/55 border-b border-blue-200 px-4 sm:px-6 py-5 space-y-4"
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
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-medium text-slate-900"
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
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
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
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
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
                    className="block text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-1"
                  >
                    Data de Entrega *
                  </label>
                  <input
                    id="qa-data-entrega"
                    type="date"
                    required
                    value={quickForm.dataEntrega || todayIso()}
                    onChange={(e) => setQuickForm((p) => ({ ...p, dataEntrega: e.target.value }))}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs font-mono font-semibold text-slate-900"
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
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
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
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-medium text-slate-900"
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
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-medium text-slate-900"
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
                    value={quickForm.funcionarioId}
                    onChange={(e) => {
                      const chosen = departmentUsers.find((u) => u.uid === e.target.value);
                      setQuickForm((p) => ({
                        ...p,
                        funcionarioId: chosen?.uid || e.target.value,
                        funcionarioNome: chosen?.nome || p.funcionarioNome,
                      }));
                    }}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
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
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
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
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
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
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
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
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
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
                      className={`w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-500 ${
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
        )}

        {/* Barra de Filtros */}
        <div
          data-print-hide="true"
          className="px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col gap-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            {/* Busca Livre */}
            <div className="sm:col-span-2 lg:col-span-4 relative">
              <label htmlFor="sheet-search" className="sr-only">
                Buscar registros
              </label>
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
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

            {/* Filtro Status */}
            <div className={userIsDirector ? 'lg:col-span-2' : 'lg:col-span-3'}>
              <label htmlFor="sheet-status" className="sr-only">
                Filtrar por status
              </label>
              <select
                id="sheet-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ActivityStatus | 'all')}
                className="w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-base sm:text-xs font-semibold text-slate-700"
              >
                <option value="all">{userIsDirector ? 'Todos os status' : 'Todas em aberto'}</option>
                <option value="pendente">Pendente</option>
                <option value="em_andamento">Em andamento</option>
                {userIsDirector && <option value="concluida">Finalizada</option>}
                {userIsDirector && <option value="arquivada">Arquivada</option>}
              </select>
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
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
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
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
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

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              {userIsDirector && (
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
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 min-h-[40px] sm:min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <X size={13} aria-hidden="true" />
                  <span>Limpar filtros</span>
                </button>
              )}
            </div>

            <span className="text-xs text-slate-600 tabular-nums">
              Exibindo <strong>{filteredRecords.length}</strong> de{' '}
              <strong>{scopedRecords.length}</strong>{' '}
              {scopedRecords.length === 1 ? 'tarefa' : 'tarefas'}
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
            <AlertCircle size={32} className="text-rose-600" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">
              Erro ao carregar registros do {config.sigla}
            </h3>
            <p className="text-xs text-slate-600 max-w-md">{loadError}</p>
            <button
              type="button"
              onClick={loadActivities}
              className="mt-2 inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Tentar novamente</span>
            </button>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-16 px-6 text-center">
            {scopedRecords.length === 0 && !userIsDirector ? (
              <CheckCircle2 size={38} className="mx-auto text-emerald-600" aria-hidden="true" />
            ) : (
              <ClipboardList size={36} className="mx-auto text-slate-400" aria-hidden="true" />
            )}
            <h3 className="mt-3 text-sm font-bold text-slate-800">
              {scopedRecords.length === 0
                ? userIsDirector
                  ? 'Nenhuma tarefa registrada neste departamento'
                  : 'Tudo em dia! Você não possui tarefas abertas no momento.'
                : 'Nenhuma tarefa corresponde aos filtros aplicados'}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              {scopedRecords.length === 0
                ? userCanCreate
                  ? 'Clique em "Nova Tarefa" para criar e direcionar demandas ao setor.'
                  : 'Quando a Diretoria atribuir novas tarefas para você, elas aparecerão aqui.'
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
                const canDeliver = canDeliverActivity(user, row);
                const rowLocked = !userCanReopen && isActivityClosed(row.status);

                return (
                  <li key={row.id} className="p-4 space-y-3 bg-white">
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
                          <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md tabular-nums">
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
                            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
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
                          {canDeliver && (
                            <button
                              type="button"
                              onClick={() => openDeliverModal(row)}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-2xs cursor-pointer"
                            >
                              <CheckCircle2 size={14} aria-hidden="true" />
                              <span>Entregar</span>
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
                              className="min-w-[40px] min-h-[40px] rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-700 inline-flex items-center justify-center cursor-pointer"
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
                  const canDeliver = canDeliverActivity(user, row);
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
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                              <CheckCircle2 size={11} aria-hidden="true" />
                              {formatDateBr(row.dataEntrega)}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      )}

                      <td className="px-3.5 py-3 font-bold text-slate-900 min-w-[200px]">
                        {row.atividade}
                      </td>

                      <td className="px-3.5 py-3 text-slate-700 whitespace-nowrap">
                        {row.origem ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
                            {row.origem}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      <td className="px-3.5 py-3 font-mono text-slate-800 whitespace-nowrap tabular-nums">
                        {row.numero || <span className="text-slate-500">—</span>}
                      </td>

                      <td className="px-3.5 py-3 font-mono text-brand-dark font-semibold whitespace-nowrap tabular-nums">
                        {row.inscricao || <span className="text-slate-500 font-normal">—</span>}
                      </td>

                      {userIsDirector && (
                        <td className="px-3.5 py-3 text-slate-800 font-medium whitespace-nowrap">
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
                              className="min-h-[28px] px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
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
                            {canDeliver && (
                              <button
                                type="button"
                                onClick={() => openDeliverModal(row)}
                                className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold transition-colors cursor-pointer"
                                title="Entregar e finalizar tarefa com data de entrega"
                              >
                                <CheckCircle2 size={13} aria-hidden="true" />
                                <span>Entregar</span>
                              </button>
                            )}
                            {canEdit ? (
                              <button
                                type="button"
                                onClick={() => openEditModal(row)}
                                aria-label={`Editar tarefa ${row.atividade}`}
                                className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-brand-dark hover:bg-blue-50 transition-colors cursor-pointer"
                                title={userIsDirector ? 'Editar tarefa' : 'Atualizar dados e observações'}
                              >
                                <Pencil size={15} aria-hidden="true" />
                              </button>
                            ) : (
                              <span
                                title="Tarefa finalizada"
                                className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center text-slate-400"
                              >
                                <Lock size={14} aria-hidden="true" />
                              </span>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(row.id)}
                                aria-label={`Excluir tarefa ${row.atividade}`}
                                className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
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
                  className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center bg-white border border-slate-300 rounded-md shadow-2xs hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
                        className={`min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] px-2 border rounded-md shadow-2xs tabular-nums cursor-pointer ${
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
                  className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center bg-white border border-slate-300 rounded-md shadow-2xs hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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

      {/* Modal de Entrega / Finalização de Tarefa */}
      <Modal
        open={Boolean(deliverTarget)}
        onClose={() => setDeliverTarget(null)}
        closeDisabled={delivering}
        closeLabel="Fechar modal de entrega"
        maxWidthClass="max-w-md"
        title="Entregar e Finalizar Tarefa"
        subtitle={
          deliverTarget
            ? `Informe a data de entrega para finalizar esta tarefa (${config.sigla}).`
            : undefined
        }
        icon={
          <span className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 inline-flex items-center justify-center">
            <CheckCircle2 size={18} aria-hidden="true" />
          </span>
        }
        onSubmit={handleConfirmDeliver}
        footer={
          <>
            <button
              type="button"
              disabled={delivering}
              onClick={() => setDeliverTarget(null)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={delivering || !deliverDate}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {delivering ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 size={15} aria-hidden="true" />
              )}
              <span>Confirmar Entrega</span>
            </button>
          </>
        }
      >
        {deliverTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
              <p className="text-sm font-bold text-slate-900">{deliverTarget.atividade}</p>
              <p className="text-xs text-slate-600">
                Responsável: <strong className="text-slate-800">{deliverTarget.funcionarioNome}</strong>
                {deliverTarget.numero ? ` · Nº ${deliverTarget.numero}` : ''}
                {deliverTarget.inscricao ? ` · Insc. ${deliverTarget.inscricao}` : ''}
              </p>
            </div>

            <div>
              <label
                htmlFor="deliver-date"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Data de Entrega *
              </label>
              <input
                id="deliver-date"
                type="date"
                required
                value={deliverDate}
                onChange={(e) => setDeliverDate(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm font-mono font-semibold text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="deliver-notes"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Observações da Entrega (opcional)
              </label>
              <textarea
                id="deliver-notes"
                rows={3}
                maxLength={4000}
                placeholder="Ex.: Protocolo respondido no 1Doc, FAC gerada e conferida..."
                value={deliverNotes}
                onChange={(e) => setDeliverNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm placeholder:text-slate-500"
              />
            </div>

            {!userIsDirector && (
              <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                Ao confirmar a entrega, o status mudará para <strong>Finalizada</strong> com a data
                informada e esta tarefa sairá da sua lista.
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Modal de Edição Completa */}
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
              disabled={saving}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {saving ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
              <span>Salvar Alterações</span>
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
                value={editDraft.data}
                onChange={(e) => setEditDraft((p) => (p ? { ...p, data: e.target.value } : p))}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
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
                              : nextStatus === 'pendente' || nextStatus === 'em_andamento'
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

            {editDraft.status === 'concluida' && (
              <div className="sm:col-span-2">
                <label
                  htmlFor="ed-data-entrega"
                  className="block text-xs font-bold uppercase tracking-wider text-emerald-800 mb-1"
                >
                  Data de Entrega *
                </label>
                <input
                  id="ed-data-entrega"
                  type="date"
                  required
                  value={editDraft.dataEntrega || ''}
                  onChange={(e) =>
                    setEditDraft((p) => (p ? { ...p, dataEntrega: e.target.value } : p))
                  }
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50/40 text-base sm:text-sm font-mono font-semibold text-slate-900"
                />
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
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 text-sm"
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
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 text-sm"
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
                value={editDraft.numero}
                onChange={(e) =>
                  setEditDraft((p) => (p ? { ...p, numero: e.target.value } : p))
                }
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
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
                value={editDraft.inscricao}
                onChange={(e) =>
                  setEditDraft((p) => (p ? { ...p, inscricao: e.target.value } : p))
                }
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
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
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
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
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 text-sm"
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
                value={editDraft.descricao}
                onChange={(e) =>
                  setEditDraft((p) => (p ? { ...p, descricao: e.target.value } : p))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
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
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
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
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-medium"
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
                    className={`w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm placeholder:text-slate-500 ${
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
          onClose={() => setShowImportModal(false)}
          onImportConfirm={handleBulkImport}
        />
      )}
    </div>
  );
};
