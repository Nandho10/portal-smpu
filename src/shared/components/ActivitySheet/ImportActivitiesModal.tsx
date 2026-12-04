import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  UploadCloud,
  X,
} from 'lucide-react';
import type { ActivityInput, DepartmentModuleConfig } from '../../../core/types';
import { parseActivitiesFile, type ParsedImportResult } from '../../utils/importActivities';

interface ImportActivitiesModalProps {
  config: DepartmentModuleConfig;
  currentUser: { uid: string; nome: string };
  onClose: () => void;
  onImportConfirm: (rows: ActivityInput[]) => Promise<void>;
}

export const ImportActivitiesModal: React.FC<ImportActivitiesModalProps> = ({
  config,
  currentUser,
  onClose,
  onImportConfirm,
}) => {
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState<ParsedImportResult | null>(null);
  const [error, setError] = useState('');

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setParsed(null);
    setFileName(file.name);
    setParsing(true);
    try {
      const result = await parseActivitiesFile(file, config.id, currentUser);
      if (result.rows.length === 0) {
        setError('Nenhum registro válido de atividade foi encontrado na planilha.');
      } else {
        setParsed(result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao ler o arquivo.');
    } finally {
      setParsing(false);
    }
  };

  const handleConfirm = async () => {
    if (!parsed || parsed.rows.length === 0) return;
    setImporting(true);
    setError('');
    try {
      await onImportConfirm(parsed.rows);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao importar registros.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-activities-title"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-brand-dark flex items-center justify-center">
              <FileSpreadsheet size={18} aria-hidden="true" />
            </div>
            <div>
              <h3 id="import-activities-title" className="text-base font-extrabold text-slate-900">
                Importar Planilha de Atividades ({config.sigla})
              </h3>
              <p className="text-xs text-slate-500">
                Compatível com arquivos .xlsx, .xls e .csv (ex.: Controle de atividades.xlsx)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de importação"
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Área de upload */}
          <label
            htmlFor="import-activities-input"
            className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-brand-primary rounded-2xl p-6 bg-slate-50 hover:bg-blue-50/40 transition-colors cursor-pointer text-center"
          >
            <UploadCloud size={28} className="text-brand-primary mb-2" aria-hidden="true" />
            <span className="text-sm font-bold text-slate-800">
              {fileName ? `Arquivo selecionado: ${fileName}` : 'Clique para selecionar um arquivo Excel ou CSV'}
            </span>
            <span className="text-xs text-slate-500 mt-1">
              Colunas reconhecidas: DATA, ATIVIDADE, ORIGEM, NÚMERO, INSCRIÇÃO, FUNCIONÁRIO, STATUS,
              DESCRIÇÃO, OBSERVAÇÕES
            </span>
            <input
              id="import-activities-input"
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileSelect}
              className="sr-only"
            />
          </label>

          {parsing && (
            <div className="flex items-center justify-center gap-2 py-4 text-xs font-semibold text-slate-600">
              <Loader2 size={16} className="animate-spin text-brand-dark" />
              <span>Lendo planilha e validando colunas...</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Prévia dos registros */}
          {parsed && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-2 font-bold">
                  <CheckCircle2 size={16} className="text-emerald-600" aria-hidden="true" />
                  <span>
                    {parsed.rows.length}{' '}
                    {parsed.rows.length === 1 ? 'registro pronto' : 'registros prontos'} para
                    importação (aba &ldquo;{parsed.sheetName}&rdquo;)
                  </span>
                </span>
                {parsed.skipped > 0 && (
                  <span className="text-amber-800 font-semibold">
                    {parsed.skipped} linha(s) ignorada(s) sem nome de atividade
                  </span>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-56">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-100 text-slate-700 font-bold uppercase">
                      <tr>
                        <th className="px-3 py-2">Data</th>
                        <th className="px-3 py-2">Atividade</th>
                        <th className="px-3 py-2">Origem</th>
                        <th className="px-3 py-2">Número</th>
                        <th className="px-3 py-2">Inscrição</th>
                        <th className="px-3 py-2">Funcionário</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {parsed.rows.slice(0, 6).map((row, i) => (
                        <tr key={i} className="bg-white">
                          <td className="px-3 py-2 font-mono whitespace-nowrap">{row.data}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900 max-w-[180px] truncate">
                            {row.atividade}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">{row.origem || '—'}</td>
                          <td className="px-3 py-2 font-mono whitespace-nowrap">
                            {row.numero || '—'}
                          </td>
                          <td className="px-3 py-2 font-mono whitespace-nowrap">
                            {row.inscricao || '—'}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">{row.funcionarioNome}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {parsed.rows.length > 6 && (
                  <div className="px-3 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 text-center">
                    Exibindo 6 de {parsed.rows.length} registros...
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!parsed || importing}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {importing ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Importando...</span>
                </>
              ) : (
                <>
                  <UploadCloud size={15} />
                  <span>Confirmar Importação ({parsed?.rows.length || 0})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
