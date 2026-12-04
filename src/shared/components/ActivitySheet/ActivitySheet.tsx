import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../../../core/auth/AuthContext';
import { canDeleteActivity } from '../../../core/auth/rbac';
import { portalBackend } from '../../../core/repositories';
import {
  ACTIVITY_STATUS_META,
  type ActivityInput,
  type ActivityRecord,
  type ActivityStatus,
  type DepartmentModuleConfig,
} from '../../../core/types';
import { exportActivitiesToCsv, exportActivitiesToXlsx } from '../../utils/exportActivities';
import { ImportActivitiesModal } from './ImportActivitiesModal';

interface ActivitySheetProps {
  config: DepartmentModuleConfig;
}

type SortField = 'data' | 'atividade' | 'origem' | 'numero' | 'inscricao' | 'funcionarioNome' | 'status';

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

  const [records, setRecords] = useState<ActivityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<ActivityStatus | 'all'>('all');
  const [servidorFilter, setServidorFilter] = useState<string>('all');
  const [onlyMine, setOnlyMine] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Ordenação
  const [sortField, setSortField] = useState<SortField>('data');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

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
    status: 'em_andamento',
    descricao: '',
    observacoes: '',
    customFields: {},
  }));

  // Modal de edição detalhada e importação
  const [editingRecord, setEditingRecord] = useState<ActivityRecord | null>(null);
  const [editDraft, setEditDraft] = useState<ActivityInput | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);

  const loadActivities = useCallback(async () => {
    setLoading(true);
    try {
      const list = await portalBackend.activities.listByDepartment(config.id);
      setRecords(list);
    } catch (err) {
      console.error('Erro ao carregar atividades:', err);
      setFeedback({ type: 'error', text: 'Não foi possível carregar os registros de atividades.' });
    } finally {
      setLoading(false);
    }
  }, [config.id]);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  useEffect(() => {
    setQuickForm((prev) => ({
      ...prev,
      departmentId: config.id,
      funcionarioId: user?.uid || '',
      funcionarioNome: user?.nome || '',
    }));
  }, [config.id, user?.uid, user?.nome]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  };

  const uniqueServidores = useMemo(() => {
    const names = new Set<string>();
    records.forEach((r) => {
      if (r.funcionarioNome) names.add(r.funcionarioNome);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    return records
      .filter((row) => {
        if (statusFilter !== 'all' && row.status !== statusFilter) return false;
        if (onlyMine && user && row.funcionarioId !== user.uid && row.funcionarioNome !== user.nome) {
          return false;
        }
        if (servidorFilter !== 'all' && row.funcionarioNome !== servidorFilter) return false;
        if (dateFrom && row.data < dateFrom) return false;
        if (dateTo && row.data > dateTo) return false;

        if (q) {
          const haystack = [
            row.data,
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
  }, [records, searchTerm, statusFilter, servidorFilter, onlyMine, user, dateFrom, dateTo, sortField, sortDir]);

  const stats = useMemo(() => {
    const total = filteredRecords.length;
    const pendentes = filteredRecords.filter((r) => r.status === 'pendente').length;
    const emAndamento = filteredRecords.filter((r) => r.status === 'em_andamento').length;
    const concluidas = filteredRecords.filter((r) => r.status === 'concluida').length;
    return { total, pendentes, emAndamento, concluidas };
  }, [filteredRecords]);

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
    if (!user || !quickForm.atividade.trim()) return;

    setSaving(true);
    try {
      const created = await portalBackend.activities.create(
        {
          ...quickForm,
          departmentId: config.id,
          atividade: quickForm.atividade.trim(),
          origem: quickForm.origem.trim(),
          numero: quickForm.numero.trim(),
          inscricao: quickForm.inscricao.trim(),
          funcionarioId: quickForm.funcionarioId || user.uid,
          funcionarioNome: quickForm.funcionarioNome.trim() || user.nome,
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
        status: 'em_andamento',
        descricao: '',
        observacoes: '',
        customFields: {},
      });
      setShowQuickAdd(false);
      showToast('success', 'Atividade registrada com sucesso na planilha.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao registrar atividade.');
    } finally {
      setSaving(false);
    }
  };

  const handleInlineStatusChange = async (record: ActivityRecord, nextStatus: ActivityStatus) => {
    if (record.status === nextStatus) return;
    try {
      const updated = await portalBackend.activities.update(record.id, { status: nextStatus });
      setRecords((prev) => prev.map((r) => (r.id === record.id ? updated : r)));
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao atualizar status.');
    }
  };

  const openEditModal = (record: ActivityRecord) => {
    setEditingRecord(record);
    setEditDraft({
      departmentId: record.departmentId,
      data: record.data,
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
    if (!editingRecord || !editDraft || !editDraft.atividade.trim()) return;

    setSaving(true);
    try {
      const updated = await portalBackend.activities.update(editingRecord.id, {
        ...editDraft,
        atividade: editDraft.atividade.trim(),
        origem: editDraft.origem.trim(),
        numero: editDraft.numero.trim(),
        inscricao: editDraft.inscricao.trim(),
        funcionarioNome: editDraft.funcionarioNome.trim(),
        descricao: editDraft.descricao.trim(),
        observacoes: editDraft.observacoes.trim(),
      });
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setEditingRecord(null);
      setEditDraft(null);
      showToast('success', 'Registro atualizado com sucesso.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao salvar alterações.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    try {
      await portalBackend.activities.remove(id);
      setRecords((prev) => prev.filter((r) => r.id !== id));
      setPendingDeleteId(null);
      showToast('success', 'Registro removido da planilha.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao remover registro.');
    }
  };

  const handleBulkImport = async (rows: ActivityInput[]) => {
    if (!user) return;
    const createdList: ActivityRecord[] = [];
    for (const row of rows) {
      const created = await portalBackend.activities.create(row, user.uid);
      createdList.push(created);
    }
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
            aria-label="Fechar aviso"
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Indicadores de Produtividade */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-brand-dark flex items-center justify-center shrink-0">
            <ClipboardList size={20} aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Registros Exibidos
            </p>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{stats.total}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-100 text-brand-primary flex items-center justify-center shrink-0">
            <Clock size={20} aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Em Andamento
            </p>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {stats.emAndamento}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <Filter size={20} aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Pendentes
            </p>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{stats.pendentes}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 size={20} aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Concluídas
            </p>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {stats.concluidas}
            </p>
          </div>
        </div>
      </div>

      {/* Painel da Planilha */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Toolbar Superior: Ações + Exportação */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Planilha de Controle de Atividades — {config.sigla}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Base unificada com colunas de controle diário, status rápido e exportação para Excel
              ou CSV.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowQuickAdd((prev) => !prev)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              {showQuickAdd ? <X size={15} /> : <Plus size={15} />}
              <span>{showQuickAdd ? 'Fechar Formulário' : 'Nova Atividade'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-brand-dark text-xs font-bold transition-colors cursor-pointer"
            >
              <UploadCloud size={15} aria-hidden="true" />
              <span>Importar Planilha</span>
            </button>

            <button
              type="button"
              onClick={() => exportActivitiesToXlsx(filteredRecords, config.sigla, config.extraColumns)}
              disabled={filteredRecords.length === 0}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              <FileSpreadsheet size={15} className="text-emerald-700" aria-hidden="true" />
              <span>Exportar Excel</span>
            </button>

            <button
              type="button"
              onClick={() => exportActivitiesToCsv(filteredRecords, config.sigla, config.extraColumns)}
              disabled={filteredRecords.length === 0}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Download size={15} className="text-brand-dark" aria-hidden="true" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        {/* Formulário de Adição Rápida Inline */}
        {showQuickAdd && (
          <form
            onSubmit={handleQuickCreate}
            className="bg-blue-50/55 border-b border-blue-200 px-4 sm:px-6 py-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-brand-dark">
                Novo Registro de Atividade ({config.sigla})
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
                  onChange={(e) =>
                    setQuickForm((p) => ({ ...p, status: e.target.value as ActivityStatus }))
                  }
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                >
                  <option value="pendente">Pendente</option>
                  <option value="em_andamento">Em andamento</option>
                  <option value="concluida">Concluída</option>
                  <option value="arquivada">Arquivada</option>
                </select>
              </div>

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
                  Funcionário / Servidor *
                </label>
                <input
                  id="qa-funcionario"
                  type="text"
                  required
                  value={quickForm.funcionarioNome}
                  onChange={(e) => setQuickForm((p) => ({ ...p, funcionarioNome: e.target.value }))}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
                />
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
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
                  />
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
                <span>Salvar na Planilha</span>
              </button>
            </div>
          </form>
        )}

        {/* Barra de Filtros */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col gap-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            {/* Busca Livre */}
            <div className="md:col-span-4 relative">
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
                className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-400"
              />
            </div>

            {/* Filtro Status */}
            <div className="md:col-span-2">
              <label htmlFor="sheet-status" className="sr-only">
                Filtrar por status
              </label>
              <select
                id="sheet-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ActivityStatus | 'all')}
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="all">Todos os status</option>
                <option value="pendente">Pendente</option>
                <option value="em_andamento">Em andamento</option>
                <option value="concluida">Concluída</option>
                <option value="arquivada">Arquivada</option>
              </select>
            </div>

            {/* Filtro Servidor */}
            <div className="md:col-span-2">
              <label htmlFor="sheet-servidor" className="sr-only">
                Filtrar por funcionário
              </label>
              <select
                id="sheet-servidor"
                value={servidorFilter}
                onChange={(e) => setServidorFilter(e.target.value)}
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="all">Todos os servidores</option>
                {uniqueServidores.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            {/* Período De / Até */}
            <div className="md:col-span-2 relative">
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
                className="w-full min-h-[38px] pl-8 pr-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-700"
              />
            </div>

            <div className="md:col-span-2 relative">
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
                className="w-full min-h-[38px] pl-8 pr-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-700"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyMine((prev) => !prev)}
                aria-pressed={onlyMine}
                className={`inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  onlyMine
                    ? 'bg-brand-dark text-white border-brand-dark'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <UserIcon size={13} aria-hidden="true" />
                <span>Minhas atividades</span>
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <X size={13} aria-hidden="true" />
                  <span>Limpar filtros</span>
                </button>
              )}
            </div>

            <span className="text-xs text-slate-600 tabular-nums">
              Exibindo <strong>{filteredRecords.length}</strong> de{' '}
              <strong>{records.length}</strong> registros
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
        ) : filteredRecords.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <ClipboardList size={36} className="mx-auto text-slate-300" aria-hidden="true" />
            <h3 className="mt-3 text-sm font-bold text-slate-800">
              {records.length === 0
                ? 'Nenhuma atividade registrada neste departamento'
                : 'Nenhum registro corresponde aos filtros aplicados'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {records.length === 0
                ? 'Clique em "Nova Atividade" para iniciar o controle diário do setor.'
                : 'Ajuste a busca ou limpe os filtros para visualizar todos os registros.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-brand-dark text-white text-[11px] font-bold uppercase tracking-wider">
                  {(
                    [
                      ['data', 'Data'],
                      ['atividade', 'Atividade'],
                      ['origem', 'Origem'],
                      ['numero', 'Número'],
                      ['inscricao', 'Inscrição'],
                      ['funcionarioNome', 'Funcionário'],
                      ['status', 'Status'],
                    ] as [SortField, string][]
                  ).map(([field, label]) => (
                    <th key={field} scope="col" className="px-3.5 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort(field)}
                        className="inline-flex items-center gap-1 hover:text-brand-sky transition-colors cursor-pointer"
                      >
                        <span>{label}</span>
                        <ArrowUpDown
                          size={12}
                          className={sortField === field ? 'text-brand-sky' : 'opacity-50'}
                          aria-hidden="true"
                        />
                      </button>
                    </th>
                  ))}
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
                {filteredRecords.map((row, idx) => {
                  const statusMeta = ACTIVITY_STATUS_META[row.status];
                  const canDelete = canDeleteActivity(user, row);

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

                      <td className="px-3.5 py-3 font-bold text-slate-900 min-w-[200px]">
                        {row.atividade}
                      </td>

                      <td className="px-3.5 py-3 text-slate-700 whitespace-nowrap">
                        {row.origem ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
                            {row.origem}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-3.5 py-3 font-mono text-slate-800 whitespace-nowrap tabular-nums">
                        {row.numero || <span className="text-slate-400">—</span>}
                      </td>

                      <td className="px-3.5 py-3 font-mono text-brand-dark font-semibold whitespace-nowrap tabular-nums">
                        {row.inscricao || <span className="text-slate-400 font-normal">—</span>}
                      </td>

                      <td className="px-3.5 py-3 text-slate-800 font-medium whitespace-nowrap">
                        {row.funcionarioNome}
                      </td>

                      {/* Edição rápida de status direto na célula */}
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <select
                          aria-label={`Alterar status da atividade ${row.atividade}`}
                          value={row.status}
                          onChange={(e) =>
                            handleInlineStatusChange(row, e.target.value as ActivityStatus)
                          }
                          className={`min-h-[30px] px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer ${statusMeta.bgClass} ${statusMeta.textClass}`}
                        >
                          <option value="pendente">Pendente</option>
                          <option value="em_andamento">Em andamento</option>
                          <option value="concluida">Concluída</option>
                          <option value="arquivada">Arquivada</option>
                        </select>
                      </td>

                      <td className="px-3.5 py-3 text-slate-600 max-w-[280px]">
                        {row.descricao && (
                          <p className="text-slate-800 line-clamp-2" title={row.descricao}>
                            {row.descricao}
                          </p>
                        )}
                        {row.observacoes && (
                          <p
                            className="text-[11px] text-slate-500 mt-0.5 line-clamp-1 italic"
                            title={row.observacoes}
                          >
                            Obs.: {row.observacoes}
                          </p>
                        )}
                        {!row.descricao && !row.observacoes && (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {config.extraColumns.map((col) => (
                        <td
                          key={col.key}
                          className={`px-3.5 py-3 text-slate-700 whitespace-nowrap ${
                            col.mono ? 'font-mono tabular-nums' : ''
                          }`}
                        >
                          {row.customFields?.[col.key] || <span className="text-slate-400">—</span>}
                        </td>
                      ))}

                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        {pendingDeleteId === row.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(row.id)}
                              className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              aria-label={`Editar atividade ${row.atividade}`}
                              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-brand-dark hover:bg-blue-50 transition-colors cursor-pointer"
                              title="Editar registro"
                            >
                              <Pencil size={15} />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(row.id)}
                                aria-label={`Excluir atividade ${row.atividade}`}
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Excluir registro"
                              >
                                <Trash2 size={15} />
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
        )}
      </section>

      {/* Modal de Edição Completa */}
      {editingRecord && editDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-activity-title"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 id="edit-activity-title" className="text-base font-extrabold text-slate-900">
                Editar Registro de Atividade ({config.sigla})
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingRecord(null);
                  setEditDraft(null);
                }}
                aria-label="Fechar modal de edição"
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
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
                    onChange={(e) =>
                      setEditDraft((p) =>
                        p ? { ...p, status: e.target.value as ActivityStatus } : p
                      )
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                  >
                    <option value="pendente">Pendente</option>
                    <option value="em_andamento">Em andamento</option>
                    <option value="concluida">Concluída</option>
                    <option value="arquivada">Arquivada</option>
                  </select>
                </div>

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
                    value={editDraft.atividade}
                    onChange={(e) =>
                      setEditDraft((p) => (p ? { ...p, atividade: e.target.value } : p))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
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
                    value={editDraft.origem}
                    onChange={(e) =>
                      setEditDraft((p) => (p ? { ...p, origem: e.target.value } : p))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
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
                    Funcionário / Servidor *
                  </label>
                  <input
                    id="ed-funcionario"
                    type="text"
                    required
                    value={editDraft.funcionarioNome}
                    onChange={(e) =>
                      setEditDraft((p) => (p ? { ...p, funcionarioNome: e.target.value } : p))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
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
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingRecord(null);
                    setEditDraft(null);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                  <span>Salvar Alterações</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
