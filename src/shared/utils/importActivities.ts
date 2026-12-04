import type { ActivityInput, ActivityStatus, DepartmentId } from '../../core/types';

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
  const today = new Date().toISOString().slice(0, 10);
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
    return value.toISOString().slice(0, 10);
  }

  const str = String(value).trim();
  if (!str) return today;

  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  // DD/MM/YYYY ou DD-MM-YYYY
  const brMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (brMatch) {
    const day = brMatch[1].padStart(2, '0');
    const month = brMatch[2].padStart(2, '0');
    const year = brMatch[3].length === 2 ? `20${brMatch[3]}` : brMatch[3];
    return `${year}-${month}-${day}`;
  }

  return today;
}

function mapColumnKey(header: string): string | null {
  const h = normalizeHeader(header);
  if (!h) return null;
  if (h === 'DATA' || h.startsWith('DATA ')) return 'data';
  if (h.includes('ATIVIDADE') || h.includes('DEMANDA') || h === 'TIPO') return 'atividade';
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
  fallbackUser: { uid: string; nome: string }
): Promise<ParsedImportResult> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Nenhuma aba encontrada na planilha.');
  }

  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  if (matrix.length === 0) {
    throw new Error('A planilha está vazia.');
  }

  // Encontra a primeira linha (até a 10ª) que contenha pelo menos 2 cabeçalhos reconhecidos
  let headerRowIndex = -1;
  let columnMap: Record<number, string> = {};

  for (let r = 0; r < Math.min(matrix.length, 10); r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;
    const candidate: Record<number, string> = {};
    row.forEach((cell, colIdx) => {
      const mapped = mapColumnKey(String(cell ?? ''));
      if (mapped) candidate[colIdx] = mapped;
    });
    if (Object.keys(candidate).length >= 2) {
      headerRowIndex = r;
      columnMap = candidate;
      break;
    }
  }

  if (headerRowIndex === -1) {
    throw new Error(
      'Não foi possível identificar os cabeçalhos (ex.: DATA, ATIVIDADE, ORIGEM, NÚMERO, INSCRIÇÃO, FUNCIONÁRIO).'
    );
  }

  const rows: ActivityInput[] = [];
  let skipped = 0;

  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const rawRow = matrix[r];
    if (!Array.isArray(rawRow)) continue;

    const extracted: Record<string, unknown> = {};
    Object.entries(columnMap).forEach(([colIdxStr, field]) => {
      extracted[field] = rawRow[Number(colIdxStr)];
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

    rows.push({
      departmentId,
      data: parseDateToIso(extracted.data),
      atividade,
      origem: String(extracted.origem ?? '').trim(),
      numero,
      inscricao,
      funcionarioId: funcionarioNome === fallbackUser.nome ? fallbackUser.uid : '',
      funcionarioNome,
      status: extracted.status ? parseStatus(String(extracted.status)) : 'concluida',
      descricao,
      observacoes: String(extracted.observacoes ?? '').trim(),
      customFields: {},
    });
  }

  return { rows, skipped, sheetName };
}
