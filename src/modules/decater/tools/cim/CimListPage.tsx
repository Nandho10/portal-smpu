import React, { useDeferredValue, useState, useRef, useEffect } from 'react';
import { cimDb as db } from './cimFirebase';
import { collection, getDocs, doc, writeBatch } from 'firebase/firestore';
import { sanitizeSpreadsheetCell } from '../../../../shared/utils/exportActivities';
import {
  UploadCloud,
  CheckCircle,
  AlertTriangle,
  Database,
  Trash2,
  Plus,
  Pencil,
  RefreshCw,
  Printer,
  Download,
  ChevronUp,
  ChevronDown,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../../core/auth/AuthContext';
import { ConfirmDialog, Modal } from '../../../../shared/components/Modal';
import { CIM_BASE_PATH, CimSubNav } from './CimSubNav';
import { PdfTemplate } from './PdfTemplate';
import { getCensosCached, setCensosCache } from './censosCache';
import type { CimRecord } from './types';

const MAX_BAIRROS_CSV_BYTES = 10 * 1024 * 1024; // 10 MB

async function deleteDocRefsInBatches(refs: ReturnType<typeof doc>[]): Promise<void> {
  const BATCH_SIZE = 450;
  for (let i = 0; i < refs.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    refs.slice(i, i + BATCH_SIZE).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

const waitForPdfElementReady = async (): Promise<HTMLElement> => {
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );
  const element = document.getElementById('pdf-template');
  if (!element) throw new Error('Elemento do PDF não encontrado.');

  const images = Array.from(element.querySelectorAll('img'));
  await Promise.all(
    images.map((img) => {
      if (img.complete && img.naturalWidth > 0) {
        return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true });
        img.addEventListener('error', () => resolve(), { once: true });
      });
    })
  );
  return element;
};

const Admin = () => {
  const { user } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const navigate = useNavigate();

  const isAdmin = user?.role === 'admin' || user?.role === 'gestor';
  const searchInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
      setMessage('');
      setError(false);
    }
  };

  const processCSV = async () => {
    if (!file) {
      setMessage('Por favor, selecione um arquivo CSV.');
      setError(true);
      return;
    }

    if (file.size === 0) {
      setMessage('O arquivo CSV selecionado está vazio.');
      setError(true);
      return;
    }

    if (file.size > MAX_BAIRROS_CSV_BYTES) {
      setMessage('O arquivo CSV excede o limite de 10 MB.');
      setError(true);
      return;
    }

    setLoading(true);
    setMessage('Processando CSV...');
    setError(false);

    try {
      const Papa = (await import('papaparse')).default;
      const reader = new FileReader();
      reader.onload = (e) => {
        const csvString = e.target?.result as string;
        Papa.parse(csvString, {
          header: true,
          skipEmptyLines: true,
          complete: async (results) => {
            const data = results.data as Record<string, string>[];

            let codigoKey = '';
            let bairroKey = '';

            if (data.length > 0) {
              const keys = Object.keys(data[0]);
              codigoKey =
                keys.find(
                  (k) =>
                    k.toLowerCase() === 'idloteamento' ||
                    k.toLowerCase().includes('cód') ||
                    k.toLowerCase().includes('cod')
                ) || keys[0];
              bairroKey =
                keys.find(
                  (k) =>
                    k.toLowerCase() === 'descrloteamento' ||
                    k.toLowerCase().includes('bairro') ||
                    k.toLowerCase().includes('nome')
                ) || keys[1];
            }

            if (!codigoKey || !bairroKey) {
              setMessage('O CSV precisa ter pelo menos duas colunas para código e bairro.');
              setError(true);
              setLoading(false);
              return;
            }

            // Valida todos os registros antes de tocar na base existente (evita apagar bairros com CSV vazio/inválido)
            const validBairros = data
              .map((row) => ({
                codigo: row[codigoKey]?.toString().trim() || '',
                nome: row[bairroKey]?.toString().trim() || '',
              }))
              .filter((item) => Boolean(item.codigo && item.nome));

            if (validBairros.length === 0) {
              setMessage(
                'Nenhum par válido de código e nome de bairro foi encontrado. A base atual foi preservada.'
              );
              setError(true);
              setLoading(false);
              return;
            }

            try {
              setMessage('Excluindo registros antigos...');
              const bairrosRef = collection(db, 'bairros');
              const snapshot = await getDocs(bairrosRef);
              await deleteDocRefsInBatches(snapshot.docs.map((document) => document.ref));

              setMessage('Salvando novos registros...');

              const BATCH_SIZE = 450;
              for (let i = 0; i < validBairros.length; i += BATCH_SIZE) {
                const batch = writeBatch(db);
                validBairros.slice(i, i + BATCH_SIZE).forEach((item) => {
                  const docRef = doc(collection(db, 'bairros'));
                  batch.set(docRef, item);
                });
                await batch.commit();
              }

              setMessage(`Sucesso! ${validBairros.length} bairros foram importados.`);
              setError(false);
              setFile(null);
            } catch (err) {
              console.error(err);
              setMessage('Ocorreu um erro ao salvar no banco de dados.');
              setError(true);
            } finally {
              setLoading(false);
            }
          },
          error: (err: unknown) => {
            console.error(err);
            setMessage('Erro ao ler o arquivo CSV.');
            setError(true);
            setLoading(false);
          },
        });
      };
      reader.onerror = () => {
        setMessage('Erro ao ler o arquivo.');
        setError(true);
        setLoading(false);
      };
      reader.readAsText(file, 'windows-1252');
    } catch (err) {
      console.error(err);
      setMessage('Não foi possível inicializar o leitor de CSV.');
      setError(true);
      setLoading(false);
    }
  };

  const [censos, setCensos] = useState<CimRecord[]>([]);
  const [searchInscricao, setSearchInscricao] = useState('');
  const deferredSearchInscricao = useDeferredValue(searchInscricao);
  const [searchType, setSearchType] = useState('todos');
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(
    null
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(50);

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const renderSortHeader = (
    label: string,
    key: string,
    align: 'left' | 'center' = 'left',
    width?: string
  ) => {
    const isActive = sortConfig?.key === key;
    const ariaSort: 'ascending' | 'descending' | 'none' = isActive
      ? sortConfig.direction === 'asc'
        ? 'ascending'
        : 'descending'
      : 'none';

    return (
      <th
        scope="col"
        aria-sort={ariaSort}
        className={`py-2.5 px-3 font-bold ${align === 'center' ? 'text-center' : 'text-left'} ${width ? width : ''}`}
      >
        <button
          type="button"
          onClick={() => handleSort(key)}
          className={`inline-flex items-center gap-1.5 w-full hover:text-blue-100 transition-colors cursor-pointer ${
            align === 'center' ? 'justify-center' : 'justify-start'
          }`}
        >
          <span>{label}</span>
          <span className="flex flex-col" aria-hidden="true">
            <ChevronUp
              size={11}
              className={`-mb-1 ${isActive && sortConfig.direction === 'asc' ? 'text-white' : 'text-white/40'}`}
            />
            <ChevronDown
              size={11}
              className={`-mt-1 ${isActive && sortConfig.direction === 'desc' ? 'text-white' : 'text-white/40'}`}
            />
          </span>
        </button>
      </th>
    );
  };

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [pdfData, setPdfData] = useState<CimRecord | null>(null);
  const [isPdfProcessing, setIsPdfProcessing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [pageFeedback, setPageFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'deleteSelected' | 'purgeOld' | null>(null);

  const showPageFeedback = (type: 'success' | 'error', text: string) => {
    setPageFeedback({ type, text });
  };

  const processMultipleDocuments = async (docs: CimRecord[], action: 'save' | 'print') => {
    setIsPdfProcessing(true);
    try {
      const [{ default: jsPDF }, { toPng }] = await Promise.all([
        import('jspdf'),
        import('html-to-image'),
      ]);
      const pdf = new jsPDF('p', 'mm', 'a4');

      for (let i = 0; i < docs.length; i++) {
        const data = { ...docs[i] };
        if (!data.dataLevantamentoInput) {
          data.dataLevantamentoInput = new Date().toLocaleDateString('pt-BR');
        }

        setPdfData(data);
        const element = await waitForPdfElementReady();

        const imgData = await toPng(element, {
          backgroundColor: '#ffffff',
          width: 794,
          height: 1123,
          skipFonts: true,
        });

        if (i > 0) pdf.addPage();
        pdf.addImage(imgData, 'PNG', 5, 7, 200, 283);
      }

      const fileName =
        docs.length === 1
          ? `${docs[0].icFolha || '00000'}-${docs[0].icParam || '00'}-${docs[0].icQuadra || '00'}-${docs[0].icLoteCTM || '0000'}-${docs[0].icBloco || '00'}-${docs[0].icEconomia || '000'}.pdf`
          : `Censos_Selecionados_(${docs.length}).pdf`;

      if (action === 'print') {
        pdf.autoPrint();
        const printWin = window.open(pdf.output('bloburl'), '_blank');
        if (!printWin) {
          pdf.save(fileName);
          showPageFeedback(
            'error',
            'O navegador bloqueou a aba de impressão. O PDF foi baixado para você imprimir manualmente.'
          );
        }
      } else {
        pdf.save(fileName);
      }
    } catch (err) {
      console.error('Erro ao processar documentos:', err);
      showPageFeedback('error', 'Houve um erro ao gerar o PDF dos documentos selecionados.');
    } finally {
      setPdfData(null);
      setIsPdfProcessing(false);
    }
  };

  const handlePrintSelected = () => {
    if (selectedIds.length > 0) {
      const selectedDocs = censos.filter((c) => selectedIds.includes(c.id));
      if (selectedDocs.length > 0) {
        processMultipleDocuments(selectedDocs, 'print');
      }
    }
  };

  const handleDownloadSelected = () => {
    if (selectedIds.length > 0) {
      const selectedDocs = censos.filter((c) => selectedIds.includes(c.id));
      if (selectedDocs.length > 0) {
        processMultipleDocuments(selectedDocs, 'save');
      }
    }
  };

  const fetchCensos = async (forceRefresh = false) => {
    setLoading(true);
    setLoadError('');
    try {
      const docs = await getCensosCached(forceRefresh);
      setCensos(docs);
    } catch (err) {
      console.error('Erro ao buscar cadastros:', err);
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os cadastros do CIM.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCensos(false);
  }, []);

  const executeDeleteSelected = async () => {
    if (selectedIds.length === 0) return;
    setLoading(true);
    try {
      const count = selectedIds.length;
      await deleteDocRefsInBatches(selectedIds.map((id) => doc(db, 'censos', id)));
      setCensos((prev) => {
        const next = prev.filter((c) => !selectedIds.includes(c.id));
        setCensosCache(next);
        return next;
      });
      setSelectedIds([]);
      setConfirmAction(null);
      showPageFeedback(
        'success',
        count === 1
          ? 'Cadastro excluído permanentemente.'
          : `${count} cadastros excluídos permanentemente.`
      );
    } catch (err) {
      console.error('Erro ao deletar cadastros:', err);
      showPageFeedback('error', 'Erro ao tentar excluir os cadastros selecionados.');
    } finally {
      setLoading(false);
    }
  };

  const oldRecords = React.useMemo(() => {
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
    return censos.filter((c) => {
      if (!c.dataLevantamento) return false;
      try {
        let millis: number | null = null;
        const ts = c.dataLevantamento;
        if (typeof ts === 'object' && ts !== null && typeof ts.toMillis === 'function') {
          millis = ts.toMillis();
        } else if (typeof ts === 'object' && ts !== null && typeof ts.toDate === 'function') {
          millis = ts.toDate().getTime();
        } else if (typeof ts === 'object' && ts !== null && typeof ts.seconds === 'number') {
          millis = ts.seconds * 1000;
        } else if (typeof ts === 'number') {
          millis = ts;
        } else if (typeof ts === 'string') {
          const parsed = new Date(ts).getTime();
          if (!isNaN(parsed)) millis = parsed;
        }
        if (millis === null || isNaN(millis)) return false;
        return millis < twelveMonthsAgo.getTime();
      } catch {
        return false;
      }
    });
  }, [censos]);

  const hasOldRecords = oldRecords.length > 0;

  const downloadBackup = () => {
    try {
      const blob = new Blob([JSON.stringify(censos, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', url);
      downloadAnchor.setAttribute(
        'download',
        `censo_backup_${new Date().toISOString().slice(0, 10)}.json`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      console.error('Erro ao baixar backup:', err);
      showPageFeedback('error', 'Erro ao gerar arquivo de backup.');
    }
  };

  const executePurgeOldRecords = async () => {
    if (oldRecords.length === 0) return;
    const count = oldRecords.length;
    setLoading(true);
    try {
      await deleteDocRefsInBatches(oldRecords.map((r) => doc(db, 'censos', r.id)));
      setCensos((prev) => {
        const next = prev.filter((c) => !oldRecords.some((or) => or.id === c.id));
        setCensosCache(next);
        return next;
      });
      setConfirmAction(null);
      showPageFeedback('success', `${count} registros antigos foram excluídos da base.`);
    } catch (err) {
      console.error('Erro ao purgar dados antigos:', err);
      showPageFeedback('error', 'Ocorreu um erro ao tentar excluir os registros antigos.');
    } finally {
      setLoading(false);
    }
  };

  const filteredCensos = React.useMemo(() => {
    const result = censos.filter((c) => {
      if (!deferredSearchInscricao) return true;
      const term = deferredSearchInscricao.toLowerCase();

      const inscricaoFull =
        `${c.icFolha || '00000'}-${c.icParam || '00'}-${c.icQuadra || '00'}-${c.icLoteCTM || '0000'}-${c.icBloco || '00'}-${c.icEconomia || '000'}`.toLowerCase();
      const inscricaoAnterior =
        `${c.iaFolha || '00000'}-${c.iaParam || '00'}-${c.iaQuadra || '00'}-${c.iaLoteCTM || '0000'}-${c.iaBloco || '00'}-${c.iaEconomia || '000'}`.toLowerCase();
      const responsavel = (c.responsavel || '').toLowerCase();
      const bairro = (c.bairroLoteamento || '').toLowerCase();
      const endereco = `${c.endereco || ''} ${c.numero || ''}`.toLowerCase();
      const processo = (c.processo || '').toLowerCase();
      const dataFormatada = c.dataLevantamentoInput
        ? String(c.dataLevantamentoInput).split('-').reverse().join('/')
        : '';

      if (searchType === 'cadastral') return inscricaoFull.includes(term);
      if (searchType === 'anterior') return inscricaoAnterior.includes(term);
      if (searchType === 'logradouro') return endereco.includes(term);
      if (searchType === 'bairro') return bairro.includes(term);
      if (searchType === 'usuario') return responsavel.includes(term);
      if (searchType === 'processo') return processo.includes(term);
      if (searchType === 'data') return dataFormatada.includes(term);

      return (
        inscricaoFull.includes(term) ||
        inscricaoAnterior.includes(term) ||
        responsavel.includes(term) ||
        bairro.includes(term) ||
        endereco.includes(term) ||
        processo.includes(term) ||
        dataFormatada.includes(term)
      );
    });

    if (sortConfig !== null) {
      result.sort((a, b) => {
        let aVal = String(a[sortConfig.key] ?? '');
        let bVal = String(b[sortConfig.key] ?? '');

        if (sortConfig.key === 'icFolha') {
          aVal = `${a.icFolha || '00000'}-${a.icParam || '00'}-${a.icQuadra || '00'}-${a.icLoteCTM || '0000'}-${a.icBloco || '00'}-${a.icEconomia || '000'}`;
          bVal = `${b.icFolha || '00000'}-${b.icParam || '00'}-${b.icQuadra || '00'}-${b.icLoteCTM || '0000'}-${b.icBloco || '00'}-${b.icEconomia || '000'}`;
        } else if (sortConfig.key === 'iaFolha') {
          aVal = `${a.iaFolha || '00000'}-${a.iaParam || '00'}-${a.iaQuadra || '00'}-${a.iaLoteCTM || '0000'}-${a.iaBloco || '00'}-${a.iaEconomia || '000'}`;
          bVal = `${b.iaFolha || '00000'}-${b.iaParam || '00'}-${b.iaQuadra || '00'}-${b.iaLoteCTM || '0000'}-${b.iaBloco || '00'}-${b.iaEconomia || '000'}`;
        } else if (sortConfig.key === 'endereco') {
          aVal = `${a.endereco || ''} ${a.numero || ''}`.trim();
          bVal = `${b.endereco || ''} ${b.numero || ''}`.trim();
        } else if (sortConfig.key === 'dataLevantamentoInput') {
          aVal = a.dataLevantamentoInput || '0000-00-00';
          bVal = b.dataLevantamentoInput || '0000-00-00';
        }

        const cmp = aVal.localeCompare(bVal, 'pt-BR', { numeric: true });
        return sortConfig.direction === 'asc' ? cmp : -cmp;
      });
    }

    return result;
  }, [censos, deferredSearchInscricao, searchType, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(filteredCensos.length / itemsPerPage));
  const paginatedCensos = filteredCensos.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleDownloadCSV = async () => {
    if (filteredCensos.length === 0) return;

    try {
      const Papa = (await import('papaparse')).default;
      const dataToExport = filteredCensos.map((c) => {
        const row: Record<string, unknown> = {};
        Object.entries(c).forEach(([key, val]) => {
          if (key === 'dataLevantamento' && val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
            row[key] = (val as { toDate: () => Date }).toDate().toISOString();
          } else if (typeof val === 'string') {
            row[key] = sanitizeSpreadsheetCell(val);
          } else {
            row[key] = val;
          }
        });
        return row;
      });

      const csvStr = Papa.unparse(dataToExport);
      const blob = new Blob(['\uFEFF' + csvStr], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `censos_export_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      console.error('Erro ao exportar CSV do CIM:', err);
      showPageFeedback('error', 'Não foi possível gerar o arquivo CSV. Tente novamente.');
    }
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [searchInscricao, searchType, sortConfig, itemsPerPage, censos.length]);

  const closeUploadModal = () => {
    setShowUploadModal(false);
    setFile(null);
    setMessage('');
  };

  return (
    <div className="animate-fade-up">
      <CimSubNav />

      <div className="space-y-4">
            {pageFeedback && (
              <div
                role={pageFeedback.type === 'error' ? 'alert' : 'status'}
                aria-live="polite"
                className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2 ${
                  pageFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <span>{pageFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setPageFeedback(null)}
                  aria-label="Fechar aviso"
                  className="touch-icon-btn min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center rounded-md hover:bg-black/5 cursor-pointer"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}

            {loadError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-3"
              >
                <span className="font-semibold">{loadError}</span>
                <button
                  type="button"
                  onClick={() => fetchCensos(true)}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer"
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>Tentar novamente</span>
                </button>
              </div>
            )}

            {/* Alerta de Retenção de Dados (12 Meses) - Apenas Admin */}
            {isAdmin && hasOldRecords && (
              <section
                aria-label="Alerta de retenção de dados"
                className="bg-amber-50 border border-amber-300 rounded-xl p-4 mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="text-amber-700 shrink-0 mt-0.5" size={20} aria-hidden="true" />
                  <div>
                    <h2 className="font-bold text-amber-900 text-sm">Alerta de Retenção de Dados</h2>
                    <p className="text-xs text-amber-900 mt-0.5">
                      Existem <strong className="tabular-nums">{oldRecords.length}</strong> registros
                      ativos com mais de 12 meses no banco de dados. Para garantir a conformidade e
                      performance do banco, faça o download do backup e limpe os registros antigos.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <button
                    onClick={downloadBackup}
                    type="button"
                    className="min-h-[44px] sm:min-h-[36px] bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 px-3.5 py-1.5 rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    Baixar Backup
                  </button>
                  <button
                    onClick={() => setConfirmAction('purgeOld')}
                    type="button"
                    className="min-h-[44px] sm:min-h-[36px] bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    Excluir Antigos
                  </button>
                </div>
              </section>
            )}

            {/* Table Toolbar — ações globais separadas das ações sobre seleção */}
            <div
              data-print-hide="true"
              className="bg-white border border-slate-200 border-b-0 rounded-t-xl p-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                {/* Grupo 1: Ações globais da base */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => navigate(`${CIM_BASE_PATH}/form`)}
                    aria-label="Novo Cadastro"
                    title="Novo Cadastro"
                    className="min-h-[44px] sm:min-h-[36px] min-w-[44px] sm:min-w-[36px] bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 rounded-lg shadow-xs transition inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Plus size={16} aria-hidden="true" />
                    <span>Novo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fetchCensos(true)}
                    aria-label="Atualizar lista de cadastros"
                    title="Atualizar Lista"
                    className="touch-icon-btn min-h-[44px] sm:min-h-[36px] min-w-[44px] sm:min-w-[36px] bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 p-2 rounded-lg shadow-xs transition inline-flex items-center justify-center cursor-pointer"
                  >
                    <RefreshCw size={16} aria-hidden="true" className={loading ? 'animate-spin' : ''} />
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadCSV}
                    className="min-h-[44px] sm:min-h-[36px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-lg shadow-xs transition inline-flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
                    title="Baixar Dados em CSV"
                  >
                    <Database size={14} aria-hidden="true" />
                    <span>Exportar CSV</span>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setShowUploadModal(true)}
                      className="min-h-[44px] sm:min-h-[36px] bg-brand-dark hover:bg-brand-darker text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                      title="Importar Bairros (CSV)"
                    >
                      <UploadCloud size={14} aria-hidden="true" />
                      <span>Importar Bairros</span>
                    </button>
                  )}
                </div>

                <div className="h-6 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />

                {/* Grupo 2: Ações sobre itens selecionados */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedIds.length > 0 ? (
                    <span className="px-2 py-1 rounded-md bg-blue-50 border border-blue-200 text-brand-dark text-[11px] font-bold tabular-nums">
                      {selectedIds.length} {selectedIds.length === 1 ? 'selecionado' : 'selecionados'}
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-600 hidden sm:inline">
                      Selecione linhas:
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={selectedIds.length === 0}
                    onClick={() => {
                      if (selectedIds.length === 1) {
                        navigate(`${CIM_BASE_PATH}/form?id=${selectedIds[0]}`);
                      } else if (selectedIds.length > 1) {
                        navigate(`${CIM_BASE_PATH}/form?ids=${selectedIds.join(',')}`);
                      }
                    }}
                    aria-label="Editar cadastro(s) selecionado(s)"
                    title="Editar Selecionado(s)"
                    className={`touch-icon-btn min-h-[44px] sm:min-h-[36px] min-w-[44px] sm:min-w-[36px] p-2 rounded-lg border shadow-xs transition inline-flex items-center justify-center ${
                      selectedIds.length === 0
                        ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 cursor-pointer'
                    }`}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    disabled={selectedIds.length === 0 || isPdfProcessing}
                    onClick={handlePrintSelected}
                    aria-label="Imprimir FAC selecionada(s) em PDF"
                    title="Imprimir FAC (PDF)"
                    className={`touch-icon-btn min-h-[44px] sm:min-h-[36px] min-w-[44px] sm:min-w-[36px] p-2 rounded-lg border shadow-xs transition inline-flex items-center justify-center ${
                      selectedIds.length === 0 || isPdfProcessing
                        ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 cursor-pointer'
                    }`}
                  >
                    <Printer size={16} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    disabled={selectedIds.length === 0 || isPdfProcessing}
                    onClick={handleDownloadSelected}
                    aria-label="Baixar FAC selecionada(s) em PDF"
                    title="Baixar FAC (PDF)"
                    className={`touch-icon-btn min-h-[44px] sm:min-h-[36px] min-w-[44px] sm:min-w-[36px] p-2 rounded-lg border shadow-xs transition inline-flex items-center justify-center ${
                      selectedIds.length === 0 || isPdfProcessing
                        ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 cursor-pointer'
                    }`}
                  >
                    <Download size={16} aria-hidden="true" />
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      disabled={selectedIds.length === 0 || loading}
                      onClick={() => setConfirmAction('deleteSelected')}
                      aria-label="Excluir cadastro(s) selecionado(s)"
                      title="Excluir Selecionado(s)"
                      className={`touch-icon-btn min-h-[44px] sm:min-h-[36px] min-w-[44px] sm:min-w-[36px] p-2 rounded-lg border shadow-xs transition inline-flex items-center justify-center ${
                        selectedIds.length === 0 || loading
                          ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                          : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 cursor-pointer'
                      }`}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Search Bar */}
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <label htmlFor="admin-search-type" className="sr-only">
                  Filtrar por campo
                </label>
                <select
                  id="admin-search-type"
                  value={searchType}
                  onChange={(e) => setSearchType(e.target.value)}
                  className="min-h-[44px] sm:min-h-[36px] bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-base sm:text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <option value="todos">Todos os Campos</option>
                  <option value="cadastral">Inscrição Cadastral</option>
                  <option value="anterior">Inscrição Anterior</option>
                  <option value="logradouro">Logradouro</option>
                  <option value="bairro">Bairro</option>
                  <option value="usuario">Usuário</option>
                  <option value="data">Data</option>
                  <option value="processo">Processo</option>
                </select>

                <div className="relative flex-1 sm:flex-initial">
                  <label htmlFor="admin-search-input" className="sr-only">
                    Pesquisar cadastros
                  </label>
                  <input
                    ref={searchInputRef}
                    id="admin-search-input"
                    type="search"
                    placeholder="Digite uma palavra..."
                    value={searchInscricao}
                    onChange={(e) => setSearchInscricao(e.target.value)}
                    className="min-h-[44px] sm:min-h-[36px] bg-white border border-slate-300 rounded-lg pl-3 pr-10 py-1.5 text-base sm:text-xs font-medium text-slate-800 placeholder:text-slate-500 focus:border-brand-primary w-full sm:w-52"
                  />
                  {searchInscricao ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInscricao('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Limpar pesquisa"
                      title="Limpar pesquisa"
                      className="absolute inset-y-0 right-0 px-2.5 flex items-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => searchInputRef.current?.focus()}
                      aria-label="Focar campo de pesquisa"
                      title="Pesquisar"
                      className="absolute inset-y-0 right-0 px-2.5 flex items-center text-slate-500 hover:text-brand-dark cursor-pointer"
                    >
                      <Search size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Table Container */}
            <div className="bg-white border border-slate-200 rounded-b-xl overflow-hidden flex flex-col shadow-xs">
              {filteredCensos.length === 0 ? (
                <div className="text-center text-slate-600 py-12 text-sm">
                  {loading ? 'Carregando cadastros...' : 'Nenhum cadastro encontrado.'}
                </div>
              ) : (
                <>
                  {/* Visualização Mobile em Cartões Empilhados (< md) — sem dependência de duplo clique */}
                  <div className="md:hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                      <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={
                            selectedIds.length === paginatedCensos.length &&
                            paginatedCensos.length > 0
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds(paginatedCensos.map((c) => c.id));
                            } else {
                              setSelectedIds([]);
                            }
                          }}
                          className="w-4 h-4 rounded accent-brand-primary cursor-pointer"
                        />
                        <span>Selecionar página ({paginatedCensos.length})</span>
                      </label>
                      {selectedIds.length > 0 && (
                        <span className="text-brand-dark font-bold tabular-nums">
                          {selectedIds.length} marcado(s)
                        </span>
                      )}
                    </div>

                    <ul className="divide-y divide-slate-200" aria-label="Lista de cadastros CIM">
                      {paginatedCensos.map((censo) => {
                        const isChecked = selectedIds.includes(censo.id);
                        const inscricaoCadastral = `${censo.icFolha || '00000'}-${censo.icParam || '00'}-${censo.icQuadra || '00'}-${censo.icLoteCTM || '0000'}-${censo.icBloco || '00'}-${censo.icEconomia || '000'}`;
                        const inscricaoAnterior = `${censo.iaFolha || '00000'}-${censo.iaParam || '00'}-${censo.iaQuadra || '00'}-${censo.iaLoteCTM || '0000'}-${censo.iaBloco || '00'}-${censo.iaEconomia || '000'}`;
                        const enderecoCompleto =
                          `${censo.endereco || ''} ${censo.numero || ''}`.trim() || '—';
                        const dataBr = censo.dataLevantamentoInput
                          ? String(censo.dataLevantamentoInput).split('-').reverse().join('/')
                          : '—';

                        return (
                          <li
                            key={censo.id}
                            className={`cv-auto-card p-4 space-y-2.5 transition-colors ${
                              isChecked ? 'bg-blue-50/60' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <label className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] -ml-2 -mt-1.5 cursor-pointer shrink-0">
                                  <input
                                    type="checkbox"
                                    aria-label={`Selecionar inscrição ${inscricaoCadastral}`}
                                    checked={isChecked}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedIds((prev) => [...prev, censo.id]);
                                      } else {
                                        setSelectedIds((prev) =>
                                          prev.filter((id) => id !== censo.id)
                                        );
                                      }
                                    }}
                                    className="w-4 h-4 accent-brand-primary rounded cursor-pointer"
                                  />
                                </label>
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => navigate(`${CIM_BASE_PATH}/form?id=${censo.id}`)}
                                    className="text-left font-mono font-bold text-sm text-brand-dark hover:underline tabular-nums break-all cursor-pointer"
                                  >
                                    {inscricaoCadastral}
                                  </button>
                                  <p className="font-mono text-[11px] text-slate-500 tabular-nums mt-0.5">
                                    Ant.: {inscricaoAnterior}
                                  </p>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => navigate(`${CIM_BASE_PATH}/form?id=${censo.id}`)}
                                className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-blue-50 text-xs font-bold text-brand-dark shrink-0 cursor-pointer"
                              >
                                <Pencil size={13} aria-hidden="true" />
                                <span>Editar</span>
                              </button>
                            </div>

                            <div className="text-xs space-y-1 pl-8">
                              <p className="font-semibold text-slate-800 uppercase">
                                {enderecoCompleto}
                              </p>
                              <p className="font-bold text-brand-dark uppercase text-[11px]">
                                {censo.bairroLoteamento || '—'}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 pt-0.5">
                                <span>{censo.responsavel || '—'}</span>
                                <span className="font-mono tabular-nums">{dataBr}</span>
                                {censo.processo && (
                                  <span className="font-mono">Proc.: {censo.processo}</span>
                                )}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Tabela Densa para Tablet/Desktop (md+) */}
                  <div className="hidden md:block p-0 overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700 border-collapse">
                    <thead className="bg-brand-dark text-white">
                      <tr className="divide-x divide-white/15">
                        <th scope="col" className="py-2 px-2 text-center w-11">
                          <label className="inline-flex items-center justify-center min-w-[32px] min-h-[32px] cursor-pointer">
                            <input
                              type="checkbox"
                              aria-label="Selecionar todos os cadastros desta página"
                              checked={
                                selectedIds.length === paginatedCensos.length &&
                                paginatedCensos.length > 0
                              }
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedIds(paginatedCensos.map((c) => c.id));
                                } else {
                                  setSelectedIds([]);
                                }
                              }}
                              className="w-4 h-4 rounded accent-brand-primary cursor-pointer"
                            />
                          </label>
                        </th>
                        {renderSortHeader('Inscrição Cadastral', 'icFolha')}
                        {renderSortHeader('Inscrição Anterior', 'iaFolha')}
                        {renderSortHeader('Logradouro', 'endereco')}
                        {renderSortHeader('Bairro', 'bairroLoteamento')}
                        {renderSortHeader('Usuário', 'responsavel')}
                        {renderSortHeader('Data', 'dataLevantamentoInput', 'center', 'w-28')}
                        {renderSortHeader('Processo', 'processo')}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {paginatedCensos.map((censo, idx) => {
                        const isChecked = selectedIds.includes(censo.id);
                        const inscricaoCadastral = `${censo.icFolha || '00000'}-${censo.icParam || '00'}-${censo.icQuadra || '00'}-${censo.icLoteCTM || '0000'}-${censo.icBloco || '00'}-${censo.icEconomia || '000'}`;
                        const inscricaoAnterior = `${censo.iaFolha || '00000'}-${censo.iaParam || '00'}-${censo.iaQuadra || '00'}-${censo.iaLoteCTM || '0000'}-${censo.iaBloco || '00'}-${censo.iaEconomia || '000'}`;

                        return (
                          <tr
                            key={censo.id}
                            onDoubleClick={() => navigate(`${CIM_BASE_PATH}/form?id=${censo.id}`)}
                            className={`hover:bg-blue-50/40 transition-colors divide-x divide-slate-100 ${
                              isChecked
                                ? 'bg-blue-50/60'
                                : idx % 2 === 0
                                  ? 'bg-white'
                                  : 'bg-slate-50/40'
                            }`}
                            title="Duplo clique para editar"
                          >
                            <td className="py-1.5 px-2 text-center whitespace-nowrap">
                              <label className="inline-flex items-center justify-center min-w-[32px] min-h-[32px] cursor-pointer">
                                <input
                                  type="checkbox"
                                  aria-label={`Selecionar inscrição ${inscricaoCadastral}`}
                                  checked={isChecked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedIds((prev) => [...prev, censo.id]);
                                    } else {
                                      setSelectedIds((prev) => prev.filter((id) => id !== censo.id));
                                    }
                                  }}
                                  className="w-4 h-4 accent-brand-primary border-slate-300 rounded cursor-pointer"
                                />
                              </label>
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => navigate(`${CIM_BASE_PATH}/form?id=${censo.id}`)}
                                className="font-bold text-brand-dark hover:underline font-mono tracking-tight text-[11px] tabular-nums cursor-pointer"
                                aria-label={`Editar inscrição ${inscricaoCadastral}`}
                              >
                                {inscricaoCadastral}
                              </button>
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-700 font-mono tracking-tight text-[11px] tabular-nums whitespace-nowrap">
                              {inscricaoAnterior}
                            </td>
                            <td
                              className="py-2 px-3 font-medium text-slate-800 uppercase max-w-[260px] truncate"
                              title={`${censo.endereco || ''} ${censo.numero || ''}`}
                            >
                              {`${censo.endereco || ''} ${censo.numero || ''}`.trim() || '-'}
                            </td>
                            <td
                              className="py-2 px-3 font-bold text-brand-dark uppercase max-w-[180px] truncate"
                              title={censo.bairroLoteamento}
                            >
                              {censo.bairroLoteamento || '-'}
                            </td>
                            <td
                              className="py-2 px-3 font-medium text-slate-700 max-w-[160px] truncate"
                              title={censo.responsavel}
                            >
                              {censo.responsavel || '-'}
                            </td>
                            <td className="py-2 px-3 text-center text-slate-700 tabular-nums whitespace-nowrap">
                              {censo.dataLevantamentoInput
                                ? String(censo.dataLevantamentoInput).split('-').reverse().join('/')
                                : '-'}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-700 whitespace-nowrap">
                              {censo.processo || '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                </>
              )}

              {/* Pagination footer bar */}
              <div
                data-print-hide="true"
                className="bg-slate-50 border-t border-slate-200 px-3 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-slate-700"
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label="Página anterior"
                    className="touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center bg-white border border-slate-300 rounded-md shadow-2xs hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft size={15} aria-hidden="true" />
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter((p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
                    .map((p, i, arr) => (
                      <React.Fragment key={p}>
                        {i > 0 && arr[i - 1] !== p - 1 && (
                          <span className="px-1.5 text-slate-500">...</span>
                        )}
                        <button
                          type="button"
                          onClick={() => setCurrentPage(p)}
                          aria-label={`Ir para página ${p}`}
                          aria-current={currentPage === p ? 'page' : undefined}
                          className={`touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] px-2 border rounded-md shadow-2xs tabular-nums cursor-pointer ${
                            currentPage === p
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
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Próxima página"
                    className="touch-icon-btn min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center bg-white border border-slate-300 rounded-md shadow-2xs hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="items-per-page" className="text-slate-600">
                      Exibir
                    </label>
                    <select
                      id="items-per-page"
                      value={itemsPerPage}
                      onChange={(e) => setItemsPerPage(Number(e.target.value))}
                      className="min-h-[40px] sm:min-h-[32px] bg-white border border-slate-300 rounded-md px-2 py-1 text-slate-800 cursor-pointer"
                    >
                      <option value={12}>12</option>
                      <option value={24}>24</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                    <span className="text-slate-600">por página</span>
                  </div>
                  <div className="h-4 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />
                  <span aria-live="polite" className="tabular-nums">
                    Total de registros: <strong>{filteredCensos.length}</strong>
                  </span>
                </div>
              </div>
            </div>
      </div>

      {/* CSV Import Modal (Only for Admins) */}
      <Modal
        open={showUploadModal && isAdmin}
        onClose={closeUploadModal}
        closeDisabled={loading}
        closeLabel="Fechar modal de importação"
        headerTone="brand"
        maxWidthClass="max-w-md"
        title="Importar Base de Bairros"
        icon={<Database size={18} aria-hidden="true" />}
        footer={
          <>
            <button
              type="button"
              disabled={loading}
              onClick={closeUploadModal}
              className="min-h-[44px] sm:min-h-[38px] px-4 py-2 border border-slate-300 rounded-xl bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={processCSV}
              disabled={loading || !file}
              className={`min-h-[44px] sm:min-h-[38px] py-2 px-4 rounded-xl font-bold text-xs transition-colors inline-flex items-center justify-center gap-2 ${
                loading || !file
                  ? 'bg-slate-200 text-slate-600 cursor-not-allowed'
                  : 'bg-brand-dark text-white hover:bg-brand-darker shadow-xs cursor-pointer'
              }`}
            >
              {loading ? 'Processando...' : 'Confirmar Importação'}
            </button>
          </>
        }
      >
        <div className="text-xs">
          <p className="text-slate-700 mb-4 font-medium">
            Selecione um arquivo <strong>CSV</strong> com as colunas{' '}
            <strong>&ldquo;Código&rdquo;</strong> e <strong>&ldquo;Bairro&rdquo;</strong> para
            atualizar a base de dados.
          </p>

          <div className="border-2 border-dashed border-slate-300 focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/25 rounded-xl p-5 flex flex-col items-center justify-center hover:bg-slate-50 transition-colors mb-4">
            <input
              type="file"
              accept=".csv"
              id="csv-upload-modal"
              className="sr-only"
              onChange={handleFileChange}
            />
            <label
              htmlFor="csv-upload-modal"
              className="cursor-pointer flex flex-col items-center text-center w-full py-2"
            >
              <UploadCloud size={28} className="text-slate-500 mb-2" aria-hidden="true" />
              <span className="font-semibold text-brand-primary break-all max-w-[260px] text-center">
                {file ? file.name : 'Selecionar arquivo CSV'}
              </span>
            </label>
          </div>

          {message && (
            <div
              role={error ? 'alert' : 'status'}
              className={`p-3 rounded-xl flex items-start gap-2 ${
                error
                  ? 'bg-rose-50 text-rose-800 border border-rose-200'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              }`}
            >
              {error ? (
                <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <CheckCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <p className="font-semibold">{message}</p>
            </div>
          )}
        </div>
      </Modal>

      {/* Diálogo acessível de confirmação (exclusão / purga) */}
      <ConfirmDialog
        open={confirmAction === 'deleteSelected'}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeDeleteSelected}
        busy={loading}
        title="Excluir cadastros selecionados"
        confirmLabel="Excluir permanentemente"
        description={
          selectedIds.length === 1
            ? 'Tem certeza que deseja excluir permanentemente o cadastro selecionado? Esta ação não poderá ser desfeita.'
            : `Tem certeza que deseja excluir permanentemente os ${selectedIds.length} cadastros selecionados? Esta ação não poderá ser desfeita.`
        }
      />

      <ConfirmDialog
        open={confirmAction === 'purgeOld'}
        onClose={() => setConfirmAction(null)}
        onConfirm={executePurgeOldRecords}
        busy={loading}
        title="Excluir registros com mais de 12 meses"
        confirmLabel={`Excluir ${oldRecords.length} registros antigos`}
        description={`Você está prestes a excluir definitivamente ${oldRecords.length} cadastros antigos (com mais de 12 meses).\n\nRecomendamos efetuar o download do backup antes de confirmar esta operação.`}
      />

      {/* Hidden PdfTemplate wrapper for generating PDFs */}
      {pdfData && (
        <div
          aria-hidden="true"
          className="fixed left-[-9999px] top-0 pointer-events-none opacity-0 overflow-hidden"
        >
          <PdfTemplate data={pdfData} />
        </div>
      )}
    </div>
  );
};

export default Admin;
