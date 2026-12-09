import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [period, setPeriod] = useState<PeriodKey>('30d');

  const loadIndicators = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const list = await portalBackend.activities.listByDepartment(config.id);
      setRecords(list);
    } catch (err) {
      console.error('Erro ao carregar indicadores:', err);
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os indicadores do departamento.'
      );
    } finally {
      setLoading(false);
    }
  }, [config.id]);

  useEffect(() => {
    setLoading(true);
    setLoadError('');
    const unsubscribe = portalBackend.activities.subscribeByDepartment(
      config.id,
      (list) => {
        setRecords(list);
        setLoading(false);
        setLoadError('');
      },
      (err) => {
        console.error('Erro ao carregar indicadores:', err);
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar os indicadores do departamento.'
        );
        setLoading(false);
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
        className="py-16 px-6 flex flex-col items-center justify-center gap-3 text-center bg-white rounded-2xl border border-rose-200"
      >
        <AlertCircle size={28} className="text-rose-600" aria-hidden="true" />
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
          role="group"
          aria-label="Período de análise dos indicadores"
          className="inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-xs flex-wrap"
        >
          {(Object.keys(PERIOD_LABELS) as PeriodKey[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={period === key}
              onClick={() => setPeriod(key)}
              className={`min-h-[44px] sm:min-h-[32px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                period === key
                  ? 'bg-brand-dark text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {PERIOD_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5 flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-blue-50 border border-blue-100 text-brand-dark flex items-center justify-center shrink-0">
            <ClipboardList size={22} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate">
              Total no Período
            </p>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums truncate">
              {metrics.total.toLocaleString('pt-BR')}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5 flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 size={22} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate">
              Taxa de Conclusão
            </p>
            <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums truncate">
              {metrics.completionRate}%
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5 flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-sky-50 border border-sky-100 text-brand-primary flex items-center justify-center shrink-0">
            <Clock size={22} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate">
              Em Andamento / Pend.
            </p>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums truncate">
              {(metrics.byStatus.em_andamento + metrics.byStatus.pendente).toLocaleString('pt-BR')}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5 flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <Users size={22} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate">
              Servidores Ativos
            </p>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums truncate">
              {metrics.activeServidores.toLocaleString('pt-BR')}
            </p>
          </div>
        </div>
      </div>

      {/* Distribuição por Status + Evolução Mensal */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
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
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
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
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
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
                        <span className="text-[11px] font-medium text-emerald-700">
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
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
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
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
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
