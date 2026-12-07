import React, { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  Folder,
  FolderPlus,
  HardDrive,
  Info,
  Keyboard,
  Network,
  Plus,
  Search,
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

function buildFullUnc(root: string, subpath: string): string {
  const cleanRoot = root.replace(/[\\/]+$/, '');
  const cleanSub = subpath.trim().replace(/^[\\/]+|[\\/]+$/g, '').replace(/\//g, '\\');
  if (!cleanSub) return cleanRoot;
  // Se o usuário colou um caminho UNC completo começando com \\, usa direto
  if (subpath.trim().startsWith('\\\\')) {
    return subpath.trim().replace(/[\\/]+$/, '');
  }
  return `${cleanRoot}\\${cleanSub}`;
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
      window.prompt('Copie o caminho de rede abaixo (Ctrl + C):', text);
    }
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
                Acesso centralizado à pasta compartilhada do setor (arquivos <code className="font-mono text-[11px]">.dwg</code>,{' '}
                <code className="font-mono text-[11px]">.pdf</code>, <code className="font-mono text-[11px]">.xls</code>,{' '}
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

        {/* Caixa de Caminho Principal + Botão 1 Clique */}
        <div className="mt-5 rounded-2xl bg-slate-900 text-white p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand-sky">
              Endereço na Rede Local (SMB)
            </span>
            <p className="mt-1 font-mono text-sm sm:text-base font-bold text-white break-all">
              {DEFAULT_FILE_SERVER_UNC}
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleCopy(DEFAULT_FILE_SERVER_UNC, '__main_unc__')}
            className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 rounded-xl text-xs font-extrabold transition-colors shrink-0 cursor-pointer ${
              copiedId === '__main_unc__'
                ? 'bg-emerald-500 text-white'
                : 'bg-white text-slate-900 hover:bg-blue-50'
            }`}
          >
            {copiedId === '__main_unc__' ? (
              <>
                <Check size={16} aria-hidden="true" />
                <span>Caminho Copiado!</span>
              </>
            ) : (
              <>
                <Copy size={16} aria-hidden="true" />
                <span>Copiar Caminho (1 clique)</span>
              </>
            )}
          </button>
        </div>

        {/* Passo a passo rápido de 3 passos */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-brand-dark text-white text-xs font-extrabold flex items-center justify-center shrink-0">
              1
            </span>
            <div>
              <p className="text-xs font-extrabold text-slate-900">Copie o caminho</p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Clique em <strong>Copiar Caminho</strong> acima ou em qualquer subpasta abaixo.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-brand-dark text-white text-xs font-extrabold flex items-center justify-center shrink-0">
              2
            </span>
            <div>
              <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Keyboard size={13} className="text-brand-primary" aria-hidden="true" />
                <span>Pressione Win + R</span>
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                No teclado, segure a tecla <strong>Windows</strong> e aperte <strong>R</strong> (abre o Executar).
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-brand-dark text-white text-xs font-extrabold flex items-center justify-center shrink-0">
              3
            </span>
            <div>
              <p className="text-xs font-extrabold text-slate-900">Cole e aperte Enter</p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Aperte <strong>Ctrl + V</strong> e <strong>Enter</strong> — a pasta abre direto no Explorador do Windows.
              </p>
            </div>
          </div>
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
              Copie o endereço direto das pastas mais usadas ou salve seus próprios atalhos neste navegador.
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
                  placeholder="Ex.: Mapas\2026 ou \\DESKTOP-D94HCC9\Servidor-DECATER\Mapas"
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredShortcuts.map((item) => {
            const fullPath = buildFullUnc(DEFAULT_FILE_SERVER_UNC, item.subpath);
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
                  <button
                    type="button"
                    onClick={() => handleCopy(fullPath, item.id)}
                    className={`w-full inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      isCopied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-brand-dark hover:bg-brand-darker text-white'
                    }`}
                  >
                    {isCopied ? (
                      <>
                        <Check size={14} aria-hidden="true" />
                        <span>Copiado! Agora aperte Win + R → Ctrl + V → Enter</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} aria-hidden="true" />
                        <span>Copiar Caminho</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Guia para Mapear como Unidade de Rede (Z:\) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Terminal size={19} aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Dica: Mapear como Unidade Fixa no Windows (ex.: {driveLetter})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Faça uma única vez no seu computador para o servidor aparecer permanentemente em{' '}
                <strong>Este Computador</strong> (ideal para abrir e salvar <code>.dwg</code> e{' '}
                <code>.xls</code> diretamente).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <label htmlFor="drive-letter" className="text-xs font-bold text-slate-600">
              Letra:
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
          {/* Jeito visual pelo Explorador */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <p className="text-xs font-extrabold text-slate-900">
              Pelo Explorador de Arquivos (Visual)
            </p>
            <ol className="text-xs text-slate-700 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Abra o <strong>Explorador de Arquivos</strong> (<kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-[10px]">Win + E</kbd>) e clique em <strong>Este Computador</strong>.
              </li>
              <li>
                Clique em <strong>Mapear unidade de rede</strong> (no menu superior ou nos três pontinhos <code>•••</code>).
              </li>
              <li>
                Escolha a unidade <strong>{driveLetter}</strong> e cole o endereço{' '}
                <code className="font-mono text-[11px] bg-white px-1 py-0.5 rounded border border-slate-200">
                  {DEFAULT_FILE_SERVER_UNC}
                </code>.
              </li>
              <li>
                Marque <strong>Reconectar na entrada</strong> e clique em <strong>Concluir</strong>.
              </li>
            </ol>
          </div>

          {/* Jeito rápido por comando */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-slate-900">
                Ou em 1 comando (Prompt / PowerShell)
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Aperte <strong>Win + R</strong>, digite <code>cmd</code>, pressione Enter e cole o comando abaixo:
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
            <strong>Por que não abre direto ao clicar no link?</strong> Por segurança, todos os navegadores
            (Chrome, Edge e Firefox) bloqueiam sites <code>https://</code> de abrir pastas da rede local diretamente.
            Copiar o caminho com 1 clique ou mapear a unidade <strong>{driveLetter}</strong> mantém o acesso rápido e
            totalmente seguro, sem precisar instalar nada no servidor.
          </p>
        </div>
      </section>
    </div>
  );
};
