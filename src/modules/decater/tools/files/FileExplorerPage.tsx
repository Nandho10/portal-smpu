import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  Folder,
  FolderOpen,
  FolderPlus,
  HelpCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../../../core/auth/AuthContext';
import { canAccessTool, canManageUsers } from '../../../../core/auth/rbac';
import { DEFAULT_FILE_SERVER_UNC } from '../../../../core/config/env';
import { useTools } from '../../../../core/registry/ToolsContext';
import type { DepartmentId } from '../../../../core/types';
import { Modal } from '../../../../shared/components/Modal';

interface FolderShortcut {
  id: string;
  label: string;
  subpath: string;
  description: string;
  custom?: boolean;
}

const PROTOCOL_SCHEME = 'smpu-pasta';
const STORAGE_SHORTCUTS_KEY = 'portal_smpu_decater_network_shortcuts_v3';

const DEFAULT_SHORTCUTS: FolderShortcut[] = [
  {
    id: 'root',
    label: 'Pasta Geral — DECATER',
    subpath: '',
    description: 'Todos os arquivos e documentos compartilhados do departamento.',
  },
  {
    id: 'pl-cartolina',
    label: 'PL Cartolina',
    subpath: 'pl cartolina',
    description: 'Plantas cartolina digitalizadas e referências cadastrais.',
  },
  {
    id: 'prc',
    label: 'PRC',
    subpath: 'PRC',
    description: 'Projetos, arquivos e documentação de PRC do setor.',
  },
];

function extractRelativeSubpath(root: string, rawSubpath: string): string {
  const cleanRoot = root.replace(/[\\/]+$/, '');
  const trimmed = rawSubpath.trim();
  if (!trimmed) return '';
  if (trimmed.toLowerCase().startsWith(cleanRoot.toLowerCase())) {
    return trimmed
      .slice(cleanRoot.length)
      .replace(/^[\\/]+|[\\/]+$/g, '')
      .replace(/\//g, '\\');
  }
  return trimmed.replace(/^[\\/]+|[\\/]+$/g, '').replace(/\//g, '\\');
}

function buildFullUnc(root: string, subpath: string): string {
  const cleanRoot = root.replace(/[\\/]+$/, '');
  const trimmed = subpath.trim();
  if (!trimmed) return cleanRoot;
  if (trimmed.startsWith('\\\\')) {
    return trimmed.replace(/[\\/]+$/, '');
  }
  const cleanSub = trimmed.replace(/^[\\/]+|[\\/]+$/g, '').replace(/\//g, '\\');
  return `${cleanRoot}\\${cleanSub}`;
}

function buildProtocolHref(root: string, subpath: string): string {
  const rel = extractRelativeSubpath(root, subpath);
  if (!rel) return `${PROTOCOL_SCHEME}://root`;
  const encoded = rel
    .split(/[\\/]+/)
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${PROTOCOL_SCHEME}://${encoded}`;
}

function buildHandlerPowerShellScript(uncRoot: string): string {
  const safeRoot = uncRoot.replace(/[\\/]+$/, '');
  return [
    'param([string]$Uri)',
    `$Root = "${safeRoot}"`,
    'if (-not $Uri) {',
    '  Start-Process -FilePath "explorer.exe" -ArgumentList (\'"\' + $Root + \'"\')',
    '  exit 0',
    '}',
    `$raw = ($Uri -replace '^${PROTOCOL_SCHEME}://', '').TrimEnd('/')`,
    'if (-not $raw -or $raw -ieq "root") {',
    '  Start-Process -FilePath "explorer.exe" -ArgumentList (\'"\' + $Root + \'"\')',
    '  exit 0',
    '}',
    '$decoded = [System.Uri]::UnescapeDataString($raw).Replace("/", "\\").Trim("\\")',
    'if ($decoded.Contains("..") -or $decoded.Contains(":") -or $decoded.StartsWith("\\\\") -or ($decoded -match \'[&|;<>`$"\'\'\\r\\n]\')) {',
    '  exit 1',
    '}',
    '$target = Join-Path -Path $Root -ChildPath $decoded',
    'Start-Process -FilePath "explorer.exe" -ArgumentList (\'"\' + $target + \'"\')',
    '',
  ].join('\r\n');
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

function generateWindowsInstallerCmd(uncRoot: string): string {
  const safeRoot = uncRoot.replace(/[\\/]+$/, '');
  const psScriptBase64 = encodeBase64Utf8(buildHandlerPowerShellScript(safeRoot));
  const lines = [
    '@echo off',
    'setlocal',
    'title Ativador 1-Clique - Arquivos DECATER (Portal SMPU)',
    'echo ====================================================================',
    'echo   Portal SMPU - Ativador de Abertura em 1 Clique (Arquivos DECATER)',
    'echo ====================================================================',
    'echo.',
    'set "APP_DIR=%LOCALAPPDATA%\\PortalSMPU"',
    'if not exist "%APP_DIR%" mkdir "%APP_DIR%"',
    'set "PS_SCRIPT=%APP_DIR%\\abrir-pasta.ps1"',
    '',
    'echo Configurando acesso rapido...',
    `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$b=[Convert]::FromBase64String('${psScriptBase64}'); [IO.File]::WriteAllBytes('%PS_SCRIPT%', $b)"`,
    'if errorlevel 1 (',
    '  echo [ERRO] Falha ao gravar o arquivo de configuracao.',
    '  pause',
    '  exit /b 1',
    ')',
    '',
    `reg add "HKCU\\Software\\Classes\\${PROTOCOL_SCHEME}" /ve /d "URL:Portal SMPU Pasta DECATER" /f >nul`,
    `reg add "HKCU\\Software\\Classes\\${PROTOCOL_SCHEME}" /v "URL Protocol" /d "" /f >nul`,
    `reg add "HKCU\\Software\\Classes\\${PROTOCOL_SCHEME}\\DefaultIcon" /ve /d "explorer.exe,0" /f >nul`,
    `reg add "HKCU\\Software\\Classes\\${PROTOCOL_SCHEME}\\shell\\open\\command" /ve /d "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \\"%PS_SCRIPT%\\" \\"%%1\\"" /f >nul`,
    '',
    'echo.',
    'echo [OK] Tudo pronto! Agora volte ao Portal SMPU e clique em "Abrir Pasta".',
    'echo.',
    'pause',
  ];
  return lines.join('\r\n');
}

function generatePowerShellOneLiner(uncRoot: string): string {
  const safeRoot = uncRoot.replace(/[\\/]+$/, '');
  const psScriptBase64 = encodeBase64Utf8(buildHandlerPowerShellScript(safeRoot));
  return `$d="$env:LOCALAPPDATA\\PortalSMPU"; New-Item -ItemType Directory -Force $d | Out-Null; $p="$d\\abrir-pasta.ps1"; [IO.File]::WriteAllBytes($p,[Convert]::FromBase64String('${psScriptBase64}')); New-Item -Path "HKCU:\\Software\\Classes\\${PROTOCOL_SCHEME}\\shell\\open\\command" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\Software\\Classes\\${PROTOCOL_SCHEME}" -Name '(default)' -Value 'URL:Portal SMPU Pasta DECATER'; New-ItemProperty -Path "HKCU:\\Software\\Classes\\${PROTOCOL_SCHEME}" -Name 'URL Protocol' -Value '' -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\Software\\Classes\\${PROTOCOL_SCHEME}\\shell\\open\\command" -Name '(default)' -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \`"$p\`" \`"%1\`""; Write-Host "Ativado com sucesso!" -ForegroundColor Green`;
}

function isSafeSubpath(subpath: string): boolean {
  if (!subpath) return false;
  return !(
    subpath.includes('..') ||
    subpath.includes(':') ||
    subpath.startsWith('\\\\') ||
    /[&|;<>`$"'`\r\n]/.test(subpath)
  );
}

function loadShortcuts(): FolderShortcut[] {
  try {
    const raw = localStorage.getItem(STORAGE_SHORTCUTS_KEY);
    if (!raw) return DEFAULT_SHORTCUTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(
        (item): item is FolderShortcut =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              typeof item.label === 'string' &&
              typeof item.subpath === 'string' &&
              typeof item.description === 'string' &&
              isSafeSubpath(item.subpath.trim())
          )
      );
      if (valid.length > 0) return valid;
    }
  } catch {
    // ignora erro de localStorage
  }
  return DEFAULT_SHORTCUTS;
}

export const FileExplorerPage: React.FC = () => {
  const { user } = useAuth();
  const { tools } = useTools();
  const location = useLocation();
  const userIsAdmin = canManageUsers(user);

  const currentDept: DepartmentId = location.pathname.startsWith('/degeo') ? 'degeo' : 'decater';
  const backPath = `/${currentDept}/ferramentas`;

  const filesTool = useMemo(
    () => tools.find((t) => t.id === 'decater-arquivos' || t.slug === 'arquivos'),
    [tools]
  );

  const [shortcuts, setShortcuts] = useState<FolderShortcut[]>(loadShortcuts);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  // Modal de novo atalho (apenas admin)
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newSubpath, setNewSubpath] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [shortcutError, setShortcutError] = useState('');

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const persistShortcuts = (next: FolderShortcut[]) => {
    setShortcuts(next);
    try {
      localStorage.setItem(STORAGE_SHORTCUTS_KEY, JSON.stringify(next));
    } catch {
      // ignora erro de storage
    }
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 2200);
    } catch {
      window.prompt('Copie o caminho abaixo (Ctrl + C):', text);
    }
  };

  const handleDownloadInstaller = () => {
    const content = generateWindowsInstallerCmd(DEFAULT_FILE_SERVER_UNC);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Ativar-Pastas-DECATER.cmd';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleAddShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    setShortcutError('');
    const label = newLabel.trim();
    const subpath = newSubpath.trim();
    if (!label) {
      setShortcutError('Informe o nome da pasta.');
      return;
    }
    if (!subpath) {
      setShortcutError('Informe o nome da subpasta.');
      return;
    }
    if (!isSafeSubpath(subpath)) {
      setShortcutError(
        'Subpasta inválida. Informe apenas o caminho relativo sem "..", ":" ou caracteres especiais.'
      );
      return;
    }
    const item: FolderShortcut = {
      id: `custom-${Date.now()}`,
      label,
      subpath,
      description: newDesc.trim() || 'Pasta compartilhada do setor.',
      custom: true,
    };
    persistShortcuts([...shortcuts, item]);
    setNewLabel('');
    setNewSubpath('');
    setNewDesc('');
    setShortcutError('');
    setAddModalOpen(false);
  };

  const handleRemoveShortcut = (id: string) => {
    persistShortcuts(shortcuts.filter((s) => s.id !== id));
  };

  const psOneLiner = useMemo(() => generatePowerShellOneLiner(DEFAULT_FILE_SERVER_UNC), []);
  const mapCommand = `net use Z: "${DEFAULT_FILE_SERVER_UNC}" /persistent:yes`;

  if (filesTool && !canAccessTool(user, filesTool)) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <h2 className="text-base font-bold text-slate-900">Ferramenta temporariamente desativada</h2>
        <p className="text-sm text-slate-600 mt-1">
          O Servidor de Arquivos está desabilitado no Catálogo de Ferramentas ou restrito para o seu perfil.
        </p>
        <Link
          to={backPath}
          className="inline-flex items-center justify-center min-h-[38px] px-4 py-2 mt-4 rounded-xl bg-brand-dark text-white text-xs font-bold"
        >
          Voltar às Ferramentas
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Cabeçalho limpo e direto */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Arquivos do DECATER</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Selecione a pasta desejada para abrir diretamente no seu computador.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Link
            to={backPath}
            className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Ferramentas</span>
          </Link>

          {userIsAdmin && (
            <button
              type="button"
              onClick={() => {
                setShortcutError('');
                setAddModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <FolderPlus size={14} aria-hidden="true" />
              <span>Novo Atalho</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-dark border border-blue-200 text-xs font-bold cursor-pointer"
          >
            <HelpCircle size={14} aria-hidden="true" />
            <span>Não abriu? Configurar</span>
          </button>
        </div>
      </div>

      {/* Grade limpa de Pastas */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {shortcuts.map((item) => {
          const fullPath = buildFullUnc(DEFAULT_FILE_SERVER_UNC, item.subpath);
          const protocolHref = buildProtocolHref(DEFAULT_FILE_SERVER_UNC, item.subpath);
          const isCopied = copiedId === item.id;

          return (
            <article
              key={item.id}
              className="surface-card-interactive rounded-2xl p-6 flex flex-col justify-between gap-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="w-12 h-12 rounded-xl bg-status-warning-bg border border-status-warning-border text-status-warning-solid flex items-center justify-center shrink-0">
                    <Folder size={24} aria-hidden="true" />
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleCopy(fullPath, item.id)}
                      title={isCopied ? 'Endereço copiado!' : 'Copiar endereço da pasta'}
                      aria-label={`Copiar endereço de ${item.label}`}
                      className={`min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] px-2 rounded-lg inline-flex items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        isCopied
                          ? 'bg-status-success-bg text-status-success'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check size={14} aria-hidden="true" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <Copy size={14} aria-hidden="true" />
                      )}
                    </button>

                    {item.custom && userIsAdmin && (
                      <button
                        type="button"
                        onClick={() => handleRemoveShortcut(item.id)}
                        title="Remover atalho"
                        aria-label={`Remover ${item.label}`}
                        className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] rounded-lg inline-flex items-center justify-center text-slate-600 hover:text-status-danger hover:bg-status-danger-bg cursor-pointer"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <h3 className="mt-4 text-base font-extrabold text-slate-900">{item.label}</h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{item.description}</p>
              </div>

              <a
                href={protocolHref}
                data-touch-target="true"
                data-tactile="true"
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] px-4 py-2.5 rounded-xl bg-brand-dark hover:bg-brand-primary text-white text-xs font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition-[background-color,transform] duration-150"
              >
                <FolderOpen size={16} aria-hidden="true" />
                <span>Abrir Pasta</span>
              </a>
            </article>
          );
        })}
      </div>

      {/* Nota discreta de rodapé */}
      <p className="text-xs text-slate-600 text-center pt-1">
        Disponível apenas na rede interna da Secretaria. Primeira vez neste computador?{' '}
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="font-bold text-brand-dark hover:underline cursor-pointer"
        >
          Clique aqui para ativar em 1 passo.
        </button>
      </p>

      {/* Modal de Configuração / Ajuda (só aparece se o usuário clicar) */}
      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Ativar abertura de pastas neste computador"
        subtitle="Faça este ajuste apenas uma vez em cada PC da Secretaria."
        maxWidthClass="max-w-lg"
        footer={
          <button
            type="button"
            onClick={() => setHelpOpen(false)}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Fechar
          </button>
        }
      >
        <div className="space-y-4">
          <ol className="space-y-3 text-sm text-slate-700">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-brand-dark text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <div className="space-y-2 flex-1">
                <p className="leading-relaxed">
                  Baixe e dê <strong>duplo clique</strong> no ativador abaixo (não precisa de senha de
                  administrador):
                </p>
                <button
                  type="button"
                  onClick={handleDownloadInstaller}
                  className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
                >
                  <Download size={15} aria-hidden="true" />
                  <span>Baixar Ativador para Windows</span>
                </button>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-brand-dark text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <p className="leading-relaxed">
                Volte ao portal, clique em <strong>Abrir Pasta</strong> e, na pergunta do navegador,
                marque <strong>&ldquo;Sempre permitir&rdquo;</strong>. Pronto!
              </p>
            </li>
          </ol>

          {/* Opções avançadas recolhidas por padrão (fora da vista do usuário comum) */}
          <details className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs group">
            <summary className="font-bold text-slate-700 cursor-pointer flex items-center justify-between list-none">
              <span>Opções avançadas (TI / acesso alternativo)</span>
              <ChevronDown
                size={15}
                className="text-slate-500 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>

            <div className="mt-3 pt-3 border-t border-slate-200 space-y-3 text-slate-600">
              <div className="space-y-1.5">
                <p className="font-bold text-slate-800">Endereço na rede (Win + R → Ctrl + V → Enter)</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-[11px] font-mono bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 truncate">
                    {DEFAULT_FILE_SERVER_UNC}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(DEFAULT_FILE_SERVER_UNC, '__adv_unc__')}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0"
                  >
                    {copiedId === '__adv_unc__' ? 'Copiado!' : 'Copiar'}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="font-bold text-slate-800">Ativar via PowerShell (se o download for bloqueado)</p>
                <button
                  type="button"
                  onClick={() => handleCopy(psOneLiner, '__adv_ps__')}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  {copiedId === '__adv_ps__' ? (
                    <>
                      <Check size={13} className="text-status-success-solid" />
                      <span className="text-status-success">Comando PowerShell copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} />
                      <span>Copiar comando PowerShell</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-1.5">
                <p className="font-bold text-slate-800">Mapear como unidade Z: no Prompt (cmd)</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-[11px] font-mono bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 truncate">
                    {mapCommand}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(mapCommand, '__adv_map__')}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0"
                  >
                    {copiedId === '__adv_map__' ? 'Copiado!' : 'Copiar'}
                  </button>
                </div>
              </div>
            </div>
          </details>
        </div>
      </Modal>

      {/* Modal de Novo Atalho (somente admin) */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Adicionar Atalho de Pasta"
        subtitle="Crie um card rápido para outra subpasta frequente neste navegador."
        maxWidthClass="max-w-md"
        onSubmit={handleAddShortcut}
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
            >
              <Plus size={14} aria-hidden="true" />
              <span>Salvar Atalho</span>
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          {shortcutError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger text-xs font-semibold"
            >
              {shortcutError}
            </div>
          )}
          <div>
            <label
              htmlFor="sc-label"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
            >
              Nome da Pasta *
            </label>
            <input
              id="sc-label"
              type="text"
              required
              maxLength={80}
              placeholder="Ex.: Loteamentos 2026"
              value={newLabel}
              onChange={(e) => {
                setNewLabel(e.target.value);
                if (shortcutError) setShortcutError('');
              }}
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="sc-subpath"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
            >
              Nome da Subpasta *
            </label>
            <input
              id="sc-subpath"
              type="text"
              required
              maxLength={180}
              placeholder="Ex.: pl cartolina\2026"
              value={newSubpath}
              onChange={(e) => {
                setNewSubpath(e.target.value);
                if (shortcutError) setShortcutError('');
              }}
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm font-mono"
            />
          </div>

          <div>
            <label
              htmlFor="sc-desc"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
            >
              Descrição curta
            </label>
            <input
              id="sc-desc"
              type="text"
              maxLength={160}
              placeholder="Ex.: Plantas atualizadas do município"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};
