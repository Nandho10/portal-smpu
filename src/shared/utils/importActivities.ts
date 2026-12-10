import type {
  ActivityInput,
  ActivityStatus,
  DepartmentId,
  ExtraColumnDefinition,
} from '../../core/types';
import { getLocalIsoDate } from './date';

const MAX_IMPORT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_IMPORT_ROWS = 5000;

function isValidIsoDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export interface ParsedImportResult {
  rows: ActivityInput[];
  skipped: number;
  sheetName: string;
}

function normalizeHeader(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

function parseStatus(raw: string): ActivityStatus {
  const norm = normalizeHeader(raw);
  if (norm.includes('CONCLU') || norm.includes('FINALIZ')) return 'concluida';
  if (norm.includes('PEND')) return 'pendente';
  if (norm.includes('ARQUIV')) return 'arquivada';
  return 'em_andamento';
}

function parseDateToIso(value: unknown): string {
  const today = getLocalIsoDate();
  if (value === null || value === undefined || value === '') return today;

  // Número serial do Excel (dias desde 1899-12-30)
  if (typeof value === 'number' && value > 20000 && value < 80000) {
    const utcMs = Math.round((value - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return getLocalIsoDate(value);
  }

  const str = String(value).trim();
  if (!str) return today;

  // YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    return isValidIsoDate(y, m, d) ? str : today;
  }

  // DD/MM/YYYY ou DD-MM-YYYY
  const brMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (brMatch) {
    const dayNum = Number(brMatch[1]);
    const monthNum = Number(brMatch[2]);
    const yearNum = Number(brMatch[3].length === 2 ? `20${brMatch[3]}` : brMatch[3]);
    if (isValidIsoDate(yearNum, monthNum, dayNum)) {
      return `${String(yearNum).padStart(4, '0')}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    }
    return today;
  }

  return today;
}

function mapColumnKey(header: string): string | null {
  const h = normalizeHeader(header);
  if (!h) return null;
  if (h.includes('ENTREGA')) return 'dataEntrega';
  if (h === 'DATA' || h.startsWith('DATA ')) return 'data';
  if (h.includes('ATIVIDADE') || h.includes('TAREFA') || h.includes('DEMANDA') || h === 'TIPO') {
    return 'atividade';
  }
  if (h.includes('ORIGEM')) return 'origem';
  if (h.includes('NUMERO') || h.includes('PROTOCOLO') || h.includes('PROCESSO')) return 'numero';
  if (h.includes('INSCRICAO') || h.includes('CADASTRO')) return 'inscricao';
  if (h.includes('FUNCIONARIO') || h.includes('SERVIDOR') || h.includes('RESPONSAVEL')) {
    return 'funcionarioNome';
  }
  if (h.includes('STATUS') || h.includes('SITUACAO')) return 'status';
  if (h.includes('DESCRICAO') || h.includes('DETALHE')) return 'descricao';
  if (h.includes('OBSERVA') || h === 'OBS') return 'observacoes';
  return null;
}

/**
 * Lê um arquivo .xlsx, .xls ou .csv e converte para ActivityInput[],
 * detectando automaticamente a linha de cabeçalho (mesmo quando há uma linha
 * de título como "REGISTROS DE ATIVIDADES" na linha 1).
 */
export async function parseActivitiesFile(
  file: File,
  departmentId: DepartmentId,
  fallbackUser: { uid: string; nome: string },
  extraColumns: ExtraColumnDefinition[] = [],
  departmentUsers: Array<{ uid: string; nome: string }> = []
): Promise<ParsedImportResult> {
  if (file.size === 0) {
    throw new Error('O arquivo selecionado está vazio.');
  }

  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('O arquivo excede o limite de 15 MB. Divida a planilha em partes menores.');
  }

  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  let workbook: ReturnType<typeof XLSX.read>;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch {
    throw new Error(
      'Não foi possível ler a planilha. Verifique se o arquivo não está corrompido ou protegido por senha.'
    );
  }
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Nenhuma aba encontrada na planilha.');
  }

  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  if (matrix.length === 0) {
    throw new Error('A planilha está vazia.');
  }

  const extraByNormHeader = new Map<string, string>();
  extraColumns.forEach((col) => {
    extraByNormHeader.set(normalizeHeader(col.label), col.key);
    extraByNormHeader.set(normalizeHeader(col.key), col.key);
  });

  // Encontra a primeira linha (até a 10ª) que contenha pelo menos 2 cabeçalhos reconhecidos
  let headerRowIndex = -1;
  let columnMap: Record<number, string> = {};
  let extraColumnMap: Record<number, string> = {};

  for (let r = 0; r < Math.min(matrix.length, 10); r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;
    const candidate: Record<number, string> = {};
    const extraCandidate: Record<number, string> = {};
    row.forEach((cell, colIdx) => {
      const cellStr = String(cell ?? '');
      const mapped = mapColumnKey(cellStr);
      if (mapped) {
        candidate[colIdx] = mapped;
      } else {
        const extraKey = extraByNormHeader.get(normalizeHeader(cellStr));
        if (extraKey) extraCandidate[colIdx] = extraKey;
      }
    });
    if (Object.keys(candidate).length >= 2) {
      headerRowIndex = r;
      columnMap = candidate;
      extraColumnMap = extraCandidate;
      break;
    }
  }

  if (headerRowIndex === -1) {
    throw new Error(
      'Não foi possível identificar os cabeçalhos (ex.: DATA, ATIVIDADE, ORIGEM, NÚMERO, INSCRIÇÃO, FUNCIONÁRIO).'
    );
  }

  const userByNormName = new Map<string, { uid: string; nome: string }>();
  departmentUsers.forEach((u) => {
    const key = u.nome.trim().toLowerCase();
    if (key && !userByNormName.has(key)) userByNormName.set(key, u);
  });

  const rows: ActivityInput[] = [];
  let skipped = 0;

  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const rawRow = matrix[r];
    if (!Array.isArray(rawRow)) continue;

    const extracted: Record<string, unknown> = {};
    Object.entries(columnMap).forEach(([colIdxStr, field]) => {
      extracted[field] = rawRow[Number(colIdxStr)];
    });

    const customFields: Record<string, string> = {};
    Object.entries(extraColumnMap).forEach(([colIdxStr, extraKey]) => {
      const val = String(rawRow[Number(colIdxStr)] ?? '').trim();
      if (val) customFields[extraKey] = val;
    });

    const atividade = String(extracted.atividade ?? '').trim();
    const numero = String(extracted.numero ?? '').trim();
    const inscricao = String(extracted.inscricao ?? '').trim();
    const descricao = String(extracted.descricao ?? '').trim();

    // Ignora linhas totalmente em branco
    if (!atividade && !numero && !inscricao && !descricao) {
      continue;
    }

    if (!atividade) {
      skipped++;
      continue;
    }

    const funcionarioNome = String(extracted.funcionarioNome ?? '').trim() || fallbackUser.nome;
    const normNome = funcionarioNome.toLowerCase();
    const matchedUser =
      userByNormName.get(normNome) ||
      (normNome === fallbackUser.nome.trim().toLowerCase() ? fallbackUser : undefined);

    if (rows.length >= MAX_IMPORT_ROWS) {
      throw new Error(
        `A planilha ultrapassa o limite de ${MAX_IMPORT_ROWS.toLocaleString('pt-BR')} registros por importação. Divida o arquivo em lotes menores.`
      );
    }

    const parsedStatus: ActivityStatus = extracted.status
      ? parseStatus(String(extracted.status))
      : 'concluida';
    const rawDelivery = extracted.dataEntrega;
    const dataEntrega =
      rawDelivery !== null && rawDelivery !== undefined && String(rawDelivery).trim() !== ''
        ? parseDateToIso(rawDelivery)
        : parsedStatus === 'concluida'
          ? parseDateToIso(extracted.data)
          : '';

    rows.push({
      departmentId,
      data: parseDateToIso(extracted.data),
      ...(dataEntrega ? { dataEntrega } : {}),
      atividade,
      origem: String(extracted.origem ?? '').trim(),
      numero,
      inscricao,
      funcionarioId: matchedUser ? matchedUser.uid : '',
      funcionarioNome: matchedUser ? matchedUser.nome : funcionarioNome,
      status: parsedStatus,
      descricao,
      observacoes: String(extracted.observacoes ?? '').trim(),
      customFields,
    });
  }

  return { rows, skipped, sheetName };
}
