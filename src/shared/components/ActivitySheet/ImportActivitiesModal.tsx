import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import type { ActivityInput, DepartmentModuleConfig } from '../../../core/types';
import { parseActivitiesFile, type ParsedImportResult } from '../../utils/importActivities';
import { Modal } from '../Modal';

interface ImportActivitiesModalProps {
  config: DepartmentModuleConfig;
  currentUser: { uid: string; nome: string };
  departmentUsers?: Array<{ uid: string; nome: string }>;
  onClose: () => void;
  onImportConfirm: (rows: ActivityInput[]) => Promise<void>;
}

export const ImportActivitiesModal: React.FC<ImportActivitiesModalProps> = ({
  config,
  currentUser,
  departmentUsers = [],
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
      const result = await parseActivitiesFile(
        file,
        config.id,
        currentUser,
        config.extraColumns,
        departmentUsers
      );
      if (result.rows.length === 0) {
        setError('Nenhum registro válido de atividade foi encontrado na planilha.');
      } else {
        setParsed(result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao ler o arquivo.');
    } finally {
      e.target.value = '';
      setParsing(false);
    }
  };

  const handleConfirm = async () => {
    if (!parsed || parsed.rows.length === 0 || importing) return;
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
    <Modal
      open
      onClose={onClose}
      closeDisabled={importing}
      closeLabel="Fechar modal de importação"
      maxWidthClass="max-w-2xl"
      title={`Importar Planilha de Atividades (${config.sigla})`}
      subtitle="Compatível com arquivos .xlsx, .xls e .csv (até 15 MB)"
      icon={
        <div className="w-9 h-9 rounded-xl bg-blue-50 text-brand-dark flex items-center justify-center">
          <FileSpreadsheet size={18} aria-hidden="true" />
        </div>
      }
      footer={
        <>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 cursor-pointer"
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
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                <span>Importando...</span>
              </>
            ) : (
              <>
                <UploadCloud size={15} aria-hidden="true" />
                <span>Confirmar Importação ({parsed?.rows.length || 0})</span>
              </>
            )}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Área de upload */}
        <label
          htmlFor="import-activities-input"
          className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-brand-primary focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/25 rounded-2xl p-6 bg-slate-50 hover:bg-blue-50/40 transition-colors cursor-pointer text-center"
        >
          <UploadCloud size={28} className="text-brand-primary mb-2" aria-hidden="true" />
          <span className="text-sm font-bold text-slate-800 break-all">
            {fileName
              ? `Arquivo selecionado: ${fileName}`
              : 'Clique para selecionar um arquivo Excel ou CSV'}
          </span>
          <span className="text-xs text-slate-600 mt-1">
            Colunas reconhecidas: DATA, ATIVIDADE, ORIGEM, NÚMERO, INSCRIÇÃO, FUNCIONÁRIO, STATUS,
            DESCRIÇÃO, OBSERVAÇÕES
            {config.extraColumns.length > 0
              ? `, ${config.extraColumns.map((c) => c.label.toUpperCase()).join(', ')}`
              : ''}
          </span>
          <input
            id="import-activities-input"
            type="file"
            accept=".xlsx,.xls,.csv"
            disabled={importing}
            onChange={handleFileSelect}
            className="sr-only"
          />
        </label>

        {parsing && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 py-4 text-xs font-semibold text-slate-600"
          >
            <Loader2 size={16} className="animate-spin text-brand-dark" aria-hidden="true" />
            <span>Lendo planilha e validando colunas...</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger text-xs font-semibold flex items-start gap-2"
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5 text-status-danger-solid" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Prévia dos registros */}
        {parsed && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-status-success-bg border border-status-success-border text-status-success text-xs flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-2 font-bold">
                <CheckCircle2 size={16} className="text-status-success-solid" aria-hidden="true" />
                <span>
                  {parsed.rows.length}{' '}
                  {parsed.rows.length === 1 ? 'registro pronto' : 'registros prontos'} para
                  importação (aba &ldquo;{parsed.sheetName}&rdquo;)
                </span>
              </span>
              {parsed.skipped > 0 && (
                <span className="text-status-warning font-semibold">
                  {parsed.skipped} linha(s) ignorada(s) sem nome de atividade
                </span>
              )}
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto max-h-56">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-100 text-slate-700 font-bold uppercase">
                    <tr>
                      <th scope="col" className="px-3 py-2">Data</th>
                      <th scope="col" className="px-3 py-2">Atividade</th>
                      <th scope="col" className="px-3 py-2">Origem</th>
                      <th scope="col" className="px-3 py-2">Número</th>
                      <th scope="col" className="px-3 py-2">Inscrição</th>
                      <th scope="col" className="px-3 py-2">Funcionário</th>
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
                <div className="px-3 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-600 text-center">
                  Exibindo 6 de {parsed.rows.length} registros...
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
