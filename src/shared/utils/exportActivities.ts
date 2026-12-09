import {
  ACTIVITY_STATUS_META,
  type ActivityRecord,
  type ExtraColumnDefinition,
} from '../../core/types';
import { getLocalIsoDate } from './date';

function formatDateBr(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Neutraliza injeção de fórmulas em planilhas (Excel/LibreOffice) quando o texto
 * inicia com =, +, -, @, TAB ou CR, preservando números negativos puros apenas se necessário.
 */
export function sanitizeSpreadsheetCell(value: string): string {
  const str = String(value ?? '');
  if (!str) return '';
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function buildExportRows(
  records: ActivityRecord[],
  extraColumns: ExtraColumnDefinition[]
): Record<string, string>[] {
  return records.map((row) => {
    const base: Record<string, string> = {
      DATA: formatDateBr(row.data),
      'DATA ENTREGA': formatDateBr(row.dataEntrega || ''),
      TAREFA: sanitizeSpreadsheetCell(row.atividade),
      ORIGEM: sanitizeSpreadsheetCell(row.origem),
      NÚMERO: sanitizeSpreadsheetCell(row.numero),
      INSCRIÇÃO: sanitizeSpreadsheetCell(row.inscricao),
      SERVIDOR: sanitizeSpreadsheetCell(row.funcionarioNome),
      STATUS: ACTIVITY_STATUS_META[row.status]?.label || row.status,
      DESCRIÇÃO: sanitizeSpreadsheetCell(row.descricao),
      OBSERVAÇÕES: sanitizeSpreadsheetCell(row.observacoes),
    };

    extraColumns.forEach((col) => {
      base[col.label.toUpperCase()] = sanitizeSpreadsheetCell(row.customFields?.[col.key] || '');
    });

    return base;
  });
}

function escapeCsvCell(value: string): string {
  const safe = sanitizeSpreadsheetCell(value).replace(/\r?\n/g, ' ');
  if (safe.includes(';') || safe.includes('"')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportActivitiesToCsv(
  records: ActivityRecord[],
  departmentSigla: string,
  extraColumns: ExtraColumnDefinition[] = []
): void {
  const rows = buildExportRows(records, extraColumns);
  const headers =
    rows.length > 0
      ? Object.keys(rows[0])
      : [
          'DATA',
          'DATA ENTREGA',
          'TAREFA',
          'ORIGEM',
          'NÚMERO',
          'INSCRIÇÃO',
          'SERVIDOR',
          'STATUS',
          'DESCRIÇÃO',
          'OBSERVAÇÕES',
          ...extraColumns.map((c) => c.label.toUpperCase()),
        ];

  const lines = [
    headers.map(escapeCsvCell).join(';'),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h] || '')).join(';')),
  ];

  // BOM UTF-8 garante acentuação correta ao abrir diretamente no Excel em PT-BR
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = getLocalIsoDate();
  link.href = url;
  link.download = `controle_atividades_${departmentSigla.toLowerCase()}_${today}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function exportActivitiesToXlsx(
  records: ActivityRecord[],
  departmentSigla: string,
  extraColumns: ExtraColumnDefinition[] = []
): Promise<void> {
  const XLSX = await import('xlsx');
  const rows = buildExportRows(records, extraColumns);
  const sheet = XLSX.utils.json_to_sheet(rows);
  sheet['!cols'] = [
    { wch: 13 }, // DATA
    { wch: 15 }, // DATA ENTREGA
    { wch: 32 }, // TAREFA
    { wch: 22 }, // ORIGEM
    { wch: 20 }, // NÚMERO
    { wch: 20 }, // INSCRIÇÃO
    { wch: 24 }, // SERVIDOR
    { wch: 16 }, // STATUS
    { wch: 42 }, // DESCRIÇÃO
    { wch: 34 }, // OBSERVAÇÕES
    ...extraColumns.map(() => ({ wch: 20 })),
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, `Atividades ${departmentSigla}`);
  const today = getLocalIsoDate();
  XLSX.writeFile(workbook, `controle_atividades_${departmentSigla.toLowerCase()}_${today}.xlsx`);
}
