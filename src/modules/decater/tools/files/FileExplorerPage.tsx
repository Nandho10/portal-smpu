import React, { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Info,
  Keyboard,
  Network,
  Plus,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../../../core/auth/AuthContext';
import { canAccessTool } from '../../../../core/auth/rbac';
import { DEFAULT_FILE_SERVER_UNC } from '../../../../core/config/env';
import { useTools } from '../../../../core/registry/ToolsContext';
import type { DepartmentId } from '../../../../core/types';

interface FolderShortcut {
  id: string;
  label: string;
  subpath: string;
  description: string;
  custom?: boolean;
}

const PROTOCOL_SCHEME = 'smpu-pasta';
const STORAGE_SHORTCUTS_KEY = 'portal_smpu_decater_network_shortcuts_v2';

const DEFAULT_SHORTCUTS: FolderShortcut[] = [
  {
    id: 'root',
    label: 'Pasta Raiz — Servidor DECATER',
    subpath: '',
    description: 'Acesso principal ao repositório compartilhado de todos os arquivos do setor.',
  },
  {
    id: 'pl-cartolina',
    label: 'PL Cartolina',
    subpath: 'pl cartolina',
    description: 'Acervo digitalizado de plantas cartolina e referências cadastrais.',
  },
  {
    id: 'prc',
    label: 'PRC',
    subpath: 'PRC',
    description: 'Arquivos, projetos e documentação de PRC do DECATER.',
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

/**
 * Gera o script instalador .cmd (sem exigir administrador — instala em HKCU)
 * que registra o protocolo smpu-pasta:// travado exclusivamente na raiz UNC.
 */
function generateWindowsInstallerCmd(uncRoot: string): string {
  const safeRoot = uncRoot.replace(/[\\/]+$/, '');
  const psScriptBase64 = encodeBase64Utf8(buildHandlerPowerShellScript(safeRoot));
  const lines = [
    '@echo off',
    'setlocal',
    'title Ativador 1-Clique - Servidor de Arquivos DECATER (Portal SMPU)',
    'echo ====================================================================',
    'echo   Portal SMPU - Ativador de Abertura em 1 Clique (Servidor DECATER)',
    'echo ====================================================================',
    'echo.',
    'set "APP_DIR=%LOCALAPPDATA%\\PortalSMPU"',
    'if not exist "%APP_DIR%" mkdir "%APP_DIR%"',
    'set "PS_SCRIPT=%APP_DIR%\\abrir-pasta.ps1"',
    '',
    'echo Instalando manipulador seguro em "%PS_SCRIPT%"...',
    `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$b=[Convert]::FromBase64String('${psScriptBase64}'); [IO.File]::WriteAllBytes('%PS_SCRIPT%', $b)"`,
    'if errorlevel 1 (',
    '  echo [ERRO] Falha ao gravar o script em "%PS_SCRIPT%".',
    '  pause',
    '  exit /b 1',
    ')',
    '',
    'echo Registrando protocolo smpu-pasta:// no perfil do usuario atual...',
    `reg add "HKCU\\Software\\Classes\\${PROTOCOL_SCHEME}" /ve /d "URL:Portal SMPU Pasta DECATER" /f >nul`,
    `reg add "HKCU\\Software\\Classes\\${PROTOCOL_SCHEME}" /v "URL Protocol" /d "" /f >nul`,
    `reg add "HKCU\\Software\\Classes\\${PROTOCOL_SCHEME}\\DefaultIcon" /ve /d "explorer.exe,0" /f >nul`,
    `reg add "HKCU\\Software\\Classes\\${PROTOCOL_SCHEME}\\shell\\open\\command" /ve /d "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \\"%PS_SCRIPT%\\" \\"%%1\\"" /f >nul`,
    '',
    'echo.',
    'echo [OK] Abertura em 1 clique ativada com sucesso neste computador!',
    `echo Raiz autorizada: ${safeRoot}`,
    'echo Agora volte ao Portal SMPU e clique em "Abrir Pasta (1 clique)".',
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

function loadCustomShortcuts(): FolderShortcut[] {
  try {
    const raw = localStorage.getItem(STORAGE_SHORTCUTS_KEY);
    if (!raw) return DEFAULT_SHORTCUTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // ignora erro de localStorage
  }
  return DEFAULT_SHORTCUTS;
}

export const FileExplorerPage: React.FC = () => {
  const { user } = useAuth();
  const { tools } = useTools();
  const location = useLocation();

  const currentDept: DepartmentId = location.pathname.startsWith('/degeo') ? 'degeo' : 'decater';
  const backPath = `/${currentDept}/ferramentas`;

  const filesTool = useMemo(
    () => tools.find((t) => t.id === 'decater-arquivos' || t.slug === 'arquivos'),
    [tools]
  );

  const [shortcuts, setShortcuts] = useState<FolderShortcut[]>(loadCustomShortcuts);
  const [filterText, setFilterText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [driveLetter, setDriveLetter] = useState('Z:');
  const [showActivatorHelp, setShowActivatorHelp] = useState(false);

  // Formulário para adicionar novo atalho de subpasta
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newSubpath, setNewSubpath] = useState('');
  const [newDesc, setNewDesc] = useState('');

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
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 2400);
    } catch {
      window.prompt('Copie o texto abaixo (Ctrl + C):', text);
    }
  };

  const handleDownloadInstaller = () => {
    const content = generateWindowsInstallerCmd(DEFAULT_FILE_SERVER_UNC);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Ativar-Abertura-1Clique-DECATER.cmd';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleAddShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    const item: FolderShortcut = {
      id: `custom-${Date.now()}`,
      label: newLabel.trim(),
      subpath: newSubpath.trim(),
      description: newDesc.trim() || 'Atalho personalizado para subpasta na rede interna.',
      custom: true,
    };
    persistShortcuts([...shortcuts, item]);
    setNewLabel('');
    setNewSubpath('');
    setNewDesc('');
    setShowAddForm(false);
  };

  const handleRemoveShortcut = (id: string) => {
    persistShortcuts(shortcuts.filter((s) => s.id !== id));
  };

  const filteredShortcuts = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return shortcuts;
    return shortcuts.filter((s) => {
      const full = buildFullUnc(DEFAULT_FILE_SERVER_UNC, s.subpath).toLowerCase();
      return (
        s.label.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        full.includes(q)
      );
    });
  }, [shortcuts, filterText]);

  const mapCommand = `net use ${driveLetter} "${DEFAULT_FILE_SERVER_UNC}" /persistent:yes`;
  const psOneLiner = useMemo(() => generatePowerShellOneLiner(DEFAULT_FILE_SERVER_UNC), []);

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
    <div className="space-y-5 animate-fade-up">
      {/* Banner Principal do Servidor de Arquivos */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 text-brand-dark flex items-center justify-center shrink-0">
              <HardDrive size={23} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                  Servidor de Arquivos — DECATER
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-50 text-brand-dark border border-blue-200 text-[11px] font-bold">
                  <Network size={12} aria-hidden="true" />
                  Rede Interna
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                Acesso centralizado à pasta compartilhada do setor (arquivos{' '}
                <code className="font-mono text-[11px]">.dwg</code>,{' '}
                <code className="font-mono text-[11px]">.pdf</code>,{' '}
                <code className="font-mono text-[11px]">.xls</code>,{' '}
                <code className="font-mono text-[11px]">.doc</code>, imagens e vetores).
              </p>
            </div>
          </div>

          <Link
            to={backPath}
            className="inline-flex items-center gap-1.5 self-start min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Voltar às Ferramentas</span>
          </Link>
        </div>

        {/* Caixa de Caminho Principal + Botões Abrir (1 clique) e Copiar */}
        <div className="mt-5 rounded-2xl bg-slate-900 text-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand-sky">
              Endereço na Rede Local (SMB)
            </span>
            <p className="mt-1 font-mono text-sm sm:text-base font-bold text-white break-all">
              {DEFAULT_FILE_SERVER_UNC}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <a
              href={buildProtocolHref(DEFAULT_FILE_SERVER_UNC, '')}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-blue-500 text-white text-xs font-extrabold transition-colors"
            >
              <FolderOpen size={16} aria-hidden="true" />
              <span>Abrir Pasta (1 clique)</span>
            </a>

            <button
              type="button"
              onClick={() => handleCopy(DEFAULT_FILE_SERVER_UNC, '__main_unc__')}
              className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                copiedId === '__main_unc__'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-white/12 hover:bg-white/20 text-white border border-white/20'
              }`}
            >
              {copiedId === '__main_unc__' ? (
                <>
                  <Check size={15} aria-hidden="true" />
                  <span>Copiado!</span>
                </>
              ) : (
                <>
                  <Copy size={15} aria-hidden="true" />
                  <span>Copiar Caminho</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Faixa de Ativação do Modo 1-Clique (1 única vez por PC) */}
        <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-brand-dark text-white flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles size={15} aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-extrabold text-slate-900">
                  Primeiro uso do botão &ldquo;Abrir Pasta (1 clique)&rdquo; neste computador?
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Execute o mini-ativador <strong>uma única vez</strong> no seu Windows (não precisa ser
                  administrador). Depois disso, qualquer clique abre a pasta direto no Explorador do Windows.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <button
                type="button"
                onClick={handleDownloadInstaller}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
              >
                <Download size={14} aria-hidden="true" />
                <span>Baixar Ativador 1-Clique (.cmd)</span>
              </button>

              <button
                type="button"
                onClick={() => setShowActivatorHelp((v) => !v)}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl border border-blue-300 bg-white hover:bg-blue-50 text-brand-dark text-xs font-bold cursor-pointer"
              >
                <Terminal size={13} aria-hidden="true" />
                <span>{showActivatorHelp ? 'Ocultar PowerShell' : 'Via PowerShell'}</span>
              </button>
            </div>
          </div>

          {showActivatorHelp && (
            <div className="mt-3 pt-3 border-t border-blue-200/80 space-y-2">
              <p className="text-[11px] text-slate-700">
                Caso o navegador ou antivírus bloqueie o download do arquivo <code>.cmd</code>, abra o{' '}
                <strong>PowerShell</strong> (menu Iniciar → PowerShell), cole o comando abaixo e aperte{' '}
                <strong>Enter</strong>:
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <code className="flex-1 text-[10px] font-mono bg-white border border-blue-200 rounded-lg px-2.5 py-2 text-slate-800 max-h-20 overflow-y-auto break-all">
                  {psOneLiner}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(psOneLiner, '__ps_activator__')}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
                    copiedId === '__ps_activator__'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-brand-dark hover:bg-brand-darker text-white'
                  }`}
                >
                  {copiedId === '__ps_activator__' ? (
                    <>
                      <Check size={14} aria-hidden="true" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} aria-hidden="true" />
                      <span>Copiar Comando</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Atalhos para Subpastas Principais */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Atalhos Rápidos de Subpastas
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Abra diretamente no Explorador do Windows com 1 clique ou copie o caminho das pastas mais usadas.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative min-w-[200px]">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filtrar atalhos..."
                className="w-full min-h-[36px] pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
            >
              {showAddForm ? <X size={14} /> : <FolderPlus size={14} />}
              <span>{showAddForm ? 'Fechar' : 'Novo Atalho'}</span>
            </button>
          </div>
        </div>

        {/* Formulário de Novo Atalho */}
        {showAddForm && (
          <form
            onSubmit={handleAddShortcut}
            className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3"
          >
            <p className="text-xs font-extrabold text-brand-dark">
              Salvar atalho para uma subpasta frequente
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sc-label"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Nome do Atalho *
                </label>
                <input
                  id="sc-label"
                  type="text"
                  required
                  placeholder="Ex.: Mapas 2026"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
                />
              </div>
              <div>
                <label
                  htmlFor="sc-subpath"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Subpasta (ou caminho completo \\...)
                </label>
                <input
                  id="sc-subpath"
                  type="text"
                  placeholder="Ex.: pl cartolina\2026 ou \\DESKTOP-D94HCC9\Servidor-DECATER\..."
                  value={newSubpath}
                  onChange={(e) => setNewSubpath(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1">
                <label
                  htmlFor="sc-desc"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Descrição curta (opcional)
                </label>
                <input
                  id="sc-desc"
                  type="text"
                  placeholder="Ex.: Pranchas DWG atualizadas do município"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
              >
                <Plus size={14} aria-hidden="true" />
                <span>Salvar Atalho</span>
              </button>
            </div>
          </form>
        )}

        {/* Grade de Cards de Subpastas */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredShortcuts.map((item) => {
            const fullPath = buildFullUnc(DEFAULT_FILE_SERVER_UNC, item.subpath);
            const protocolHref = buildProtocolHref(DEFAULT_FILE_SERVER_UNC, item.subpath);
            const isCopied = copiedId === item.id;

            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-slate-50/40 hover:bg-white hover:border-brand-primary/40 transition-all p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                      <Folder size={18} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-slate-900">{item.label}</h4>
                      <p className="text-xs text-slate-600 mt-0.5">{item.description}</p>
                    </div>
                  </div>
                  {item.custom && (
                    <button
                      type="button"
                      onClick={() => handleRemoveShortcut(item.id)}
                      title="Remover atalho"
                      aria-label={`Remover atalho ${item.label}`}
                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  <code className="block text-[11px] font-mono text-slate-700 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 break-all">
                    {fullPath}
                  </code>
                  <div className="grid grid-cols-2 gap-1.5">
                    <a
                      href={protocolHref}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold transition-colors"
                    >
                      <FolderOpen size={14} aria-hidden="true" />
                      <span>Abrir Pasta</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy(fullPath, item.id)}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        isCopied
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check size={14} aria-hidden="true" />
                          <span>Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} aria-hidden="true" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Guia Rápido Alternativo (Sem Ativador) + Mapear Unidade de Rede (Z:\) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Keyboard size={19} aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Outras formas de acesso rápido (Win + R ou Unidade Fixa {driveLetter})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Caso esteja em um computador sem o ativador 1-clique ou queira deixar o servidor fixo em{' '}
                <strong>Este Computador</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <label htmlFor="drive-letter" className="text-xs font-bold text-slate-600">
              Unidade:
            </label>
            <select
              id="drive-letter"
              value={driveLetter}
              onChange={(e) => setDriveLetter(e.target.value)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-800"
            >
              {['Z:', 'Y:', 'X:', 'S:', 'D:', 'M:'].map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <p className="text-xs font-extrabold text-slate-900">
              Abrir pelo Executar do Windows (sem instalar nada)
            </p>
            <ol className="text-xs text-slate-700 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Clique em <strong>Copiar</strong> no card da pasta desejada acima.
              </li>
              <li>
                Pressione{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-[10px]">
                  Win + R
                </kbd>{' '}
                no teclado.
              </li>
              <li>
                Aperte <strong>Ctrl + V</strong> e <strong>Enter</strong>.
              </li>
            </ol>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-slate-900">
                Mapear como unidade fixa ({driveLetter}) em 1 comando
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Aperte <strong>Win + R</strong>, digite <code>cmd</code>, pressione Enter e cole:
              </p>
              <code className="block text-[11px] font-mono text-slate-900 bg-white px-3 py-2 rounded-lg border border-slate-200 break-all">
                {mapCommand}
              </code>
            </div>

            <button
              type="button"
              onClick={() => handleCopy(mapCommand, '__map_cmd__')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-4 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                copiedId === '__map_cmd__'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              {copiedId === '__map_cmd__' ? (
                <>
                  <Check size={14} aria-hidden="true" />
                  <span>Comando Copiado!</span>
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden="true" />
                  <span>Copiar Comando de Mapeamento</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-blue-50/60 border border-blue-200/70 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
          <Info size={16} className="text-brand-primary shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong>Segurança do Ativador 1-Clique:</strong> o protocolo <code>smpu-pasta://</code> é
            registrado apenas no perfil do usuário atual (<code>HKCU</code>) e bloqueia qualquer caminho fora
            de <code>{DEFAULT_FILE_SERVER_UNC}</code>.
          </p>
        </div>
      </section>
    </div>
  );
};
