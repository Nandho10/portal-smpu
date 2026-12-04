import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Save, CheckCircle, Loader2, RotateCcw, Copy, Trash2, Clock, X } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useAuth } from '../../../../core/auth/AuthContext';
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
import { invalidateCensosCache } from './censosCache';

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
  const idsList = useMemo(() => (loadIds ? loadIds.split(',') : []), [loadIds]);

  const [multiDocs, setMultiDocs] = useState<any[]>([]);
  const [activeDocIndex, setActiveDocIndex] = useState(0);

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
      if (pendingDraft.savedAt) {
        const d = new Date(pendingDraft.savedAt);
        setLastAutosaveTime(
          d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
      }
      setTimeout(() => trigger(), 150);
    } catch (err) {
      console.error('Erro ao restaurar rascunho:', err);
      alert('Não foi possível restaurar todos os dados do rascunho.');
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
        const hasContent = Boolean(
          currentValues.icFolha || currentValues.icParam || currentValues.icQuadra ||
          currentValues.icLoteCTM || currentValues.endereco || currentValues.proprietario ||
          currentValues.cep || currentValues.areaTerreno || currentValues.areaEdificada ||
          (multiDocs && multiDocs.length > 1)
        );

        if (!hasContent) return;

        try {
          setIsAutosaving(true);
          const docsToSave = [...multiDocs];
          if (docsToSave.length > 0) {
            docsToSave[activeDocIndex] = { ...docsToSave[activeDocIndex], ...currentValues };
          }
          const draftData = {
            currentValues,
            multiDocs: docsToSave,
            activeDocIndex,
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
        } finally {
          setTimeout(() => setIsAutosaving(false), 400);
        }
      }, 1000);
    });

    return () => {
      subscription.unsubscribe();
      clearTimeout(timeoutId);
    };
  }, [watch, getValues, draftKey, multiDocs, activeDocIndex]);

  useEffect(() => {
    if (loadId) {
      const loadData = async () => {
        try {
          const docRef = doc(db, 'censos', loadId);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const data = docSnap.data();
            data.id = docSnap.id;
            reset(data);
            setTimeout(() => trigger(), 100);
          }
        } catch (error) {
          console.error('Erro ao carregar censo:', error);
        }
      };
      loadData();
    }
  }, [loadId, reset, trigger]);

  useEffect(() => {
    if (idsList.length > 0) {
      const loadAllData = async () => {
        try {
          const promises = idsList.map((id) => getDoc(doc(db, 'censos', id)));
          const snaps = await Promise.all(promises);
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
            setTimeout(() => trigger(), 100);
          }
        } catch (error) {
          console.error('Erro ao carregar multiplos censos:', error);
        }
      };
      loadAllData();
    }
  }, [idsList, reset, trigger]);

  const [bairrosList, setBairrosList] = useState<{ codigo: string; nome: string }[]>([]);

  useEffect(() => {
    const fetchBairros = async () => {
      try {
        const bairrosRef = collection(db, 'bairros');
        const snapshot = await getDocs(bairrosRef);
        const bairros = snapshot.docs.map((d) => d.data() as { codigo: string; nome: string });
        bairros.sort((a, b) => a.nome.localeCompare(b.nome));
        setBairrosList(bairros);
      } catch (err) {
        console.error('Erro ao carregar bairros:', err);
      }
    };
    fetchBairros();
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
    'w-full min-h-[38px] bg-white hover:bg-slate-50/70 focus:bg-white border rounded-lg px-3 py-1.5 text-sm font-medium text-slate-900 transition-colors focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed';

  const inputClass = (fieldName: string, extraClass = '') => {
    const hasError = !!errors[fieldName];
    return `${fieldBaseClass} ${extraClass} ${
      hasError
        ? 'border-red-500 bg-red-50/30 ring-1 ring-red-200 focus:border-red-600 focus:ring-red-200'
        : 'border-slate-300'
    }`;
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

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'SELECT') {
          e.preventDefault();
          const form = target.closest('form');
          if (form) {
            const elements = Array.from(form.elements).filter(
              (el) =>
                !el.hasAttribute('disabled') &&
                (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'BUTTON')
            ) as HTMLElement[];
            const index = elements.indexOf(target);
            if (index > -1 && index < elements.length - 1) {
              elements[index + 1].focus();
            }
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fetchCep = async (cep: string, type: 'entrega' | 'imovel') => {
    const cleanCep = cep.replace(/\D/g, '');
    if (cleanCep.length === 8) {
      try {
        const response = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
        const data = await response.json();
        if (!data.erro) {
          if (type === 'entrega') {
            setValue('enderecoEntrega', data.logradouro);
            setValue('bairroEntrega', `${data.bairro} / ${data.localidade} / ${data.uf}`);
          } else {
            setValue('endereco', data.logradouro);
            setValue('bairroLoteamento', data.bairro);
          }
        }
      } catch (e) {
        console.error('Erro ao buscar CEP', e);
      }
    }
  };

  const handleSubTabChange = (index: number) => {
    const currentValues = getValues();
    const updatedDocs = [...multiDocs];
    updatedDocs[activeDocIndex] = { ...updatedDocs[activeDocIndex], ...currentValues };
    setMultiDocs(updatedDocs);
    setActiveDocIndex(index);
    reset(updatedDocs[index]);
    setTimeout(() => trigger(), 100);
  };

  const handleReplicate = async () => {
    const isFormValid = await trigger();
    if (!isFormValid) {
      alert('Por favor, preencha todos os campos obrigatórios antes de replicar.');
      return;
    }

    const qtyStr = window.prompt('Quantas cópias deseja criar?');
    if (!qtyStr) return;

    const qty = parseInt(qtyStr, 10);
    if (isNaN(qty) || qty <= 0 || qty > 50) {
      alert('Quantidade inválida. Digite um número de 1 a 50.');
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
    } catch (e) {
      console.error('Erro ao salvar rascunho pós-replicação:', e);
    }

    alert(`${qty} cópias foram criadas e abertas nas guias superiores.`);
  };

  const handleDeleteCurrent = async () => {
    if (multiDocs.length === 0 && !loadId) {
      alert('Nenhum documento para excluir.');
      return;
    }

    let docIdToDelete = loadId;
    if (multiDocs.length > 0) {
      const docToDelete = multiDocs[activeDocIndex];
      if (docToDelete) docIdToDelete = docToDelete.id;
    }

    if (!docIdToDelete) return;

    const confirmDelete = window.confirm(
      'Tem certeza que deseja excluir esta guia atual?\n\nSe a guia já estiver salva no banco de dados, ela será EXCLUÍDA PERMANENTEMENTE.'
    );

    if (!confirmDelete) return;

    try {
      setIsSaving(true);

      if (!docIdToDelete.toString().startsWith('novo_')) {
        await deleteDoc(doc(db, 'censos', docIdToDelete));
        invalidateCensosCache();
      }

      try {
        localStorage.removeItem(draftKey);
      } catch (e) {
        console.error(e);
      }
      setPendingDraft(null);
      setShowDraftBanner(false);
      setLastAutosaveTime(null);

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
        }
      } else {
        navigate(CIM_BASE_PATH);
      }

      alert('Excluído com sucesso!');
    } catch (error) {
      console.error('Erro ao excluir documento:', error);
      alert('Erro ao excluir. Tente novamente.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveCurrent = async () => {
    setIsSaving(true);
    try {
      const isFormValid = await trigger();
      if (!isFormValid) {
        alert('Preencha todos os campos obrigatórios da aba atual.');
        setIsSaving(false);
        return;
      }

      const currentValues = getValues();
      let docIdToSave = loadId;

      if (multiDocs.length > 0) {
        docIdToSave = multiDocs[activeDocIndex]?.id;
      }

      let newDocId = null;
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

      invalidateCensosCache();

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
      setTimeout(() => {
        setSaveSuccess(false);
      }, 2000);
    } catch (e) {
      console.error(e);
      alert('Erro ao salvar!');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAll = async (e?: any) => {
    if (e && e.preventDefault) e.preventDefault();
    setIsSaving(true);
    try {
      const isFormValid = await trigger();
      if (!isFormValid) {
        alert('A aba atual tem erros. Preencha os campos obrigatórios.');
        setIsSaving(false);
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
        if (id && !id.toString().startsWith('novo_')) {
          await setDoc(doc(db, 'censos', id), {
            ...saveData,
            responsavel: userName,
            dataLevantamento: saveData.dataLevantamento || serverTimestamp(),
          });
          return d;
        } else {
          const docRef = await addDoc(collection(db, 'censos'), {
            ...saveData,
            responsavel: userName,
            dataLevantamento: saveData.dataLevantamento || serverTimestamp(),
          });
          return { ...saveData, id: docRef.id };
        }
      });

      const savedDocs = await Promise.all(promises);
      invalidateCensosCache();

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
      setTimeout(() => {
        setSaveSuccess(false);
        navigate(CIM_BASE_PATH);
      }, 2000);
    } catch (e) {
      console.error(e);
      alert('Erro ao salvar!');
    } finally {
      setIsSaving(false);
    }
  };

  const handleClear = () => {
    if (window.confirm('Tem certeza de que deseja limpar todos os campos do formulário?')) {
      const currentValues = getValues();
      const clearedValues = Object.keys(currentValues).reduce(
        (acc, key) => {
          acc[key] = '';
          return acc;
        },
        {} as Record<string, any>
      );

      clearedValues.responsavel = userName;
      clearedValues.dataLevantamentoInput = new Date().toISOString().split('T')[0];

      reset(clearedValues);

      try {
        localStorage.removeItem(draftKey);
      } catch (e) {
        console.error(e);
      }
      setPendingDraft(null);
      setShowDraftBanner(false);
      setLastAutosaveTime(null);

      setTimeout(() => trigger(), 100);
    }
  };

  const renderOptionsBox = (name: string, title: string, options: string[]) => {
    const isRequiredInTxt = REQUIRED_OPTION_FIELDS.has(name);
    const isConstrucaoField = CONSTRUCAO_OPTION_FIELDS.has(name);
    const isFieldRequired = isRequiredInTxt && (!isConstrucaoField || isConstrucaoEnabled);
    const isGroupField = CONSTRUCAO_GROUP.includes(name);
    const hasError = !!errors[name];
    const selectId = `opt-${name}`;

    return (
      <div
        className={`flex flex-col border h-full bg-white rounded-xl shadow-2xs hover:border-slate-300 transition-colors min-w-0 ${
          hasError ? 'border-red-500 bg-red-50/20 ring-1 ring-red-200' : 'border-slate-200'
        }`}
      >
        <label
          htmlFor={selectId}
          className={`border-b text-center font-bold py-2 px-2 min-h-[38px] flex items-center justify-center leading-tight text-[11px] rounded-t-xl cursor-pointer ${
            hasError
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-slate-50 border-slate-200 text-slate-800'
          }`}
        >
          {title}
          {isFieldRequired && <span className="text-red-600 ml-0.5">*</span>}
        </label>

        <ul className="p-2.5 flex-grow flex flex-col gap-1 text-[11px] leading-snug font-medium text-slate-600">
          {options.map((opt) => (
            <li key={opt} className="truncate" title={opt}>
              {opt}
            </li>
          ))}
        </ul>

        <div
          className={`p-2 flex justify-center items-center border-t bg-slate-50/60 shrink-0 rounded-b-xl ${
            hasError ? 'border-red-200' : 'border-slate-200'
          }`}
        >
          <select
            id={selectId}
            aria-invalid={hasError}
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
            className="w-full min-h-[36px] text-center border border-slate-300 bg-white text-xs font-bold text-slate-900 rounded-lg focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/25 cursor-pointer px-2 py-1 shadow-2xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <option value="">—</option>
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
        </div>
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
            className="mb-4 bg-emerald-600 text-white px-4 py-2.5 rounded-xl flex items-center font-bold shadow-md animate-fade-in text-sm"
          >
            <CheckCircle size={18} className="mr-2 shrink-0" aria-hidden="true" />
            <span>Salvo com sucesso!</span>
          </div>
        )}

        {/* Banner de Rascunho Pendente */}
        {showDraftBanner && pendingDraft && (
          <section
            aria-label="Recuperação de rascunho"
            className="bg-amber-50 border border-amber-300 rounded-xl p-4 mb-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 bg-amber-100 text-amber-800 rounded-lg shrink-0">
                <Clock size={20} aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-amber-900">
                  Rascunho não salvo recuperado do seu computador
                </h2>
                <p className="text-xs text-amber-900 mt-0.5">
                  Existe uma versão salva localmente em{' '}
                  <strong className="tabular-nums">
                    {new Date(pendingDraft.savedAt).toLocaleDateString('pt-BR')} às{' '}
                    {new Date(pendingDraft.savedAt).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </strong>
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
                className="min-h-[38px] bg-amber-700 hover:bg-amber-800 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Restaurar Rascunho</span>
              </button>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="min-h-[38px] bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 px-3.5 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1 cursor-pointer"
              >
                <X size={14} aria-hidden="true" />
                <span>Descartar</span>
              </button>
            </div>
          </section>
        )}

        <form onSubmit={handleSaveAll} className="space-y-6">
          {/* Action Bar (Sticky at Top) */}
          <div className="sticky top-0 bg-surface-page/95 backdrop-blur-xs p-3 rounded-xl shadow-sm border border-slate-200 flex flex-wrap items-center justify-between gap-3 z-30">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleReplicate}
                disabled={isSaving}
                className={`min-h-[38px] bg-white hover:bg-emerald-50 border border-emerald-300 text-emerald-800 px-3.5 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 ${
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
                className="min-h-[38px] bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 px-3.5 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer"
                title="Limpar todos os campos"
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Limpar</span>
              </button>

              <button
                type="button"
                onClick={handleDeleteCurrent}
                disabled={isSaving}
                className={`min-h-[38px] bg-white hover:bg-rose-50 border border-rose-300 text-rose-700 px-3.5 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 ${
                  isSaving ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
                title="Excluir aba atual"
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Excluir</span>
              </button>

              {multiDocs.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveCurrent}
                  disabled={!isValid || isSaving}
                  className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 ${
                    !isValid || isSaving
                      ? 'bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed'
                      : 'bg-white hover:bg-amber-50 border border-amber-300 text-amber-900 cursor-pointer'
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
                className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 ${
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

            {/* Status do Autosave */}
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 px-3 py-1.5 rounded-lg"
            >
              {isAutosaving ? (
                <>
                  <Loader2 size={14} className="animate-spin text-amber-600" aria-hidden="true" />
                  <span className="text-amber-800 font-bold">Salvando rascunho...</span>
                </>
              ) : lastAutosaveTime ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-600" aria-hidden="true" />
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
          </div>

          {/* DOCUMENT SHEET */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 text-slate-800 font-sans shadow-sm">
            {/* Header Document */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-200 rounded-xl p-4 mb-5 bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div className="h-12 px-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-center font-extrabold text-brand-dark text-xs tracking-wider shrink-0">
                  DECATER
                </div>
                <div className="text-xs font-bold leading-snug">
                  <div className="text-brand-dark">PREFEITURA MUNICIPAL DE ITAQUAQUECETUBA</div>
                  <div className="text-slate-600 font-semibold text-[11px]">
                    Secretaria de Planejamento Urbano
                  </div>
                </div>
              </div>
              <div className="sm:text-right">
                <h2 className="text-base font-extrabold text-slate-900">
                  Ficha de Atualização Cadastral
                </h2>
                <p className="text-xs font-medium text-slate-600">
                  DECATER — Departamento de Cadastro Territorial
                </p>
              </div>
            </div>

            {/* TABS NAVIGATION */}
            <div
              role="tablist"
              aria-label="Seções da ficha cadastral"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 border-b border-slate-200 pb-4 mb-5"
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
                    aria-selected={isSelected}
                    aria-controls={`panel-${tab}`}
                    onClick={() => {
                      if (disabledTab) return;
                      setActiveTab(tab);
                    }}
                    disabled={disabledTab}
                    className={`min-h-[42px] px-3 py-2 rounded-xl font-bold text-xs tracking-wide transition-colors relative border ${
                      disabledTab
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                        : isSelected
                          ? 'bg-brand-dark text-white border-brand-dark shadow-xs cursor-pointer'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-brand-dark cursor-pointer'
                    }`}
                  >
                    {TAB_LABELS[tab]}
                    {tabHasError && (
                      <span
                        aria-label="Aba contém campos obrigatórios pendentes"
                        className="absolute -top-1 -right-1 w-3 h-3 bg-red-600 border-2 border-white rounded-full animate-pulse"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* TAB: IDENTIFICAÇÃO */}
            <div
              id="panel-identificacao"
              role="tabpanel"
              aria-labelledby="tab-identificacao"
              className={activeTab === 'identificacao' ? 'animate-fade-in space-y-5' : 'hidden'}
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
                    Data do Levantamento <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="dataLevantamentoInput"
                    type="date"
                    {...register('dataLevantamentoInput', { required: true })}
                    className={inputClass('dataLevantamentoInput')}
                  />
                </div>
                <div>
                  <label htmlFor="atualizacaoFeita" className={labelClass}>
                    Atualização feita através de <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="atualizacaoFeita"
                    type="text"
                    {...register('atualizacaoFeita', { required: true })}
                    className={inputClass('atualizacaoFeita')}
                  />
                </div>
              </div>

              {/* Inscrição Cadastral e Anterior */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <fieldset className="border border-slate-200 rounded-xl p-4 bg-white">
                  <legend className="text-xs font-extrabold text-brand-dark uppercase tracking-wider px-1">
                    Inscrição Cadastral <span className="text-red-600">*</span>
                  </legend>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 mt-2">
                    <div>
                      <label htmlFor="icFolha" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Folha
                      </label>
                      <select
                        id="icFolha"
                        {...register('icFolha', { required: true })}
                        className={inputClass('icFolha', 'text-center px-1.5 font-mono text-xs cursor-pointer')}
                      >
                        <option value="">—</option>
                        {FOLHAS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="icParam" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Param.
                      </label>
                      <select
                        id="icParam"
                        {...register('icParam', { required: true })}
                        className={inputClass('icParam', 'text-center px-1.5 font-mono text-xs cursor-pointer')}
                      >
                        <option value="">—</option>
                        {PARAMETROS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="icQuadra" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Quadra
                      </label>
                      <input id="icQuadra" type="text" {...register('icQuadra', { required: true })} className={inputClass('icQuadra', 'text-center px-1.5 font-mono text-xs')} />
                    </div>
                    <div>
                      <label htmlFor="icLoteCTM" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Lote CTM
                      </label>
                      <input id="icLoteCTM" type="text" {...register('icLoteCTM', { required: true })} className={inputClass('icLoteCTM', 'text-center px-1.5 font-mono text-xs')} />
                    </div>
                    <div>
                      <label htmlFor="icBloco" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Bloco
                      </label>
                      <input id="icBloco" type="text" {...register('icBloco', { required: true })} className={inputClass('icBloco', 'text-center px-1.5 font-mono text-xs')} />
                    </div>
                    <div>
                      <label htmlFor="icEconomia" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Economia
                      </label>
                      <input id="icEconomia" type="text" {...register('icEconomia', { required: true })} className={inputClass('icEconomia', 'text-center px-1.5 font-mono text-xs')} />
                    </div>
                    <div>
                      <label htmlFor="icFace" className="block text-[11px] font-bold text-slate-600 mb-1">
                        Face
                      </label>
                      <input id="icFace" type="text" {...register('icFace', { required: true })} className={inputClass('icFace', 'text-center px-1.5 font-mono text-xs')} />
                    </div>
                  </div>
                </fieldset>

                <fieldset className="border border-slate-200 rounded-xl p-4 bg-white">
                  <legend className="text-xs font-extrabold text-brand-dark uppercase tracking-wider px-1">
                    Inscrição Anterior
                  </legend>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mt-2">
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
              className={activeTab === 'localizacao' ? 'animate-fade-in space-y-5' : 'hidden'}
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
                  Local do Imóvel <span className="text-red-600">*</span>
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-2">
                    <label htmlFor="cep" className={labelClass}>
                      CEP <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="cep"
                      type="text"
                      {...register('cep', { required: true, onBlur: (e) => fetchCep(e.target.value, 'imovel') })}
                      className={inputClass('cep')}
                    />
                  </div>
                  <div className="lg:col-span-5">
                    <label htmlFor="endereco" className={labelClass}>
                      Logradouro <span className="text-red-600">*</span>
                    </label>
                    <input id="endereco" type="text" {...register('endereco', { required: true })} className={inputClass('endereco')} />
                  </div>
                  <div className="lg:col-span-2">
                    <label htmlFor="numero" className={labelClass}>
                      Nº <span className="text-red-600">*</span>
                    </label>
                    <input id="numero" type="text" {...register('numero', { required: true })} className={inputClass('numero')} />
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
                      Código <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="codigoBairro"
                      type="text"
                      maxLength={4}
                      {...register('codigoBairro', { required: true })}
                      className={inputClass('codigoBairro', 'text-center font-mono')}
                    />
                  </div>
                  <div className="lg:col-span-6">
                    <label htmlFor="bairroLoteamento" className={labelClass}>
                      Bairro ou Loteamento <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="bairroLoteamento"
                      type="text"
                      list="bairros-list"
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
              className={activeTab === 'terreno' ? 'animate-fade-in space-y-5' : 'hidden'}
            >
              <div className="bg-blue-50 text-brand-dark border border-blue-200 rounded-xl text-center font-bold text-xs uppercase py-2.5 tracking-wider">
                Características do Terreno
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-white border border-slate-200 rounded-xl">
                <div>
                  <label htmlFor="areaTerreno" className={labelClass}>
                    Área Terreno (m²) <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="areaTerreno"
                    type="number"
                    step="0.01"
                    {...register('areaTerreno', {
                      required: true,
                      onBlur: (e) => handleDecimalFormat(e, 'areaTerreno'),
                    })}
                    className={inputClass('areaTerreno', 'text-right font-bold tabular-nums')}
                  />
                </div>
                <div>
                  <label htmlFor="areaOcupada" className={labelClass}>
                    Área Ocupada (m²) <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="areaOcupada"
                    type="number"
                    step="0.01"
                    {...register('areaOcupada', {
                      required: true,
                      onBlur: (e) => handleDecimalFormat(e, 'areaOcupada'),
                      onChange: () => setTimeout(() => trigger(), 50),
                    })}
                    className={inputClass('areaOcupada', 'text-right font-bold tabular-nums')}
                  />
                </div>
                <div>
                  <label htmlFor="testadaPrincipal" className={labelClass}>
                    Testada Princ. (m) <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="testadaPrincipal"
                    type="number"
                    step="0.01"
                    {...register('testadaPrincipal', {
                      required: true,
                      onBlur: (e) => handleDecimalFormat(e, 'testadaPrincipal'),
                    })}
                    className={inputClass('testadaPrincipal', 'text-right font-bold tabular-nums')}
                  />
                </div>
                <div>
                  <label htmlFor="qtdTestadas" className={labelClass}>
                    Qtd. Testadas <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="qtdTestadas"
                    {...register('qtdTestadas', { required: true })}
                    className={inputClass('qtdTestadas', 'cursor-pointer')}
                  >
                    <option value="1">1 (Somente Princ.)</option>
                    <option value="2">2 Testadas</option>
                    <option value="3">3 Testadas</option>
                    <option value="4">4 Testadas</option>
                    <option value="5">5 Testadas</option>
                  </select>
                </div>
              </div>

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

              {/* Terreno Cartões Opções */}
              <div className="p-3 bg-slate-50/50 border border-slate-200 rounded-xl">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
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
              </div>
            </div>

            {/* TAB: CONSTRUÇÃO */}
            <div
              id="panel-construcao"
              role="tabpanel"
              aria-labelledby="tab-construcao"
              className={activeTab === 'construcao' ? 'animate-fade-in space-y-5' : 'hidden'}
            >
              <div className="bg-blue-50 text-brand-dark border border-blue-200 rounded-xl text-center font-bold text-xs uppercase py-2.5 tracking-wider">
                Características da Construção
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-white border border-slate-200 rounded-xl">
                <div>
                  <label htmlFor="areaEdificada" className={labelClass}>
                    Área Edificada (m²) {isConstrucaoEnabled && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="areaEdificada"
                    type="number"
                    step="0.01"
                    disabled={!isConstrucaoEnabled}
                    {...register('areaEdificada', {
                      required: isConstrucaoEnabled,
                      onBlur: (e) => handleDecimalFormat(e, 'areaEdificada'),
                    })}
                    className={inputClass('areaEdificada', 'text-right font-bold tabular-nums')}
                  />
                </div>
                <div>
                  <label htmlFor="qtdePavimentos" className={labelClass}>
                    Qtd Pavimentos {isConstrucaoEnabled && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="qtdePavimentos"
                    type="number"
                    disabled={!isConstrucaoEnabled}
                    {...register('qtdePavimentos', { required: isConstrucaoEnabled })}
                    className={inputClass('qtdePavimentos', 'text-center font-bold tabular-nums')}
                  />
                </div>
                <div>
                  <label htmlFor="qtdeEdificacoes" className={labelClass}>
                    Qtd Edificações {isConstrucaoEnabled && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="qtdeEdificacoes"
                    type="number"
                    disabled={!isConstrucaoEnabled}
                    {...register('qtdeEdificacoes', { required: isConstrucaoEnabled })}
                    className={inputClass('qtdeEdificacoes', 'text-center font-bold tabular-nums')}
                  />
                </div>
                <div>
                  <label htmlFor="totalAreaEdificada" className={labelClass}>
                    Total Edificada (m²) {isConstrucaoEnabled && <span className="text-red-600">*</span>}
                  </label>
                  <input
                    id="totalAreaEdificada"
                    type="number"
                    step="0.01"
                    disabled={!isConstrucaoEnabled}
                    {...register('totalAreaEdificada', {
                      required: isConstrucaoEnabled,
                      onBlur: (e) => handleDecimalFormat(e, 'totalAreaEdificada'),
                    })}
                    className={inputClass('totalAreaEdificada', 'text-right font-bold tabular-nums')}
                  />
                </div>
              </div>

              {/* Construção Cartões Opções - Bloco 1 */}
              <div className="p-3 bg-slate-50/50 border border-slate-200 rounded-xl">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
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
              </div>

              {/* Construção Cartões Opções - Bloco 2 (Acabamentos) */}
              <div className="p-3 bg-slate-50/50 border border-slate-200 rounded-xl">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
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
              </div>
            </div>

            {/* TAB: OBSERVAÇÕES */}
            <div
              id="panel-observacoes"
              role="tabpanel"
              aria-labelledby="tab-observacoes"
              className={activeTab === 'observacoes' ? 'animate-fade-in' : 'hidden'}
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border border-slate-200 rounded-xl p-4 bg-white">
                <div className="md:col-span-2">
                  <label htmlFor="observacoes" className={labelClass}>
                    Observações
                  </label>
                  <textarea
                    id="observacoes"
                    {...register('observacoes')}
                    className="w-full min-h-[100px] bg-white hover:bg-slate-50/70 focus:bg-white transition-colors p-3 text-sm border border-slate-300 rounded-lg resize-y font-medium text-slate-900 placeholder:text-slate-500 focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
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
        </form>
      </div>
    </div>
  );
}
