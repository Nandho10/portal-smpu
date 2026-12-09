/**
 * Retorna a data local no formato ISO (YYYY-MM-DD), evitando deslocamento de dia
 * causado por toISOString() em UTC (ex.: após 21h no fuso de Brasília UTC-3).
 */
export function getLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Converte um valor de data para Date válido ou retorna null quando inválido.
 */
export function parseValidDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const d = raw instanceof Date ? raw : new Date(raw as string | number);
  return Number.isNaN(d.getTime()) ? null : d;
}
