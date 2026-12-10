import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Save, CheckCircle, Loader2, RotateCcw, Copy, Trash2, Clock, X } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useAuth } from '../../../../core/auth/AuthContext';
import { ConfirmDialog, Modal } from '../../../../shared/components/Modal';
import { getLocalIsoDate, parseValidDate } from '../../../../shared/utils/date';
import { CIM_BASE_PATH, CimSubNav } from './CimSubNav';
import { cimDb as db } from './cimFirebase';
import {
  collection,
  addDoc,
  serverTimestamp,
  getDocs,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { removeCensoFromCache, upsertCensosInCache } from './censosCache';

const FOLHAS_OPTIONS = [
  '43211', '43212', '44342', '44344', '44362', '44364', '44431', '44432',
  '44433', '44434', '44441', '44442', '44443', '44444', '44451', '44452',
  '44453', '44454', '44461', '44462', '44463', '44464',
];
const PARAMETROS_OPTIONS = [
  '11', '12', '13', '14', '21', '22', '23', '24', '31', '32', '33', '34',
  '41', '42', '43', '44', '51', '52', '53', '54', '61', '62', '63', '64',
];

const CONSTRUCAO_GROUP = [
  'casaAlinhada',
  'casaRecuada',
  'apartamentos',
  'escritorios',
  'comercio',
  'outros',
];

const REQUIRED_OPTION_FIELDS = new Set([
  'cobranca', 'estadoEdificacao', 'forma', 'localizacao', 'usoTerreno', 'benfeitorias', 'catProprietario',
  'piscina', 'catOcupacao', 'regimeOcupacao', 'catUso', 'servicosMun', 'estadoConservacao',
  'revExterno', 'revInterno', 'pintExterna', 'pintInterna', 'piso', 'forro',
  'instEletrica', 'instSanitaria', 'estrutura', 'cobertura', 'esquadria', 'elevador',
  ...CONSTRUCAO_GROUP,
]);

const CONSTRUCAO_OPTION_FIELDS = new Set([
  'piscina', 'catOcupacao', 'regimeOcupacao', 'catUso', 'servicosMun', 'estadoConservacao',
  'revExterno', 'revInterno', 'pintExterna', 'pintInterna', 'piso', 'forro',
  'instEletrica', 'instSanitaria', 'estrutura', 'cobertura', 'esquadria', 'elevador',
  ...CONSTRUCAO_GROUP,
]);

type TabType = 'identificacao' | 'localizacao' | 'terreno' | 'construcao' | 'observacoes';

const TAB_LABELS: Record<TabType, string> = {
  identificacao: 'Identificação & Cadastro',
  localizacao: 'Localização & Endereço',
  terreno: 'Características do Terreno',
  construcao: 'Características da Construção',
  observacoes: 'Observações',
};

const TAB_FIELDS: Record<TabType, string[]> = {
  identificacao: [
    'dataLevantamentoInput', 'atualizacaoFeita', 'icFolha', 'icParam',
    'icQuadra', 'icLoteCTM', 'icBloco', 'icEconomia', 'icFace',
  ],
  localizacao: ['cep', 'endereco', 'numero', 'codigoBairro', 'bairroLoteamento'],
  terreno: [
    'areaTerreno', 'areaOcupada', 'testadaPrincipal', 'qtdTestadas',
    'cobranca', 'estadoEdificacao', 'forma', 'localizacao',
    'usoTerreno', 'benfeitorias', 'catProprietario',
  ],
  construcao: [
    'areaEdificada', 'qtdePavimentos', 'qtdeEdificacoes', 'totalAreaEdificada',
    'piscina', 'catOcupacao', 'regimeOcupacao', 'catUso', 'servicosMun', 'estadoConservacao',
    'revExterno', 'revInterno', 'pintExterna', 'pintInterna', 'piso', 'forro',
    'instEletrica', 'instSanitaria', 'estrutura', 'cobertura', 'esquadria', 'elevador',
    ...CONSTRUCAO_GROUP,
  ],
  observacoes: [],
};

export default function CensoForm() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const userName = user?.nome || '';
  const [searchParams] = useSearchParams();
  const loadId = searchParams.get('id');

  const {
    register,
    control,
    reset,
    watch,
    setValue,
    trigger,
    getValues,
    formState: { errors, isValid },
  } = useForm({
    mode: 'onBlur',
    reValidateMode: 'onChange',
  });

  const [
    watchIcFolha,
    watchIcParam,
    watchIcQuadra,
    watchIcLoteCTM,
    watchIcBloco,
    watchIcEconomia,
    areaOcupadaVal,
    qtdTestadasVal,
    casaAlinhada,
    casaRecuada,
    apartamentos,
    escritorios,
    comercio,
    outros,
  ] = useWatch({
    control,
    name: [
      'icFolha', 'icParam', 'icQuadra', 'icLoteCTM', 'icBloco', 'icEconomia',
      'areaOcupada', 'qtdTestadas',
      'casaAlinhada', 'casaRecuada', 'apartamentos', 'escritorios', 'comercio', 'outros',
    ],
  });

  const formattedInscription = useMemo(() => {
    if (!watchIcFolha && !watchIcParam && !watchIcQuadra && !watchIcLoteCTM && !watchIcBloco && !watchIcEconomia) {
      return 'Novo Cadastro';
    }
    const folha = watchIcFolha || '00000';
    const param = watchIcParam || '00';
    const quadra = watchIcQuadra || '00';
    const ctm = watchIcLoteCTM || '0000';
    const bloco = watchIcBloco || '00';
    const economia = watchIcEconomia || '000';
    return `${folha}-${param}-${quadra}-${ctm}-${bloco}-${economia}`;
  }, [watchIcFolha, watchIcParam, watchIcQuadra, watchIcLoteCTM, watchIcBloco, watchIcEconomia]);

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const loadIds = searchParams.get('ids');
  const idsList = useMemo(
    () => (loadIds ? loadIds.split(',').map((s) => s.trim()).filter(Boolean) : []),
    [loadIds]
  );
  const [loadingRecord, setLoadingRecord] = useState(() => Boolean(loadId || idsList.length > 0));

  const cepAbortRef = useRef<AbortController | null>(null);
  const autosaveBadgeTimerRef = useRef<number | null>(null);
  const postSaveTimerRef = useRef<number | null>(null);
  const areaTriggerTimerRef = useRef<number | null>(null);
  const validationTimerRef = useRef<number | null>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    return () => {
      cepAbortRef.current?.abort();
      if (autosaveBadgeTimerRef.current !== null) {
        window.clearTimeout(autosaveBadgeTimerRef.current);
      }
      if (postSaveTimerRef.current !== null) {
        window.clearTimeout(postSaveTimerRef.current);
      }
      if (areaTriggerTimerRef.current !== null) {
        window.clearTimeout(areaTriggerTimerRef.current);
      }
      if (validationTimerRef.current !== null) {
        window.clearTimeout(validationTimerRef.current);
      }
    };
  }, []);

  const [multiDocs, setMultiDocs] = useState<any[]>([]);
  const [activeDocIndex, setActiveDocIndex] = useState(0);
  const multiDocsRef = useRef(multiDocs);
  const activeDocIndexRef = useRef(activeDocIndex);
  multiDocsRef.current = multiDocs;
  activeDocIndexRef.current = activeDocIndex;

  // Autosave / Draft State
  const draftKey = useMemo(() => {
    if (loadId) return `censo_draft_${loadId}`;
    if (loadIds) return `censo_draft_multi_${loadIds}`;
    return 'censo_draft_new';
  }, [loadId, loadIds]);

  const [pendingDraft, setPendingDraft] = useState<any | null>(null);
  const [showDraftBanner, setShowDraftBanner] = useState(false);
  const [lastAutosaveTime, setLastAutosaveTime] = useState<string | null>(null);
  const [isAutosaving, setIsAutosaving] = useState(false);
  const [formFeedback, setFormFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [replicateModalOpen, setReplicateModalOpen] = useState(false);
  const [replicateQty, setReplicateQty] = useState('1');
  const [replicateError, setReplicateError] = useState('');
  const [confirmAction, setConfirmAction] = useState<'deleteCurrent' | 'clearForm' | null>(null);

  const showFormFeedback = (type: 'success' | 'error', text: string) => {
    setFormFeedback({ type, text });
  };

  const scheduleValidationTrigger = useCallback(
    (delayMs = 100) => {
      if (validationTimerRef.current !== null) {
        window.clearTimeout(validationTimerRef.current);
      }
      validationTimerRef.current = window.setTimeout(() => {
        validationTimerRef.current = null;
        void trigger();
      }, delayMs);
    },
    [trigger]
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.currentValues || (parsed.multiDocs && parsed.multiDocs.length > 0))) {
          const vals = parsed.currentValues || (parsed.multiDocs && parsed.multiDocs[0]) || {};
          const hasContent = Boolean(
            vals.icFolha || vals.icParam || vals.icQuadra || vals.icLoteCTM ||
            vals.endereco || vals.proprietario || vals.cep || vals.areaTerreno || vals.areaEdificada ||
            (parsed.multiDocs && parsed.multiDocs.length > 1)
          );
          if (hasContent) {
            setPendingDraft(parsed);
            setShowDraftBanner(true);
          }
        }
      }
    } catch (err) {
      console.error('Erro ao carregar rascunho local:', err);
    }
  }, [draftKey]);

  const handleRestoreDraft = () => {
    if (!pendingDraft) return;
    try {
      if (pendingDraft.multiDocs && pendingDraft.multiDocs.length > 0) {
        setMultiDocs(pendingDraft.multiDocs);
        const idx = pendingDraft.activeDocIndex || 0;
        setActiveDocIndex(idx);
        reset(pendingDraft.multiDocs[idx] || pendingDraft.currentValues);
      } else if (pendingDraft.currentValues) {
        reset(pendingDraft.currentValues);
      }
      setShowDraftBanner(false);
      const savedDate = parseValidDate(pendingDraft.savedAt);
      if (savedDate) {
        setLastAutosaveTime(
          savedDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
      }
      scheduleValidationTrigger(150);
    } catch (err) {
      console.error('Erro ao restaurar rascunho:', err);
      showFormFeedback('error', 'Não foi possível restaurar todos os dados do rascunho.');
    }
  };

  const handleDiscardDraft = () => {
    try {
      localStorage.removeItem(draftKey);
    } catch (e) {
      console.error(e);
    }
    setPendingDraft(null);
    setShowDraftBanner(false);
    setLastAutosaveTime(null);
  };

  // Real-time debounced autosave effect
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const subscription = watch(() => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        const currentValues = getValues();
        const currentMultiDocs = multiDocsRef.current;
        const currentDocIndex = activeDocIndexRef.current;
        const hasContent = Boolean(
          currentValues.icFolha || currentValues.icParam || currentValues.icQuadra ||
          currentValues.icLoteCTM || currentValues.endereco || currentValues.proprietario ||
          currentValues.cep || currentValues.areaTerreno || currentValues.areaEdificada ||
          (currentMultiDocs && currentMultiDocs.length > 1)
        );

        if (!hasContent) return;

        try {
          setIsAutosaving(true);
          const docsToSave = [...currentMultiDocs];
          if (docsToSave.length > 0) {
            docsToSave[currentDocIndex] = { ...docsToSave[currentDocIndex], ...currentValues };
          }
          const draftData = {
            currentValues,
            multiDocs: docsToSave,
            activeDocIndex: currentDocIndex,
            savedAt: new Date().toISOString(),
          };
          localStorage.setItem(draftKey, JSON.stringify(draftData));
          const timeStr = new Date().toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          setLastAutosaveTime(timeStr);
        } catch (err) {
          console.error('Erro no autosave:', err);
          showFormFeedback(
            'error',
            'Não foi possível salvar o rascunho local (armazenamento cheio ou bloqueado).'
          );
        } finally {
          if (autosaveBadgeTimerRef.current !== null) {
            window.clearTimeout(autosaveBadgeTimerRef.current);
          }
          autosaveBadgeTimerRef.current = window.setTimeout(() => setIsAutosaving(false), 400);
        }
      }, 1000);
    });

    return () => {
      subscription.unsubscribe();
      clearTimeout(timeoutId);
    };
  }, [watch, getValues, draftKey]);

  useEffect(() => {
    if (!loadId && idsList.length === 0) {
      setLoadingRecord(false);
      return;
    }
    if (loadId) {
      let active = true;
      setLoadingRecord(true);
      const loadData = async () => {
        try {
          const docRef = doc(db, 'censos', loadId);
          const docSnap = await getDoc(docRef);
          if (!active) return;
          if (docSnap.exists()) {
            const data = docSnap.data();
            data.id = docSnap.id;
            reset(data);
            scheduleValidationTrigger(100);
          } else {
            showFormFeedback('error', 'A ficha solicitada não foi encontrada no banco de dados.');
          }
        } catch (error) {
          console.error('Erro ao carregar censo:', error);
          if (active) {
            showFormFeedback(
              'error',
              'Não foi possível carregar os dados desta ficha. Verifique sua conexão e recarregue a página.'
            );
          }
        } finally {
          if (active) setLoadingRecord(false);
        }
      };
      loadData();
      return () => {
        active = false;
      };
    }
  }, [loadId, idsList.length, reset, scheduleValidationTrigger]);

  useEffect(() => {
    if (idsList.length > 0) {
      let active = true;
      setLoadingRecord(true);
      const loadAllData = async () => {
        try {
          const promises = idsList.map((id) => getDoc(doc(db, 'censos', id)));
          const snaps = await Promise.all(promises);
          if (!active) return;
          const docs = snaps
            .filter((snap) => snap.exists())
            .map((snap) => ({ ...snap.data(), id: snap.id }));

          const sortedDocs = docs.sort((a: any, b: any) => {
            const blockA = String(a.icBloco || '').padStart(5, '0');
            const blockB = String(b.icBloco || '').padStart(5, '0');
            if (blockA !== blockB) {
              return blockA.localeCompare(blockB);
            }
            const econA = String(a.icEconomia || '').padStart(5, '0');
            const econB = String(b.icEconomia || '').padStart(5, '0');
            return econA.localeCompare(econB);
          });

          if (sortedDocs.length > 0) {
            setMultiDocs(sortedDocs);
            setActiveDocIndex(0);
            reset(sortedDocs[0]);
            scheduleValidationTrigger(100);
          } else {
            showFormFeedback('error', 'Nenhuma das fichas selecionadas foi encontrada.');
          }
        } catch (error) {
          console.error('Erro ao carregar multiplos censos:', error);
          if (active) {
            showFormFeedback(
              'error',
              'Não foi possível carregar o lote de fichas. Verifique sua conexão e recarregue a página.'
            );
          }
        } finally {
          if (active) setLoadingRecord(false);
        }
      };
      loadAllData();
      return () => {
        active = false;
      };
    }
  }, [idsList, reset, scheduleValidationTrigger]);

  const [bairrosList, setBairrosList] = useState<{ codigo: string; nome: string }[]>([]);

  useEffect(() => {
    let active = true;
    const fetchBairros = async () => {
      try {
        const bairrosRef = collection(db, 'bairros');
        const snapshot = await getDocs(bairrosRef);
        if (!active) return;
        const bairros = snapshot.docs.map((d) => d.data() as { codigo: string; nome: string });
        bairros.sort((a, b) => a.nome.localeCompare(b.nome));
        setBairrosList(bairros);
      } catch (err) {
        console.error('Erro ao carregar bairros:', err);
      }
    };
    fetchBairros();
    return () => {
      active = false;
    };
  }, []);

  const [activeTab, setActiveTab] = useState<TabType>('identificacao');
  const isConstrucaoEnabled = parseFloat(areaOcupadaVal?.toString().replace(',', '.') || '0') > 0;
  const qtdTestadasNum = Number(qtdTestadasVal || 1);

  useEffect(() => {
    if (!isConstrucaoEnabled) {
      setValue('estadoEdificacao', '0');
      trigger('estadoEdificacao');
    }
  }, [isConstrucaoEnabled, setValue, trigger]);

  const isOneOfGroupSelected = !!(
    casaAlinhada || casaRecuada || apartamentos || escritorios || comercio || outros
  );

  const hasTabError = (tab: TabType) => {
    const fields = TAB_FIELDS[tab];
    if (!fields) return false;
    if (tab === 'construcao' && !isConstrucaoEnabled) return false;
    return fields.some((field) => !!errors[field]);
  };

  const fieldBaseClass =
    'w-full min-h-[44px] sm:min-h-[38px] bg-white hover:bg-slate-50/70 focus:bg-white border rounded-lg px-3 py-1.5 text-base sm:text-sm font-medium text-slate-900 transition-colors focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed';

  const inputClass = (fieldName: string, extraClass = '') => {
    const hasError = !!errors[fieldName];
    return `${fieldBaseClass} ${extraClass} ${
      hasError
        ? 'border-status-danger-solid bg-status-danger-bg/35 ring-1 ring-status-danger-border focus:border-status-danger focus:ring-status-danger-border'
        : 'border-slate-300'
    }`;
  };

  const fieldAriaProps = (fieldName: string) => {
    const hasError = !!errors[fieldName];
    return {
      'aria-invalid': hasError || undefined,
      'aria-describedby': hasError ? `${fieldName}-error` : undefined,
    };
  };

  const renderFieldError = (fieldName: string, fallbackMessage = 'Campo obrigatório') => {
    const err = errors[fieldName];
    if (!err) return null;
    const message =
      typeof err.message === 'string' && err.message.trim() ? err.message : fallbackMessage;
    return (
      <p
        id={`${fieldName}-error`}
        role="alert"
        className="text-[11px] font-semibold text-status-danger mt-1"
      >
        {message}
      </p>
    );
  };

  const handleCimTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, current: TabType) => {
    const enabledTabs = (Object.keys(TAB_LABELS) as TabType[]).filter(
      (t) => !(t === 'construcao' && !isConstrucaoEnabled)
    );
    const idx = enabledTabs.indexOf(current);
    if (idx === -1) return;
    let nextTab: TabType | null = null;
    if (e.key === 'ArrowRight') {
      nextTab = enabledTabs[(idx + 1) % enabledTabs.length];
    } else if (e.key === 'ArrowLeft') {
      nextTab = enabledTabs[(idx - 1 + enabledTabs.length) % enabledTabs.length];
    } else if (e.key === 'Home') {
      nextTab = enabledTabs[0];
    } else if (e.key === 'End') {
      nextTab = enabledTabs[enabledTabs.length - 1];
    }
    if (nextTab) {
      e.preventDefault();
      setActiveTab(nextTab);
      requestAnimationFrame(() => document.getElementById(`tab-${nextTab}`)?.focus());
    }
  };

  const labelClass = 'block text-xs font-bold text-slate-700 mb-1';

  const handleDecimalFormat = (e: React.FocusEvent<HTMLInputElement>, fieldName: string) => {
    if (e.target.value) {
      const val = parseFloat(e.target.value.replace(',', '.'));
      if (!isNaN(val)) {
        setValue(fieldName as any, val.toFixed(2));
      }
    }
  };

  const handleFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter') return;
    const target = e.target as HTMLElement;
    if (
      target.tagName !== 'INPUT' ||
      (target as HTMLInputElement).type === 'submit' ||
      (target as HTMLInputElement).type === 'button'
    ) {
      return;
    }
    const form = e.currentTarget;
    if (target.closest('form') !== form) return;

    e.preventDefault();
    const elements = Array.from(form.elements).filter((el): el is HTMLElement => {
      if (el.hasAttribute('disabled')) return false;
      if (!['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(el.tagName)) return false;
      return (el as HTMLElement).offsetParent !== null;
    });
    const index = elements.indexOf(target);
    if (index > -1 && index < elements.length - 1) {
      elements[index + 1].focus();
    }
  };

  const fetchCep = async (cep: string, type: 'entrega' | 'imovel') => {
    const cleanCep = cep.replace(/\D/g, '');
    if (cleanCep.length !== 8) return;

    cepAbortRef.current?.abort();
    const controller = new AbortController();
    cepAbortRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 6000);

    try {
      const response = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`, {
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (data.erro) {
        showFormFeedback(
          'error',
          `CEP ${cleanCep} não encontrado no ViaCEP. Preencha o endereço manualmente.`
        );
        return;
      }
      if (type === 'entrega') {
        setValue('enderecoEntrega', data.logradouro || '');
        setValue(
          'bairroEntrega',
          `${data.bairro || ''} / ${data.localidade || ''} / ${data.uf || ''}`
        );
      } else {
        setValue('endereco', data.logradouro || '');
        setValue('bairroLoteamento', data.bairro || '');
      }
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError' && !timedOut) {
        return;
      }
      console.error('Erro ao buscar CEP', e);
      showFormFeedback(
        'error',
        timedOut
          ? 'Tempo esgotado ao consultar o CEP. Preencha o endereço manualmente.'
          : 'Não foi possível consultar o CEP no momento. Você pode preencher o endereço manualmente.'
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (cepAbortRef.current === controller) {
        cepAbortRef.current = null;
      }
    }
  };

  const handleSubTabChange = (index: number) => {
    if (index < 0 || index >= multiDocs.length || index === activeDocIndex) return;
    const currentValues = getValues();
    const updatedDocs = [...multiDocs];
    updatedDocs[activeDocIndex] = { ...updatedDocs[activeDocIndex], ...currentValues };
    setMultiDocs(updatedDocs);
    setActiveDocIndex(index);
    reset(updatedDocs[index]);
    scheduleValidationTrigger(100);
  };

  const handleReplicate = async () => {
    const isFormValid = await trigger();
    if (!isFormValid) {
      showFormFeedback(
        'error',
        'Preencha todos os campos obrigatórios antes de replicar esta ficha.'
      );
      return;
    }
    setReplicateQty('1');
    setReplicateError('');
    setReplicateModalOpen(true);
  };

  const handleConfirmReplicate = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseInt(replicateQty, 10);
    if (isNaN(qty) || qty <= 0 || qty > 50) {
      setReplicateError('Quantidade inválida. Digite um número inteiro de 1 a 50.');
      return;
    }

    const currentValues = getValues();
    const newDocs = [];

    const currentEconStr = currentValues.icEconomia || '000';
    let currentEcon = parseInt(currentEconStr, 10);
    if (isNaN(currentEcon)) currentEcon = 0;

    for (let i = 1; i <= qty; i++) {
      const nextEconStr = (currentEcon + i).toString().padStart(3, '0');
      newDocs.push({
        ...currentValues,
        id: 'novo_' + Date.now() + '_' + i,
        icEconomia: nextEconStr,
      });
    }

    const updatedDocs = [...multiDocs];
    if (updatedDocs.length === 0) {
      updatedDocs.push(currentValues);
    } else {
      updatedDocs[activeDocIndex] = currentValues;
    }

    updatedDocs.push(...newDocs);
    setMultiDocs(updatedDocs);

    try {
      const draftData = {
        currentValues,
        multiDocs: updatedDocs,
        activeDocIndex,
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem(draftKey, JSON.stringify(draftData));
      setLastAutosaveTime(
        new Date().toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    } catch (err) {
      console.error('Erro ao salvar rascunho pós-replicação:', err);
    }

    setReplicateModalOpen(false);
    showFormFeedback(
      'success',
      `${qty} ${qty === 1 ? 'cópia criada' : 'cópias criadas'} e abertas no trilho superior.`
    );
  };

  const handleDeleteCurrent = () => {
    if (multiDocs.length === 0 && !loadId) {
      showFormFeedback('error', 'Nenhum documento salvo ou em lote para excluir.');
      return;
    }
    setConfirmAction('deleteCurrent');
  };

  const executeDeleteCurrent = async () => {
    if (savingRef.current) return;
    let docIdToDelete = loadId;
    if (multiDocs.length > 0) {
      const docToDelete = multiDocs[activeDocIndex];
      if (docToDelete) docIdToDelete = docToDelete.id;
    }

    if (!docIdToDelete) {
      setConfirmAction(null);
      return;
    }

    try {
      savingRef.current = true;
      setIsSaving(true);

      if (!docIdToDelete.toString().startsWith('novo_')) {
        await deleteDoc(doc(db, 'censos', docIdToDelete));
        removeCensoFromCache(docIdToDelete);
      }

      try {
        localStorage.removeItem(draftKey);
      } catch (e) {
        console.error(e);
      }
      setPendingDraft(null);
      setShowDraftBanner(false);
      setLastAutosaveTime(null);
      setConfirmAction(null);

      if (multiDocs.length > 0) {
        const updatedDocs = [...multiDocs];
        updatedDocs.splice(activeDocIndex, 1);
        setMultiDocs(updatedDocs);

        if (updatedDocs.length === 0) {
          navigate(CIM_BASE_PATH);
        } else {
          const newIndex = activeDocIndex > 0 ? activeDocIndex - 1 : 0;
          setActiveDocIndex(newIndex);
          reset(updatedDocs[newIndex]);
          showFormFeedback('success', 'Guia excluída com sucesso.');
        }
      } else {
        navigate(CIM_BASE_PATH);
      }
    } catch (error) {
      console.error('Erro ao excluir documento:', error);
      setConfirmAction(null);
      showFormFeedback('error', 'Erro ao excluir a ficha. Verifique sua conexão e tente novamente.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleSaveCurrent = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      const isFormValid = await trigger();
      if (!isFormValid) {
        showFormFeedback('error', 'Preencha todos os campos obrigatórios da aba atual.');
        return;
      }

      const currentValues = getValues();
      let docIdToSave = loadId;

      if (multiDocs.length > 0) {
        docIdToSave = multiDocs[activeDocIndex]?.id;
      }

      let newDocId: string | null = null;
      if (docIdToSave && !docIdToSave.startsWith('novo_')) {
        await setDoc(doc(db, 'censos', docIdToSave), {
          ...currentValues,
          responsavel: userName,
          dataLevantamento: currentValues.dataLevantamento || serverTimestamp(),
        });
      } else {
        const docRef = await addDoc(collection(db, 'censos'), {
          ...currentValues,
          responsavel: userName,
          dataLevantamento: serverTimestamp(),
        });
        newDocId = docRef.id;
      }

      const resolvedId = newDocId ?? docIdToSave;
      if (resolvedId) {
        upsertCensosInCache([
          {
            ...currentValues,
            id: resolvedId,
            responsavel: userName,
            dataLevantamento: currentValues.dataLevantamento || new Date().toISOString(),
          },
        ]);
      }

      if (newDocId) {
        if (multiDocs.length > 0) {
          const updatedDocs = [...multiDocs];
          updatedDocs[activeDocIndex].id = newDocId;
          setMultiDocs(updatedDocs);
        } else {
          navigate(`${CIM_BASE_PATH}/form?id=${newDocId}`, { replace: true });
        }
      }

      try {
        localStorage.removeItem(draftKey);
      } catch (e) {
        console.error(e);
      }
      setPendingDraft(null);
      setShowDraftBanner(false);

      setSaveSuccess(true);
      if (postSaveTimerRef.current !== null) {
        window.clearTimeout(postSaveTimerRef.current);
      }
      postSaveTimerRef.current = window.setTimeout(() => {
        setSaveSuccess(false);
      }, 2000);
    } catch (e) {
      console.error(e);
      showFormFeedback('error', 'Erro ao salvar a ficha. Verifique sua conexão e tente novamente.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleSaveAll = async (e?: any) => {
    if (e && e.preventDefault) e.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      const isFormValid = await trigger();
      if (!isFormValid) {
        showFormFeedback('error', 'A aba atual possui campos obrigatórios pendentes.');
        return;
      }

      let docsToSave: any[] = [];
      if (multiDocs.length > 0) {
        const currentValues = getValues();
        const finalDocs = [...multiDocs];
        finalDocs[activeDocIndex] = { ...finalDocs[activeDocIndex], ...currentValues };
        docsToSave = finalDocs;
      } else {
        const currentValues = getValues();
        docsToSave = [currentValues];
        if (loadId) docsToSave[0].id = loadId;
      }

      const promises = docsToSave.map(async (d) => {
        const { id, ...saveData } = d;
        const localTimestamp = saveData.dataLevantamento || new Date().toISOString();
        if (id && !id.toString().startsWith('novo_')) {
          await setDoc(doc(db, 'censos', id), {
            ...saveData,
            responsavel: userName,
            dataLevantamento: saveData.dataLevantamento || serverTimestamp(),
          });
          return { ...saveData, id, responsavel: userName, dataLevantamento: localTimestamp };
        } else {
          const docRef = await addDoc(collection(db, 'censos'), {
            ...saveData,
            responsavel: userName,
            dataLevantamento: saveData.dataLevantamento || serverTimestamp(),
          });
          return {
            ...saveData,
            id: docRef.id,
            responsavel: userName,
            dataLevantamento: localTimestamp,
          };
        }
      });

      const savedDocs = await Promise.all(promises);
      upsertCensosInCache(savedDocs);

      if (multiDocs.length > 0) {
        setMultiDocs(savedDocs);
      } else if (savedDocs.length === 1) {
        navigate(`${CIM_BASE_PATH}/form?id=${savedDocs[0].id}`, { replace: true });
      }

      try {
        localStorage.removeItem(draftKey);
      } catch (e) {
        console.error(e);
      }
      setPendingDraft(null);
      setShowDraftBanner(false);

      setSaveSuccess(true);
      if (postSaveTimerRef.current !== null) {
        window.clearTimeout(postSaveTimerRef.current);
      }
      postSaveTimerRef.current = window.setTimeout(() => {
        setSaveSuccess(false);
        navigate(CIM_BASE_PATH);
      }, 2000);
    } catch (e) {
      console.error(e);
      showFormFeedback('error', 'Erro ao salvar as fichas. Verifique sua conexão e tente novamente.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleClear = () => {
    setConfirmAction('clearForm');
  };

  const executeClearForm = () => {
    const currentValues = getValues();
    const clearedValues = Object.keys(currentValues).reduce(
      (acc, key) => {
        acc[key] = '';
        return acc;
      },
      {} as Record<string, any>
    );

    clearedValues.responsavel = userName;
    clearedValues.dataLevantamentoInput = getLocalIsoDate();

    reset(clearedValues);

    try {
      localStorage.removeItem(draftKey);
    } catch (e) {
      console.error(e);
    }
    setPendingDraft(null);
    setShowDraftBanner(false);
    setLastAutosaveTime(null);
    setConfirmAction(null);
    showFormFeedback('success', 'Campos do formulário limpos.');

    scheduleValidationTrigger(100);
  };

  const renderOptionsBox = (name: string, title: string, options: string[]) => {
    const isRequiredInTxt = REQUIRED_OPTION_FIELDS.has(name);
    const isConstrucaoField = CONSTRUCAO_OPTION_FIELDS.has(name);
    const isFieldRequired = isRequiredInTxt && (!isConstrucaoField || isConstrucaoEnabled);
    const isGroupField = CONSTRUCAO_GROUP.includes(name);
    const hasError = !!errors[name];
    const selectId = `opt-${name}`;

    return (
      <div className="min-w-0">
        <label
          htmlFor={selectId}
          className={`block text-[11px] font-bold uppercase tracking-wide mb-1 truncate ${
            hasError ? 'text-status-danger' : 'text-slate-700'
          }`}
          title={title}
        >
          {title}
          {isFieldRequired && <span className="text-status-danger-solid ml-0.5">*</span>}
        </label>
        <select
          id={selectId}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? `${name}-error` : undefined}
          {...register(name, {
            required: isFieldRequired && !isGroupField,
            validate: isGroupField
              ? () => {
                  if (!isConstrucaoEnabled) return true;
                  return isOneOfGroupSelected || 'Obrigatório selecionar um tipo';
                }
              : undefined,
            onChange: isGroupField
              ? (e) => {
                  const val = e.target.value;
                  if (val) {
                    CONSTRUCAO_GROUP.forEach((f) => {
                      if (f !== name) setValue(f, '');
                    });
                  }
                  trigger(CONSTRUCAO_GROUP);
                }
              : undefined,
          })}
          disabled={isConstrucaoField && !isConstrucaoEnabled}
          className={`w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 rounded-lg border text-base sm:text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            hasError
              ? 'border-status-danger-solid bg-status-danger-bg/45 text-status-danger ring-1 ring-status-danger-border focus:border-status-danger'
              : 'border-slate-300 bg-white text-slate-900 hover:border-slate-400 focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20'
          }`}
        >
          <option value="">Selecionar...</option>
          {options.map((opt) => {
            const match = opt.match(/^([0-9a-zA-Z]+)/);
            const code = match ? match[1] : opt;
            return (
              <option key={opt} value={code}>
                {opt}
              </option>
            );
          })}
        </select>
        {renderFieldError(
          name,
          isGroupField ? 'Selecione ao menos um tipo construtivo' : 'Seleção obrigatória'
        )}
      </div>
    );
  };

  const multiInscriptionsList = useMemo(() => {
    return multiDocs.map((d) => {
      const folha = d.icFolha || '00000';
      const param = d.icParam || '00';
      const quadra = d.icQuadra || '00';
      const ctm = d.icLoteCTM || '0000';
      const bloco = d.icBloco || '00';
      const econ = d.icEconomia || '000';
      return `${folha}-${param}-${quadra}-${ctm}-${bloco}-${econ}`;
    });
  }, [multiDocs]);

  return (
    <div className="animate-fade-up">
      <CimSubNav
        formInscription={formattedInscription}
        multiInscriptions={multiInscriptionsList}
        activeDocIndex={activeDocIndex}
        onTabClick={handleSubTabChange}
      />

      <div>
        {saveSuccess && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 bg-status-success-solid text-white px-4 py-2.5 rounded-xl flex items-center font-bold shadow-md animate-fade-up text-sm"
          >
            <CheckCircle size={18} className="mr-2 shrink-0" aria-hidden="true" />
            <span>Salvo com sucesso!</span>
          </div>
        )}

        {formFeedback && (
          <div
            role={formFeedback.type === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`mb-4 rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2 animate-fade-up ${
              formFeedback.type === 'success'
                ? 'bg-status-success-bg border-status-success-border text-status-success'
                : 'bg-status-danger-bg border-status-danger-border text-status-danger'
            }`}
          >
            <span>{formFeedback.text}</span>
            <button
              type="button"
              onClick={() => setFormFeedback(null)}
              aria-label="Fechar aviso"
              className="touch-icon-btn min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center rounded-md hover:bg-black/5 cursor-pointer"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Banner de Rascunho Pendente */}
        {showDraftBanner && pendingDraft && (
          <section
            aria-label="Recuperação de rascunho"
            className="bg-status-warning-bg border border-status-warning-border rounded-xl p-4 mb-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-up"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 bg-status-warning-subtle text-status-warning rounded-lg shrink-0">
                <Clock size={20} aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-status-warning-strong">
                  Rascunho não salvo recuperado do seu computador
                </h2>
                <p className="text-xs text-status-warning mt-0.5">
                  {(() => {
                    const savedDate = parseValidDate(pendingDraft.savedAt);
                    return savedDate ? (
                      <>
                        Existe uma versão salva localmente em{' '}
                        <strong className="tabular-nums">
                          {savedDate.toLocaleDateString('pt-BR')} às{' '}
                          {savedDate.toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </strong>
                      </>
                    ) : (
                      <>Existe uma versão salva localmente</>
                    );
                  })()}
                  {pendingDraft.multiDocs && pendingDraft.multiDocs.length > 1
                    ? ` (${pendingDraft.multiDocs.length} guias)`
                    : ''}
                  . Deseja restaurar para continuar de onde parou?
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
              <button
                type="button"
                onClick={handleRestoreDraft}
                className="min-h-[44px] sm:min-h-[38px] bg-status-warning-solid hover:bg-status-warning text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Restaurar Rascunho</span>
              </button>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="min-h-[44px] sm:min-h-[38px] bg-white hover:bg-status-warning-subtle text-status-warning-strong border border-status-warning-border px-3.5 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1 cursor-pointer"
              >
                <X size={14} aria-hidden="true" />
                <span>Descartar</span>
              </button>
            </div>
          </section>
        )}

        {loadingRecord ? (
          <div
            role="status"
            aria-live="polite"
            className="bg-white border border-slate-200 rounded-2xl p-16 flex flex-col items-center justify-center gap-3 text-slate-600 shadow-xs"
          >
            <Loader2 size={28} className="animate-spin text-brand-dark" aria-hidden="true" />
            <span className="text-sm font-medium">Carregando dados da ficha cadastral...</span>
          </div>
        ) : (
        <form onSubmit={handleSaveAll} onKeyDown={handleFormKeyDown} className="space-y-4">
          {/* DOCUMENT SHEET */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 text-slate-800 font-sans shadow-xs">
            {/* Título conciso da Ficha + Abas de Seção */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-4 mb-5">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                  Ficha de Atualização Cadastral (FAC)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Preencha as seções obrigatórias marcadas com * para liberar o salvamento.
                  {!isConstrucaoEnabled && (
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      A seção Construção é liberada ao informar Área Ocupada &gt; 0 na aba Terreno.
                    </span>
                  )}
                </p>
              </div>

              <div className="relative min-w-0 lg:shrink-0">
                <div
                  role="tablist"
                  aria-label="Seções da ficha cadastral"
                  className="flex items-center gap-1.5 overflow-x-auto scroll-px-2 pr-6 lg:pr-0 pb-1 lg:pb-0"
                >
                {(Object.keys(TAB_LABELS) as TabType[]).map((tab) => {
                  const disabledTab = tab === 'construcao' && !isConstrucaoEnabled;
                  const isSelected = activeTab === tab;
                  const tabHasError = hasTabError(tab);
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      id={`tab-${tab}`}
                      tabIndex={isSelected ? 0 : -1}
                      aria-selected={isSelected}
                      aria-controls={`panel-${tab}`}
                      title={
                        disabledTab
                          ? 'Informe Área Ocupada > 0 na aba Terreno para habilitar esta seção'
                          : undefined
                      }
                      onClick={() => {
                        if (disabledTab) return;
                        setActiveTab(tab);
                      }}
                      onKeyDown={(e) => handleCimTabKeyDown(e, tab)}
                      disabled={disabledTab}
                      className={`min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl font-bold text-xs tracking-wide whitespace-nowrap shrink-0 transition-colors relative border ${
                        disabledTab
                          ? 'bg-slate-100 text-slate-500 border-slate-200 cursor-not-allowed'
                          : isSelected
                            ? 'bg-brand-dark text-white border-brand-dark shadow-xs cursor-pointer'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-brand-dark cursor-pointer'
                      }`}
                    >
                      {TAB_LABELS[tab]}
                      {tabHasError && (
                        <span
                          aria-label="Aba contém campos obrigatórios pendentes"
                          className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-status-danger-solid border-2 border-white rounded-full"
                        />
                      )}
                    </button>
                  );
                })}
                </div>
                <div
                  aria-hidden="true"
                  className="lg:hidden pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-white to-transparent"
                />
              </div>
            </div>

            {/* TAB: IDENTIFICAÇÃO */}
            <div
              id="panel-identificacao"
              role="tabpanel"
              aria-labelledby="tab-identificacao"
              className={activeTab === 'identificacao' ? 'animate-fade-up space-y-5' : 'hidden'}
            >
              {/* Levantamento */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50/60 border border-slate-200 rounded-xl">
                <div>
                  <label htmlFor="responsavel" className={labelClass}>
                    Levantamento efetuado por
                  </label>
                  <input
                    id="responsavel"
                    type="text"
                    {...register('responsavel')}
                    defaultValue={userName}
                    className={inputClass('responsavel')}
                  />
                </div>
                <div>
                  <label htmlFor="dataLevantamentoInput" className={labelClass}>
                    Data do Levantamento <span className="text-status-danger-solid">*</span>
                  </label>
                  <input
                    id="dataLevantamentoInput"
                    type="date"
                    {...fieldAriaProps('dataLevantamentoInput')}
                    {...register('dataLevantamentoInput', { required: true })}
                    className={inputClass('dataLevantamentoInput')}
                  />
                  {renderFieldError('dataLevantamentoInput', 'Informe a data do levantamento')}
                </div>
                <div>
                  <label htmlFor="atualizacaoFeita" className={labelClass}>
                    Atualização feita através de <span className="text-status-danger-solid">*</span>
                  </label>
                  <input
                    id="atualizacaoFeita"
                    type="text"
                    {...fieldAriaProps('atualizacaoFeita')}
                    {...register('atualizacaoFeita', { required: true })}
                    className={inputClass('atualizacaoFeita')}
                  />
                  {renderFieldError('atualizacaoFeita', 'Informe a origem da atualização')}
                </div>
              </div>

              {/* Inscrição Cadastral e Anterior */}
              <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
                <fieldset className="border border-slate-200 rounded-xl p-4 bg-white">
                  <legend className="text-xs font-extrabold text-brand-dark uppercase tracking-wider px-1">
                    Inscrição Cadastral <span className="text-status-danger-solid">*</span>
                  </legend>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5 mt-2">
                    <div>
                      <label htmlFor="icFolha" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Folha
                      </label>
                      <select
                        id="icFolha"
                        {...fieldAriaProps('icFolha')}
                        {...register('icFolha', { required: true })}
                        className={inputClass('icFolha', 'text-center px-1.5 font-mono text-xs cursor-pointer')}
                      >
                        <option value="">—</option>
                        {FOLHAS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                      {renderFieldError('icFolha', 'Obrigatório')}
                    </div>
                    <div>
                      <label htmlFor="icParam" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Param.
                      </label>
                      <select
                        id="icParam"
                        {...fieldAriaProps('icParam')}
                        {...register('icParam', { required: true })}
                        className={inputClass('icParam', 'text-center px-1.5 font-mono text-xs cursor-pointer')}
                      >
                        <option value="">—</option>
                        {PARAMETROS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                      {renderFieldError('icParam', 'Obrigatório')}
                    </div>
                    <div>
                      <label htmlFor="icQuadra" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Quadra
                      </label>
                      <input id="icQuadra" type="text" {...fieldAriaProps('icQuadra')} {...register('icQuadra', { required: true })} className={inputClass('icQuadra', 'text-center px-1.5 font-mono text-xs')} />
                      {renderFieldError('icQuadra', 'Obrigatório')}
                    </div>
                    <div>
                      <label htmlFor="icLoteCTM" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Lote CTM
                      </label>
                      <input id="icLoteCTM" type="text" {...fieldAriaProps('icLoteCTM')} {...register('icLoteCTM', { required: true })} className={inputClass('icLoteCTM', 'text-center px-1.5 font-mono text-xs')} />
                      {renderFieldError('icLoteCTM', 'Obrigatório')}
                    </div>
                    <div>
                      <label htmlFor="icBloco" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Bloco
                      </label>
                      <input id="icBloco" type="text" {...fieldAriaProps('icBloco')} {...register('icBloco', { required: true })} className={inputClass('icBloco', 'text-center px-1.5 font-mono text-xs')} />
                      {renderFieldError('icBloco', 'Obrigatório')}
                    </div>
                    <div>
                      <label htmlFor="icEconomia" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Economia
                      </label>
                      <input id="icEconomia" type="text" {...fieldAriaProps('icEconomia')} {...register('icEconomia', { required: true })} className={inputClass('icEconomia', 'text-center px-1.5 font-mono text-xs')} />
                      {renderFieldError('icEconomia', 'Obrigatório')}
                    </div>
                    <div>
                      <label htmlFor="icFace" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Face
                      </label>
                      <input id="icFace" type="text" {...fieldAriaProps('icFace')} {...register('icFace', { required: true })} className={inputClass('icFace', 'text-center px-1.5 font-mono text-xs')} />
                      {renderFieldError('icFace', 'Obrigatório')}
                    </div>
                  </div>
                </fieldset>

                <fieldset className="border border-slate-200 rounded-xl p-4 bg-white">
                  <legend className="text-xs font-extrabold text-brand-dark uppercase tracking-wider px-1">
                    Inscrição Anterior
                  </legend>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 mt-2">
                    <div>
                      <label htmlFor="iaFolha" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Folha
                      </label>
                      <select id="iaFolha" {...register('iaFolha')} className={inputClass('iaFolha', 'text-center px-1.5 font-mono text-xs cursor-pointer')}>
                        <option value="">—</option>
                        {FOLHAS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="iaParam" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Param.
                      </label>
                      <select id="iaParam" {...register('iaParam')} className={inputClass('iaParam', 'text-center px-1.5 font-mono text-xs cursor-pointer')}>
                        <option value="">—</option>
                        {PARAMETROS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="iaQuadra" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Quadra
                      </label>
                      <input id="iaQuadra" type="text" {...register('iaQuadra')} className={inputClass('iaQuadra', 'text-center px-1.5 font-mono text-xs')} />
                    </div>
                    <div>
                      <label htmlFor="iaLoteCTM" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Lote CTM
                      </label>
                      <input id="iaLoteCTM" type="text" {...register('iaLoteCTM')} className={inputClass('iaLoteCTM', 'text-center px-1.5 font-mono text-xs')} />
                    </div>
                    <div>
                      <label htmlFor="iaBloco" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Bloco
                      </label>
                      <input id="iaBloco" type="text" {...register('iaBloco')} className={inputClass('iaBloco', 'text-center px-1.5 font-mono text-xs')} />
                    </div>
                    <div>
                      <label htmlFor="iaEconomia" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Economia
                      </label>
                      <input id="iaEconomia" type="text" {...register('iaEconomia')} className={inputClass('iaEconomia', 'text-center px-1.5 font-mono text-xs')} />
                    </div>
                  </div>
                </fieldset>
              </div>

              {/* Identificação */}
              <fieldset className="border border-slate-200 rounded-xl p-4 bg-white space-y-3">
                <legend className="text-xs font-extrabold text-slate-800 uppercase tracking-wider px-1">
                  Identificação
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="proprietario" className={labelClass}>
                      Proprietário
                    </label>
                    <input id="proprietario" type="text" {...register('proprietario')} className={inputClass('proprietario')} />
                  </div>
                  <div>
                    <label htmlFor="compromissario" className={labelClass}>
                      Compromissário
                    </label>
                    <input id="compromissario" type="text" {...register('compromissario')} className={inputClass('compromissario')} />
                  </div>
                  <div>
                    <label htmlFor="possuidor" className={labelClass}>
                      Possuidor
                    </label>
                    <input id="possuidor" type="text" {...register('possuidor')} className={inputClass('possuidor')} />
                  </div>
                </div>
              </fieldset>
            </div>

            {/* TAB: LOCALIZAÇÃO */}
            <div
              id="panel-localizacao"
              role="tabpanel"
              aria-labelledby="tab-localizacao"
              className={activeTab === 'localizacao' ? 'animate-fade-up space-y-5' : 'hidden'}
            >
              {/* Endereço de Entrega */}
              <fieldset className="border border-slate-200 rounded-xl p-4 bg-white space-y-4">
                <legend className="text-xs font-extrabold text-slate-800 uppercase tracking-wider px-1">
                  Endereço de Entrega
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="md:col-span-3">
                    <label htmlFor="enderecoEntrega" className={labelClass}>
                      Tp/CEP/Endereço, Nº/Complemento
                    </label>
                    <input id="enderecoEntrega" type="text" {...register('enderecoEntrega')} className={inputClass('enderecoEntrega')} />
                  </div>
                  <div>
                    <label htmlFor="cepEntrega" className={labelClass}>
                      CEP
                    </label>
                    <input
                      id="cepEntrega"
                      type="text"
                      {...register('cepEntrega', { onBlur: (e) => fetchCep(e.target.value, 'entrega') })}
                      className={inputClass('cepEntrega')}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="bairroEntrega" className={labelClass}>
                    Bairro / Cidade / Estado
                  </label>
                  <input id="bairroEntrega" type="text" {...register('bairroEntrega')} className={inputClass('bairroEntrega')} />
                </div>
              </fieldset>

              {/* Local do Imóvel */}
              <fieldset className="border border-slate-200 rounded-xl p-4 bg-white space-y-4">
                <legend className="text-xs font-extrabold text-brand-dark uppercase tracking-wider px-1">
                  Local do Imóvel <span className="text-status-danger-solid">*</span>
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-2">
                    <label htmlFor="cep" className={labelClass}>
                      CEP <span className="text-status-danger-solid">*</span>
                    </label>
                    <input
                      id="cep"
                      type="text"
                      {...fieldAriaProps('cep')}
                      {...register('cep', { required: true, onBlur: (e) => fetchCep(e.target.value, 'imovel') })}
                      className={inputClass('cep')}
                    />
                    {renderFieldError('cep', 'Informe o CEP')}
                  </div>
                  <div className="lg:col-span-5">
                    <label htmlFor="endereco" className={labelClass}>
                      Logradouro <span className="text-status-danger-solid">*</span>
                    </label>
                    <input id="endereco" type="text" {...fieldAriaProps('endereco')} {...register('endereco', { required: true })} className={inputClass('endereco')} />
                    {renderFieldError('endereco', 'Informe o logradouro')}
                  </div>
                  <div className="lg:col-span-2">
                    <label htmlFor="numero" className={labelClass}>
                      Nº <span className="text-status-danger-solid">*</span>
                    </label>
                    <input id="numero" type="text" {...fieldAriaProps('numero')} {...register('numero', { required: true })} className={inputClass('numero')} />
                    {renderFieldError('numero', 'Informe o número')}
                  </div>
                  <div className="lg:col-span-3">
                    <label htmlFor="complemento" className={labelClass}>
                      Complemento
                    </label>
                    <input id="complemento" type="text" {...register('complemento')} className={inputClass('complemento')} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-2">
                    <label htmlFor="codigoBairro" className={labelClass}>
                      Código <span className="text-status-danger-solid">*</span>
                    </label>
                    <input
                      id="codigoBairro"
                      type="text"
                      maxLength={4}
                      {...fieldAriaProps('codigoBairro')}
                      {...register('codigoBairro', { required: true })}
                      className={inputClass('codigoBairro', 'text-center font-mono')}
                    />
                    {renderFieldError('codigoBairro', 'Informe o código')}
                  </div>
                  <div className="lg:col-span-6">
                    <label htmlFor="bairroLoteamento" className={labelClass}>
                      Bairro ou Loteamento <span className="text-status-danger-solid">*</span>
                    </label>
                    <input
                      id="bairroLoteamento"
                      type="text"
                      list="bairros-list"
                      {...fieldAriaProps('bairroLoteamento')}
                      {...register('bairroLoteamento', {
                        required: true,
                        onChange: (e) => {
                          const selectedBairro = bairrosList.find((b) => b.nome === e.target.value);
                          if (selectedBairro) {
                            setValue('codigoBairro', selectedBairro.codigo);
                            trigger('codigoBairro');
                          }
                        },
                      })}
                      className={inputClass('bairroLoteamento')}
                    />
                    {renderFieldError('bairroLoteamento', 'Informe o bairro ou loteamento')}
                    <datalist id="bairros-list">
                      {bairrosList.map((b, i) => (
                        <option key={i} value={b.nome} />
                      ))}
                    </datalist>
                  </div>
                  <div className="lg:col-span-2">
                    <label htmlFor="quadra" className={labelClass}>
                      Quadra
                    </label>
                    <input id="quadra" type="text" {...register('quadra')} className={inputClass('quadra')} />
                  </div>
                  <div className="lg:col-span-2">
                    <label htmlFor="lote" className={labelClass}>
                      Lote(s)
                    </label>
                    <input id="lote" type="text" {...register('lote')} className={inputClass('lote')} />
                  </div>
                </div>

                <div>
                  <label htmlFor="codEmpreendimento" className={labelClass}>
                    Cód. / Empreendimento / Edifício
                  </label>
                  <input id="codEmpreendimento" type="text" {...register('codEmpreendimento')} className={inputClass('codEmpreendimento')} />
                </div>
              </fieldset>
            </div>

            {/* TAB: TERRENO */}
            <div
              id="panel-terreno"
              role="tabpanel"
              aria-labelledby="tab-terreno"
              className={activeTab === 'terreno' ? 'animate-fade-up space-y-6' : 'hidden'}
            >
              <fieldset className="border border-slate-200 rounded-xl p-4 bg-white">
                <legend className="text-xs font-extrabold text-brand-dark uppercase tracking-wider px-1">
                  Dimensões e Testadas
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-2">
                <div>
                  <label htmlFor="areaTerreno" className={labelClass}>
                    Área Terreno (m²) <span className="text-status-danger-solid">*</span>
                  </label>
                  <input
                    id="areaTerreno"
                    type="number"
                    step="0.01"
                    {...fieldAriaProps('areaTerreno')}
                    {...register('areaTerreno', {
                      required: true,
                      onBlur: (e) => handleDecimalFormat(e, 'areaTerreno'),
                    })}
                    className={inputClass('areaTerreno', 'text-right font-bold tabular-nums')}
                  />
                  {renderFieldError('areaTerreno', 'Informe a área do terreno')}
                </div>
                <div>
                  <label htmlFor="areaOcupada" className={labelClass}>
                    Área Ocupada (m²) <span className="text-status-danger-solid">*</span>
                  </label>
                  <input
                    id="areaOcupada"
                    type="number"
                    step="0.01"
                    {...fieldAriaProps('areaOcupada')}
                    {...register('areaOcupada', {
                      required: true,
                      onBlur: (e) => handleDecimalFormat(e, 'areaOcupada'),
                      onChange: () => {
                        if (areaTriggerTimerRef.current !== null) {
                          window.clearTimeout(areaTriggerTimerRef.current);
                        }
                        areaTriggerTimerRef.current = window.setTimeout(
                          () => trigger(['areaOcupada', ...TAB_FIELDS.construcao]),
                          150
                        );
                      },
                    })}
                    className={inputClass('areaOcupada', 'text-right font-bold tabular-nums')}
                  />
                  {renderFieldError('areaOcupada', 'Informe a área ocupada')}
                </div>
                <div>
                  <label htmlFor="testadaPrincipal" className={labelClass}>
                    Testada Princ. (m) <span className="text-status-danger-solid">*</span>
                  </label>
                  <input
                    id="testadaPrincipal"
                    type="number"
                    step="0.01"
                    {...fieldAriaProps('testadaPrincipal')}
                    {...register('testadaPrincipal', {
                      required: true,
                      onBlur: (e) => handleDecimalFormat(e, 'testadaPrincipal'),
                    })}
                    className={inputClass('testadaPrincipal', 'text-right font-bold tabular-nums')}
                  />
                  {renderFieldError('testadaPrincipal', 'Informe a testada principal')}
                </div>
                <div>
                  <label htmlFor="qtdTestadas" className={labelClass}>
                    Qtd. Testadas <span className="text-status-danger-solid">*</span>
                  </label>
                  <select
                    id="qtdTestadas"
                    {...fieldAriaProps('qtdTestadas')}
                    {...register('qtdTestadas', { required: true })}
                    className={inputClass('qtdTestadas', 'cursor-pointer')}
                  >
                    <option value="1">1 (Somente Princ.)</option>
                    <option value="2">2 Testadas</option>
                    <option value="3">3 Testadas</option>
                    <option value="4">4 Testadas</option>
                    <option value="5">5 Testadas</option>
                  </select>
                  {renderFieldError('qtdTestadas', 'Selecione a quantidade de testadas')}
                </div>
                </div>
              </fieldset>

              {qtdTestadasNum > 1 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50/60 border border-slate-200 rounded-xl">
                  {[2, 3, 4, 5].map((num) =>
                    qtdTestadasNum >= num ? (
                      <div key={num} className="grid grid-cols-3 gap-2">
                        <div className="col-span-2">
                          <label htmlFor={`testada${num}`} className={labelClass}>
                            Testada {num}
                          </label>
                          <input
                            id={`testada${num}`}
                            type="text"
                            {...register(`testada${num}`)}
                            className={inputClass(`testada${num}`)}
                          />
                        </div>
                        <div>
                          <label htmlFor={`face${num}`} className={labelClass}>
                            Face {num}
                          </label>
                          <input
                            id={`face${num}`}
                            type="text"
                            {...register(`face${num}`)}
                            className={inputClass(`face${num}`)}
                          />
                        </div>
                      </div>
                    ) : null
                  )}
                </div>
              )}

              {/* Atributos Codificados do Terreno */}
              <fieldset className="border border-slate-200 rounded-xl p-4 bg-slate-50/40">
                <legend className="text-xs font-extrabold text-brand-dark uppercase tracking-wider px-1">
                  Classificação e Características do Terreno
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 mt-2">
                  {renderOptionsBox('cobranca', 'Código Cobrança', ['0 Normal', '1 Isento', '2 Imune', '3 Não Incidente'])}
                  {renderOptionsBox('estadoEdificacao', 'Estado Edificação', ['0 Nenhuma', '1 Paralizada/And.', '2 Condenada', '3 Em Demolição', '4 Nat. Temp.', '5 Construído', '6 Especial'])}
                  {renderOptionsBox('forma', 'Forma', ['1 Regular', '2 Irregular'])}
                  {renderOptionsBox('localizacao', 'Localização', ['1 Esquina', '2 Encravado', '3 Meio de Q.', '4 Desvio Ferr.'])}
                  {renderOptionsBox('topografia', 'Topografia', ['0 Declive/Ac -30%', '1 Declive/Ac +30%'])}
                  {renderOptionsBox('superficie', 'Superfície', ['0 Normal', '1 Alagado/Rochoso'])}
                  {renderOptionsBox('usoTerreno', 'Uso', ['0 Nenhum', '1 Estacionam.', '2 Agrícola', '3 Outros', '4 Edificado', '5 Sítio Rec.'])}
                  {renderOptionsBox('benfeitorias', 'Benfeitorias', ['0 Nenhum', '1 Muro Fecho', '2 Muro Gradil', '3 Muro F./Grad.', '4 Calçada', '5 Muro e Calçada'])}
                  {renderOptionsBox('catProprietario', 'Categoria Proprietário', ['1 Particular', '2 Municipal', '3 Estadual', '4 Federal', '5 Paraestatal'])}
                </div>
              </fieldset>
            </div>

            {/* TAB: CONSTRUÇÃO */}
            <div
              id="panel-construcao"
              role="tabpanel"
              aria-labelledby="tab-construcao"
              className={activeTab === 'construcao' ? 'animate-fade-up space-y-6' : 'hidden'}
            >
              <fieldset className="border border-slate-200 rounded-xl p-4 bg-white">
                <legend className="text-xs font-extrabold text-brand-dark uppercase tracking-wider px-1">
                  Áreas e Pavimentos
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-2">
                <div>
                  <label htmlFor="areaEdificada" className={labelClass}>
                    Área Edificada (m²) {isConstrucaoEnabled && <span className="text-status-danger-solid">*</span>}
                  </label>
                  <input
                    id="areaEdificada"
                    type="number"
                    step="0.01"
                    disabled={!isConstrucaoEnabled}
                    {...fieldAriaProps('areaEdificada')}
                    {...register('areaEdificada', {
                      required: isConstrucaoEnabled,
                      onBlur: (e) => handleDecimalFormat(e, 'areaEdificada'),
                    })}
                    className={inputClass('areaEdificada', 'text-right font-bold tabular-nums')}
                  />
                  {renderFieldError('areaEdificada', 'Informe a área edificada')}
                </div>
                <div>
                  <label htmlFor="qtdePavimentos" className={labelClass}>
                    Qtd Pavimentos {isConstrucaoEnabled && <span className="text-status-danger-solid">*</span>}
                  </label>
                  <input
                    id="qtdePavimentos"
                    type="number"
                    disabled={!isConstrucaoEnabled}
                    {...fieldAriaProps('qtdePavimentos')}
                    {...register('qtdePavimentos', { required: isConstrucaoEnabled })}
                    className={inputClass('qtdePavimentos', 'text-center font-bold tabular-nums')}
                  />
                  {renderFieldError('qtdePavimentos', 'Informe os pavimentos')}
                </div>
                <div>
                  <label htmlFor="qtdeEdificacoes" className={labelClass}>
                    Qtd Edificações {isConstrucaoEnabled && <span className="text-status-danger-solid">*</span>}
                  </label>
                  <input
                    id="qtdeEdificacoes"
                    type="number"
                    disabled={!isConstrucaoEnabled}
                    {...fieldAriaProps('qtdeEdificacoes')}
                    {...register('qtdeEdificacoes', { required: isConstrucaoEnabled })}
                    className={inputClass('qtdeEdificacoes', 'text-center font-bold tabular-nums')}
                  />
                  {renderFieldError('qtdeEdificacoes', 'Informe as edificações')}
                </div>
                <div>
                  <label htmlFor="totalAreaEdificada" className={labelClass}>
                    Total Edificada (m²) {isConstrucaoEnabled && <span className="text-status-danger-solid">*</span>}
                  </label>
                  <input
                    id="totalAreaEdificada"
                    type="number"
                    step="0.01"
                    disabled={!isConstrucaoEnabled}
                    {...fieldAriaProps('totalAreaEdificada')}
                    {...register('totalAreaEdificada', {
                      required: isConstrucaoEnabled,
                      onBlur: (e) => handleDecimalFormat(e, 'totalAreaEdificada'),
                    })}
                    className={inputClass('totalAreaEdificada', 'text-right font-bold tabular-nums')}
                  />
                  {renderFieldError('totalAreaEdificada', 'Informe o total edificado')}
                </div>
                </div>
              </fieldset>

              {/* Construção - Bloco 1 (Tipologia e Ocupação) */}
              <fieldset className="border border-slate-200 rounded-xl p-4 bg-slate-50/40">
                <legend className="text-xs font-extrabold text-brand-dark uppercase tracking-wider px-1">
                  Uso, Ocupação e Tipologia Construtiva
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 mt-2">
                  {renderOptionsBox('piscina', 'Piscina', ['0 Sem', '1 C/ Uma', '2 +/Uma'])}
                  {renderOptionsBox('catOcupacao', 'Categoria Ocupação', ['1 Particular', '2 Municipal', '3 Estadual', '4 Federal', '5 Fundação', '6 Paraestadual'])}
                  {renderOptionsBox('regimeOcupacao', 'Regime Ocupação', ['1 Própria', '2 Alugada', '3 Cedida', '4 Fechada', '5 Invadida', '6 Vaga'])}
                  {renderOptionsBox('catUso', 'Categoria de Uso', ['1 Res. Casa', '2 Res. Apto', '3 Cortiço', '4 Industria', '5 Comércio', '6 Saúde/Ensino', '7 Outros Serv.', '8 Religioso', '9 Governo'])}
                  {renderOptionsBox('servicosMun', 'Serviços Municipais', ['01 Água', '02 Esgoto', '04 Luz', '08 Telefone', '15 Todos', '16 Nenhum'])}
                  {renderOptionsBox('casaAlinhada', 'Casa Alinhada', ['01 Isolada', '02 Superposta', '03 Conjugada', '04 Geminada'])}
                  {renderOptionsBox('casaRecuada', 'Casa Recuada', ['05 Isolada', '06 Superposta', '07 Conjugada', '08 Geminada'])}
                  {renderOptionsBox('apartamentos', 'Apartamentos', ['09 Frente', '10 Fundos'])}
                  {renderOptionsBox('escritorios', 'Escritórios', ['12 Sala', '13 Fundos'])}
                  {renderOptionsBox('comercio', 'Comércio', ['14 C/ Residência', '15 S/ Residência'])}
                  {renderOptionsBox('outros', 'Outros', ['16 Galpão', '17 Telheiro', '18 Indústria', '19 Especial'])}
                  {renderOptionsBox('estadoConservacao', 'Conservação', ['1 Nova', '2 Boa', '3 Regular', '4 Má'])}
                </div>
              </fieldset>

              {/* Construção - Bloco 2 (Acabamentos e Instalações) */}
              <fieldset className="border border-slate-200 rounded-xl p-4 bg-slate-50/40">
                <legend className="text-xs font-extrabold text-brand-dark uppercase tracking-wider px-1">
                  Acabamentos, Estrutura e Instalações
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 mt-2">
                  {renderOptionsBox('revExterno', 'Revest. Externo', ['1 Sem', '2 Reboco', '3 Massa Fina', '4 Cerâm.Pedra', '5 Esp. Mármore'])}
                  {renderOptionsBox('revInterno', 'Revest. Interno', ['1 Sem', '2 Reboco', '3 Massa Fina', '4 Cerâm.Pedra', '5 Esp. Mármore'])}
                  {renderOptionsBox('pintExterna', 'Pintura Externa', ['1 Sem', '2 Caiação', '3 Látex', '4 Lát.M.Corrida', '5 Especial'])}
                  {renderOptionsBox('pintInterna', 'Pintura Interna', ['1 Sem', '2 Caiação', '3 Látex', '4 Lát.M.Corrida', '5 Especial'])}
                  {renderOptionsBox('piso', 'Piso', ['1 Terra', '2 Tij. Cimento', '3 Assoalho', '4 Taco Cerâm.', '5 Especial'])}
                  {renderOptionsBox('forro', 'Forro', ['1 Sem', '2 Madeira', '3 Chapas', '4 Laje', '5 Decorativo'])}
                  {renderOptionsBox('instEletrica', 'Inst. Elétrica', ['1 Sem', '2 Aparente', '3 Semi Embut.', '4 Embutida', '5 Especial'])}
                  {renderOptionsBox('instSanitaria', 'Inst. Sanitária', ['1 Sem', '2 Externa', '3 Int. Simples', '4 Int. Completa', '5 + de 1 Interna'])}
                  {renderOptionsBox('estrutura', 'Estrutura', ['1 Taipa', '2 Madeira', '3 Alvenaria', '4 Concreto', '5 Metálica'])}
                  {renderOptionsBox('cobertura', 'Cobertura', ['1 T.Francesa', '2 T.Paulista', '3 T.Amianto', '4 Laje', '5 Especial'])}
                  {renderOptionsBox('esquadria', 'Esquadria', ['1 Mad.Padrão', '2 Mad. Espec.', '3 Ferro', '4 Alumínio', '5 Especial'])}
                  {renderOptionsBox('elevador', 'Elevador', ['1 Sem', '2 Com Um', '3 Com Dois', '4 Mais de 2'])}
                </div>
              </fieldset>
            </div>

            {/* TAB: OBSERVAÇÕES */}
            <div
              id="panel-observacoes"
              role="tabpanel"
              aria-labelledby="tab-observacoes"
              className={activeTab === 'observacoes' ? 'animate-fade-up' : 'hidden'}
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border border-slate-200 rounded-xl p-4 bg-white">
                <div className="md:col-span-2">
                  <label htmlFor="observacoes" className={labelClass}>
                    Observações
                  </label>
                  <textarea
                    id="observacoes"
                    {...register('observacoes')}
                    className="w-full min-h-[100px] bg-white hover:bg-slate-50/70 focus:bg-white transition-colors p-3 text-base sm:text-sm border border-slate-300 rounded-lg resize-y font-medium text-slate-900 placeholder:text-slate-500 focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
                    placeholder="Anotações adicionais do responsável pelo preenchimento..."
                  />
                </div>
                <div className="flex flex-col justify-between">
                  <div>
                    <label htmlFor="responsavelPreenchimento" className={labelClass}>
                      Responsável pelo preenchimento
                    </label>
                    <input
                      id="responsavelPreenchimento"
                      type="text"
                      {...register('responsavelPreenchimento')}
                      defaultValue={userName}
                      className={inputClass('responsavelPreenchimento', 'font-bold')}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Barra de Ações Inferior Fixa (com safe-area mobile e sem colisão com cabeçalho/sub-navegação) */}
          <div
            data-print-hide="true"
            className="[@media(min-height:560px)]:sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 bg-white/95 backdrop-blur-sm px-4 py-3 rounded-2xl shadow-lg border border-slate-200/90 ring-1 ring-slate-900/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            {/* Status do Autosave à esquerda */}
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 text-xs font-semibold text-slate-600"
            >
              {isAutosaving ? (
                <>
                  <Loader2 size={14} className="animate-spin text-status-warning-solid" aria-hidden="true" />
                  <span className="text-status-warning font-bold">Salvando rascunho...</span>
                </>
              ) : lastAutosaveTime ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-status-success-dot" aria-hidden="true" />
                  <span className="text-slate-700 tabular-nums">
                    Rascunho salvo às <strong className="text-slate-900">{lastAutosaveTime}</strong>
                  </span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-slate-400" aria-hidden="true" />
                  <span className="text-slate-600">Autosave ativo</span>
                </>
              )}
            </div>

            {/* Ações organizadas: secundárias → destrutiva → primária ancorada à direita */}
            <div className="flex items-center gap-2 flex-wrap justify-end">
              <button
                type="button"
                onClick={handleReplicate}
                disabled={isSaving}
                className={`min-h-[44px] sm:min-h-[38px] bg-white hover:bg-status-success-bg border border-status-success-border text-status-success px-3 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 ${
                  isSaving ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
                title="Replicar dados preenchidos"
              >
                <Copy size={14} aria-hidden="true" />
                <span>Replicar</span>
              </button>

              <button
                type="button"
                onClick={handleClear}
                className="min-h-[44px] sm:min-h-[38px] bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 px-3 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
                title="Limpar todos os campos"
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Limpar</span>
              </button>

              <button
                type="button"
                onClick={handleDeleteCurrent}
                disabled={isSaving}
                className={`min-h-[44px] sm:min-h-[38px] bg-white hover:bg-status-danger-bg border border-status-danger-border text-status-danger px-3 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 ${
                  isSaving ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
                title="Excluir aba atual"
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Excluir</span>
              </button>

              <div className="h-6 w-px bg-slate-200 mx-0.5 hidden sm:block" aria-hidden="true" />

              {multiDocs.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveCurrent}
                  disabled={!isValid || isSaving}
                  className={`min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 ${
                    !isValid || isSaving
                      ? 'bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed'
                      : 'bg-white hover:bg-status-warning-bg border border-status-warning-border text-status-warning-strong cursor-pointer'
                  }`}
                  title="Salvar apenas a aba atual no banco de dados"
                >
                  {isSaving ? (
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Save size={14} aria-hidden="true" />
                  )}
                  <span>Salvar aba atual</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveAll}
                disabled={!isValid || isSaving}
                className={`min-h-[44px] sm:min-h-[38px] px-5 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 ${
                  !isValid || isSaving
                    ? 'bg-slate-300 text-slate-600 cursor-not-allowed'
                    : 'bg-brand-dark hover:bg-brand-darker text-white shadow-xs cursor-pointer'
                }`}
                title={
                  multiDocs.length > 0
                    ? 'Salvar TODAS as guias no banco de dados'
                    : 'Salvar no banco de dados'
                }
              >
                {isSaving ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Save size={14} aria-hidden="true" />
                )}
                <span>{multiDocs.length > 0 ? 'Salvar todos' : 'Salvar'}</span>
              </button>
            </div>
          </div>
        </form>
        )}
      </div>

      {/* Modal acessível para Replicar Ficha */}
      <Modal
        open={replicateModalOpen}
        onClose={() => setReplicateModalOpen(false)}
        title="Replicar Ficha Cadastral"
        subtitle="Cria cópias incrementando automaticamente o número da Economia."
        maxWidthClass="max-w-sm"
        onSubmit={handleConfirmReplicate}
        footer={
          <>
            <button
              type="button"
              onClick={() => setReplicateModalOpen(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
            >
              <Copy size={14} aria-hidden="true" />
              <span>Criar Cópias</span>
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {replicateError && (
            <div
              role="alert"
              className="p-2.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger text-xs font-semibold"
            >
              {replicateError}
            </div>
          )}
          <div>
            <label
              htmlFor="cim-replicate-qty"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
            >
              Quantidade de cópias (1 a 50) *
            </label>
            <input
              id="cim-replicate-qty"
              type="number"
              min={1}
              max={50}
              required
              value={replicateQty}
              onChange={(e) => {
                setReplicateQty(e.target.value);
                setReplicateError('');
              }}
              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-base sm:text-sm font-mono font-bold tabular-nums"
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmAction === 'deleteCurrent'}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeDeleteCurrent}
        busy={isSaving}
        title="Excluir ficha atual"
        confirmLabel="Excluir ficha"
        description={
          'Tem certeza que deseja excluir esta guia atual?\n\nSe a ficha já estiver salva no banco de dados, ela será removida permanentemente.'
        }
      />

      <ConfirmDialog
        open={confirmAction === 'clearForm'}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeClearForm}
        title="Limpar campos do formulário"
        confirmLabel="Limpar campos"
        tone="primary"
        description="Tem certeza de que deseja limpar todos os campos preenchidos nesta ficha e descartar o rascunho local?"
      />
    </div>
  );
}
