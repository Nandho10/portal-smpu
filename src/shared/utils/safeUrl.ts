/**
 * Valida URLs e rotas cadastradas dinamicamente no catálogo de ferramentas,
 * bloqueando esquemas inseguros como `javascript:` ou `data:`.
 */
export function isSafeToolTarget(rawUrl: string, allowRelativePath = true): boolean {
  const value = rawUrl.trim();
  if (!value) return true;

  if (allowRelativePath && value.startsWith('/') && !value.startsWith('//')) {
    return true;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
