import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FolderKanban,
  Loader2,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { portalBackend } from '../../core/repositories';
import { useSlidingIndicator } from '../hooks/useSlidingIndicator';
import { getLocalIsoDate } from '../utils/date';
import {
  ACTIVITY_STATUS_META,
  type ActivityRecord,
  type ActivityStatus,
  type DepartmentModuleConfig,
} from '../../core/types';

interface DepartmentIndicatorsProps {
  config: DepartmentModuleConfig;
}

type PeriodKey = '7d' | '30d' | 'month' | 'year' | 'all';

const PERIOD_LABELS: Record<PeriodKey, string> = {
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
  month: 'Mês atual',
  year: 'Ano atual',
  all: 'Todo o período',
};

function getCutoffDate(period: PeriodKey): string | null {
  if (period === 'all') return null;
  const now = new Date();
  if (period === '7d') {
    now.setDate(now.getDate() - 7);
    return getLocalIsoDate(now);
  }
  if (period === '30d') {
    now.setDate(now.getDate() - 30);
    return getLocalIsoDate(now);
  }
  if (period === 'month') {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  }
  return `${now.getFullYear()}-01-01`;
}

export const DepartmentIndicators: React.FC<DepartmentIndicatorsProps> = ({ config }) => {
  const [records, setRecords] = useState<ActivityRecord[]>([]);
  const [manualLoading, setManualLoading] = useState(false);
  const [syncedDept, setSyncedDept] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [period, setPeriod] = useState<PeriodKey>('30d');
  const periodGroupRef = useRef<HTMLDivElement>(null);
  const periodIndicator = useSlidingIndicator(periodGroupRef, period);
  const loading = manualLoading || (syncedDept !== config.id && !loadError);

  const loadIndicators = useCallback(async () => {
    setManualLoading(true);
    setLoadError('');
    try {
      const list = await portalBackend.activities.listByDepartment(config.id);
      setRecords(list);
      setSyncedDept(config.id);
    } catch (err) {
      console.error('Erro ao carregar indicadores:', err);
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os indicadores do departamento.'
      );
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
        setManualLoading(false);
        setLoadError('');
      },
      (err) => {
        console.error('Erro ao carregar indicadores:', err);
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar os indicadores do departamento.'
        );
        setSyncedDept(config.id);
        setManualLoading(false);
      }
    );
    return () => unsubscribe();
  }, [config.id]);

  const filtered = useMemo(() => {
    const cutoff = getCutoffDate(period);
    if (!cutoff) return records;
    return records.filter((r) => r.data >= cutoff);
  }, [records, period]);

  const metrics = useMemo(() => {
    const total = filtered.length;
    const byStatus: Record<ActivityStatus, number> = {
      pendente: 0,
      em_andamento: 0,
      concluida: 0,
      arquivada: 0,
    };

    const byServidor: Record<string, { total: number; concluidas: number }> = {};
    const byAtividade: Record<string, number> = {};
    const byOrigem: Record<string, number> = {};
    const byMonth: Record<string, number> = {};

    filtered.forEach((r) => {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;

      const srv = r.funcionarioNome || 'Não informado';
      if (!byServidor[srv]) byServidor[srv] = { total: 0, concluidas: 0 };
      byServidor[srv].total += 1;
      if (r.status === 'concluida' || r.status === 'arquivada') {
        byServidor[srv].concluidas += 1;
      }

      const atv = r.atividade || 'Sem classificação';
      byAtividade[atv] = (byAtividade[atv] || 0) + 1;

      const orig = r.origem || 'Não informada';
      byOrigem[orig] = (byOrigem[orig] || 0) + 1;

      const ym = r.data ? r.data.slice(0, 7) : 'Sem data';
      byMonth[ym] = (byMonth[ym] || 0) + 1;
    });

    const totalConcluidas = byStatus.concluida + byStatus.arquivada;
    const completionRate = total > 0 ? Math.round((totalConcluidas / total) * 100) : 0;

    const topServidores = Object.entries(byServidor)
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 8);

    const topAtividades = Object.entries(byAtividade)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const topOrigens = Object.entries(byOrigem)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const monthlySeries = Object.entries(byMonth)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6);

    return {
      total,
      byStatus,
      completionRate,
      activeServidores: Object.keys(byServidor).length,
      topServidores,
      topAtividades,
      topOrigens,
      monthlySeries,
    };
  }, [filtered]);

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="py-20 flex flex-col items-center justify-center gap-3 text-slate-600 bg-white rounded-2xl border border-slate-200"
      >
        <Loader2 size={28} className="animate-spin text-brand-dark" aria-hidden="true" />
        <span className="text-sm font-medium">Calculando indicadores do {config.sigla}...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="py-16 px-6 flex flex-col items-center justify-center gap-3 text-center bg-white rounded-2xl border border-status-danger-border"
      >
        <AlertCircle size={28} className="text-status-danger-solid" aria-hidden="true" />
        <p className="text-sm font-bold text-slate-900">Falha ao carregar indicadores</p>
        <p className="text-xs text-slate-600 max-w-md">{loadError}</p>
        <button
          type="button"
          onClick={loadIndicators}
          className="mt-1 inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>Tentar novamente</span>
        </button>
      </div>
    );
  }

  const maxServidor = metrics.topServidores[0]?.[1].total || 1;
  const maxAtividade = metrics.topAtividades[0]?.[1] || 1;
  const maxMonth = Math.max(...metrics.monthlySeries.map((m) => m[1]), 1);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Cabeçalho + Seletor de Período */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 size={20} className="text-brand-dark" aria-hidden="true" />
            <span>Indicadores de Produtividade — {config.sigla}</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Visão gerencial consolidada das atividades registradas pelo setor.
          </p>
        </div>

        <div
          ref={periodGroupRef}
          role="group"
          aria-label="Período de análise dos indicadores"
          className="relative inline-flex items-center gap-0.5 bg-white p-1 rounded-xl border border-slate-900/[0.08] shadow-[var(--shadow-card)] overflow-x-auto max-w-full"
        >
          {periodIndicator.ready && (
            <span
              aria-hidden="true"
              style={{
                transform: `translate3d(${periodIndicator.left}px, 0, 0)`,
                width: `${periodIndicator.width}px`,
              }}
              className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg bg-brand-dark shadow-[0_2px_8px_-2px_rgba(6,55,152,0.45)] sliding-indicator"
            />
          )}
          {(Object.keys(PERIOD_LABELS) as PeriodKey[]).map((key) => (
            <button
              key={key}
              type="button"
              data-no-press="true"
              data-active={period === key ? 'true' : undefined}
              aria-pressed={period === key}
              onClick={() => setPeriod(key)}
              className={`relative z-10 min-h-[44px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                period === key
                  ? 'text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {PERIOD_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="surface-card rounded-2xl p-4 sm:p-5 flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-status-info-bg border border-status-info-border text-brand-dark flex items-center justify-center shrink-0">
            <ClipboardList size={21} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
              Total no Período
            </p>
            <p className="font-display text-2xl sm:text-[1.8rem] font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums truncate">
              {metrics.total.toLocaleString('pt-BR')}
            </p>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-status-success-bg border border-status-success-border text-status-success flex items-center justify-center shrink-0">
            <CheckCircle2 size={21} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
              Taxa de Conclusão
            </p>
            <p className="font-display text-2xl sm:text-[1.8rem] font-extrabold tracking-[-0.03em] text-status-success tabular-nums truncate">
              {metrics.completionRate}%
            </p>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-sky-50 border border-sky-200/70 text-brand-primary flex items-center justify-center shrink-0">
            <Clock size={21} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
              Em Andamento / Pend.
            </p>
            <p className="font-display text-2xl sm:text-[1.8rem] font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums truncate">
              {(metrics.byStatus.em_andamento + metrics.byStatus.pendente).toLocaleString('pt-BR')}
            </p>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-4 sm:p-5 flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-status-info-bg border border-status-info-border text-brand-dark flex items-center justify-center shrink-0">
            <Users size={21} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600 truncate">
              Servidores Ativos
            </p>
            <p className="font-display text-2xl sm:text-[1.8rem] font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums truncate">
              {metrics.activeServidores.toLocaleString('pt-BR')}
            </p>
          </div>
        </div>
      </div>

      {/* Distribuição por Status + Evolução Mensal */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status */}
        <section className="surface-card rounded-2xl p-6">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 mb-4">
            <Activity size={17} className="text-brand-dark" aria-hidden="true" />
            <span>Distribuição por Status</span>
          </h3>

          {metrics.total === 0 ? (
            <p className="text-xs text-slate-600 py-8 text-center">
              Nenhuma atividade registrada neste período.
            </p>
          ) : (
            <>
              {/* Barra empilhada */}
              <div
                aria-hidden="true"
                className="h-4 w-full rounded-full overflow-hidden flex bg-slate-100"
              >
                {(['concluida', 'em_andamento', 'pendente', 'arquivada'] as ActivityStatus[]).map(
                  (st) => {
                    const pct = (metrics.byStatus[st] / metrics.total) * 100;
                    if (pct <= 0) return null;
                    return (
                      <div
                        key={st}
                        style={{ width: `${pct}%` }}
                        className={`${ACTIVITY_STATUS_META[st].dotClass} transition-opacity duration-200`}
                        title={`${ACTIVITY_STATUS_META[st].label}: ${metrics.byStatus[st]} (${Math.round(pct)}%)`}
                      />
                    );
                  }
                )}
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                {(['concluida', 'em_andamento', 'pendente', 'arquivada'] as ActivityStatus[]).map(
                  (st) => {
                    const count = metrics.byStatus[st];
                    const pct = Math.round((count / metrics.total) * 100);
                    return (
                      <div
                        key={st}
                        className="rounded-xl border border-slate-200 p-3 flex items-center justify-between"
                      >
                        <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                          <span
                            aria-hidden="true"
                            className={`w-2.5 h-2.5 rounded-full ${ACTIVITY_STATUS_META[st].dotClass}`}
                          />
                          {ACTIVITY_STATUS_META[st].label}
                        </span>
                        <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                          {count} <span className="text-slate-600 font-medium">({pct}%)</span>
                        </span>
                      </div>
                    );
                  }
                )}
              </div>
            </>
          )}
        </section>

        {/* Evolução Mensal */}
        <section className="surface-card rounded-2xl p-6">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 mb-4">
            <Calendar size={17} className="text-brand-dark" aria-hidden="true" />
            <span>Volume por Mês (Últimos 6 meses com registro)</span>
          </h3>

          {metrics.monthlySeries.length === 0 ? (
            <p className="text-xs text-slate-600 py-8 text-center">
              Nenhuma atividade registrada neste período.
            </p>
          ) : (
            <div className="h-44 flex items-end gap-3 pt-4">
              {metrics.monthlySeries.map(([ym, count]) => {
                const scaleY = Math.max(0.12, count / maxMonth);
                const [year, month] = ym.split('-');
                const label = month && year ? `${month}/${year.slice(2)}` : ym;
                return (
                  <div key={ym} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-xs font-extrabold text-brand-dark tabular-nums">
                      {count}
                    </span>
                    <div className="w-full max-w-[48px] flex-1 flex items-end overflow-hidden rounded-t-lg">
                      <div
                        aria-hidden="true"
                        style={{ transform: `scaleY(${scaleY})` }}
                        className="w-full h-full origin-bottom rounded-t-lg bg-gradient-to-t from-brand-dark to-brand-primary transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                      />
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-slate-600">
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Rankings: Servidores + Tipos de Atividade + Origens */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Por Servidor */}
        <section className="surface-card rounded-2xl p-6">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 mb-4">
            <Users size={17} className="text-brand-dark" aria-hidden="true" />
            <span>Produtividade por Servidor</span>
          </h3>
          {metrics.topServidores.length === 0 ? (
            <p className="text-xs text-slate-600 py-6 text-center">Sem dados no período.</p>
          ) : (
            <ul className="space-y-3">
              {metrics.topServidores.map(([nome, data]) => {
                const scaleX = data.total / maxServidor;
                return (
                  <li key={nome} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 truncate" title={nome}>
                        {nome}
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums shrink-0">
                        {data.total}{' '}
                        <span className="text-[11px] font-medium text-status-success">
                          ({data.concluidas} concl.)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{ transform: `scaleX(${scaleX})` }}
                        className="w-full h-full origin-left rounded-full bg-brand-primary transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Por Tipo de Atividade */}
        <section className="surface-card rounded-2xl p-6">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 mb-4">
            <TrendingUp size={17} className="text-brand-dark" aria-hidden="true" />
            <span>Principais Atividades</span>
          </h3>
          {metrics.topAtividades.length === 0 ? (
            <p className="text-xs text-slate-600 py-6 text-center">Sem dados no período.</p>
          ) : (
            <ul className="space-y-3">
              {metrics.topAtividades.map(([atv, count]) => {
                const scaleX = count / maxAtividade;
                return (
                  <li key={atv} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 truncate" title={atv}>
                        {atv}
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums shrink-0">
                        {count}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{ transform: `scaleX(${scaleX})` }}
                        className="w-full h-full origin-left rounded-full bg-brand-dark transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Por Origem */}
        <section className="surface-card rounded-2xl p-6">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 mb-4">
            <FolderKanban size={17} className="text-brand-dark" aria-hidden="true" />
            <span>Origens das Demandas</span>
          </h3>
          {metrics.topOrigens.length === 0 ? (
            <p className="text-xs text-slate-600 py-6 text-center">Sem dados no período.</p>
          ) : (
            <ul className="space-y-2.5">
              {metrics.topOrigens.map(([orig, count]) => {
                const pct = metrics.total > 0 ? Math.round((count / metrics.total) * 100) : 0;
                return (
                  <li
                    key={orig}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs min-w-0"
                  >
                    <span className="font-semibold text-slate-800 truncate" title={orig}>
                      {orig}
                    </span>
                    <span className="font-bold text-brand-dark tabular-nums shrink-0">
                      {count} <span className="text-slate-600 font-medium">({pct}%)</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
