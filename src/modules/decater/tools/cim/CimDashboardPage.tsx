import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertCircle, BarChart3, Database, Loader2, MapPin, RefreshCw, Users } from 'lucide-react';
import { CimSubNav } from './CimSubNav';
import { getCensosCached } from './censosCache';
import type { CimRecord } from './types';

export const CimDashboardPage: React.FC = () => {
  const [censos, setCensos] = useState<CimRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadCensos = useCallback(async (force = false) => {
    setLoading(true);
    setLoadError('');
    try {
      const docs = await getCensosCached(force);
      setCensos(docs);
    } catch (err) {
      console.error('Erro ao buscar cadastros do CIM:', err);
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os dados do Censo Imobiliário.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getCensosCached(false)
      .then((docs) => {
        if (active) setCensos(docs);
      })
      .catch((err) => {
        if (!active) return;
        console.error('Erro ao buscar cadastros do CIM:', err);
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar os dados do Censo Imobiliário.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const metrics = useMemo(() => {
    const total = censos.length;

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    let last7Days = 0;
    const byUser: Record<string, number> = {};
    const byBairro: Record<string, number> = {};

    censos.forEach((c) => {
      if (c.dataLevantamento) {
        try {
          const ts = c.dataLevantamento;
          const rawDate =
            typeof ts === 'object' && ts !== null && typeof ts.toMillis === 'function'
              ? ts.toMillis()
              : typeof ts === 'object' && ts !== null && typeof ts.seconds === 'number'
                ? ts.seconds * 1000
                : (ts as string | number);
          const docDate = new Date(rawDate);
          if (docDate >= sevenDaysAgo) {
            last7Days++;
          }
        } catch {
          // ignore malformed date
        }
      }

      const user = c.responsavel || 'Desconhecido';
      byUser[user] = (byUser[user] || 0) + 1;

      const bairro = c.bairroLoteamento || 'Não Informado';
      byBairro[bairro] = (byBairro[bairro] || 0) + 1;
    });

    const sortedUsers = Object.entries(byUser)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const sortedBairros = Object.entries(byBairro)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return {
      total,
      last7Days,
      sortedUsers,
      sortedBairros,
      totalUsers: Object.keys(byUser).length,
      totalBairros: Object.keys(byBairro).length,
    };
  }, [censos]);

  return (
    <div className="animate-fade-up">
      <CimSubNav />

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 className="text-brand-dark" size={20} aria-hidden="true" />
            <span>Painel Gerencial do Censo Imobiliário</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Estatísticas e produtividade geral dos levantamentos registrados no CIM.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadCensos(true)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 self-start sm:self-center min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
          <span>Atualizar dados</span>
        </button>
      </div>

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col justify-center items-center h-64 gap-3 text-slate-600 bg-white rounded-2xl border border-slate-200"
        >
          <Loader2 size={28} className="animate-spin text-brand-dark" aria-hidden="true" />
          <span className="text-sm font-medium">Carregando indicadores do CIM...</span>
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="py-16 px-6 flex flex-col items-center justify-center gap-3 text-center bg-white rounded-2xl border border-status-danger-border"
        >
          <AlertCircle size={28} className="text-status-danger-solid" aria-hidden="true" />
          <p className="text-sm font-bold text-slate-900">Erro ao carregar indicadores do CIM</p>
          <p className="text-xs text-slate-600 max-w-md">{loadError}</p>
          <button
            type="button"
            onClick={() => loadCensos(true)}
            className="mt-1 inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-status-info-bg border border-status-info-border flex items-center justify-center text-brand-dark shrink-0">
                <Database size={22} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-600 uppercase tracking-[0.08em]">
                  Total de Cadastros
                </p>
                <p className="font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums mt-0.5">
                  {metrics.total.toLocaleString('pt-BR')}
                </p>
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-status-success-bg border border-status-success-border flex items-center justify-center text-status-success shrink-0">
                <Activity size={22} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-600 uppercase tracking-[0.08em]">
                  Últimos 7 Dias
                </p>
                <p className="font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums mt-0.5">
                  {metrics.last7Days.toLocaleString('pt-BR')}
                </p>
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-status-warning-bg border border-status-warning-border flex items-center justify-center text-status-warning shrink-0">
                <Users size={22} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-600 uppercase tracking-[0.08em]">
                  Agentes Ativos
                </p>
                <p className="font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums mt-0.5">
                  {metrics.totalUsers.toLocaleString('pt-BR')}
                </p>
              </div>
            </div>

            <div className="surface-card rounded-2xl p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-status-info-bg border border-status-info-border flex items-center justify-center text-brand-dark shrink-0">
                <MapPin size={22} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-600 uppercase tracking-[0.08em]">
                  Bairros Mapeados
                </p>
                <p className="font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900 tabular-nums mt-0.5">
                  {metrics.totalBairros.toLocaleString('pt-BR')}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="surface-card rounded-2xl overflow-hidden">
              <div className="border-b border-slate-200 px-6 py-4">
                <h3 className="font-bold text-slate-900 flex items-center gap-2 text-base">
                  <Users size={18} className="text-brand-dark" aria-hidden="true" />
                  <span>Top 5 Agentes (Cadastros)</span>
                </h3>
              </div>
              <div className="p-6">
                {metrics.sortedUsers.length > 0 ? (
                  <ol className="space-y-3.5">
                    {metrics.sortedUsers.map(([agent, count], idx) => (
                      <li key={agent} className="flex items-center justify-between gap-3 min-w-0">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 font-bold text-xs shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="font-medium text-slate-800 truncate" title={agent}>
                            {agent}
                          </span>
                        </div>
                        <span className="font-bold text-slate-900 bg-slate-100 px-3 py-1 rounded-full text-sm shrink-0 tabular-nums">
                          {count.toLocaleString('pt-BR')}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-slate-600 text-center py-4">Nenhum dado encontrado.</p>
                )}
              </div>
            </section>

            <section className="surface-card rounded-2xl overflow-hidden">
              <div className="border-b border-slate-900/[0.07] px-6 py-4">
                <h3 className="font-bold text-slate-900 flex items-center gap-2 text-base">
                  <MapPin size={18} className="text-brand-dark" aria-hidden="true" />
                  <span>Top 5 Bairros</span>
                </h3>
              </div>
              <div className="p-6">
                {metrics.sortedBairros.length > 0 ? (
                  <ol className="space-y-3.5">
                    {metrics.sortedBairros.map(([bairro, count], idx) => (
                      <li key={bairro} className="flex items-center justify-between gap-3 min-w-0">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 font-bold text-xs shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="font-medium text-slate-800 truncate" title={bairro}>
                            {bairro}
                          </span>
                        </div>
                        <span className="font-bold text-slate-900 bg-slate-100 px-3 py-1 rounded-full text-sm shrink-0 tabular-nums">
                          {count.toLocaleString('pt-BR')}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-slate-600 text-center py-4">Nenhum dado encontrado.</p>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
