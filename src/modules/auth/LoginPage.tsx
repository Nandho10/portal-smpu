import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import { SERVER_TYPE_LABELS, type ServerType } from '../../core/types';
import type { LocalUserRecord } from '../../core/repositories/local/seedData';

type AuthMode = 'login' | 'register' | 'reset';

const REMEMBER_ME_KEY = 'portal_smpu_remember_me';
const SAVED_EMAIL_KEY = 'portal_smpu_saved_email';

const SERVER_TYPE_OPTIONS: { value: ServerType; label: string; hint: string }[] = [
  { value: 'cadastrador', label: SERVER_TYPE_LABELS.cadastrador, hint: 'Cadastro territorial / CIM' },
  { value: 'estagiario', label: SERVER_TYPE_LABELS.estagiario, hint: 'Apoio técnico e operacional' },
  {
    value: 'frente_de_trabalho',
    label: SERVER_TYPE_LABELS.frente_de_trabalho,
    hint: 'Apoio de campo e rotina',
  },
  { value: 'diretor', label: SERVER_TYPE_LABELS.diretor, hint: 'Diretoria e coordenação' },
];

export const LoginPage: React.FC = () => {
  const { user, signIn, register, sendPasswordReset, provider } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || '/';

  const [mode, setMode] = useState<AuthMode>('login');
  const [nome, setNome] = useState('');
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(REMEMBER_ME_KEY);
      return stored === null ? true : stored === 'true';
    } catch {
      return true;
    }
  });
  const [email, setEmail] = useState<string>(() => {
    try {
      return localStorage.getItem(SAVED_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [serverType, setServerType] = useState<ServerType>('cadastrador');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [demoUsers, setDemoUsers] = useState<LocalUserRecord[]>([]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage('');
    setSuccessMessage('');
  };

  useEffect(() => {
    if (provider !== 'local') return;
    let active = true;
    import('../../core/repositories/local/seedData')
      .then((mod) => {
        if (active) setDemoUsers(mod.DEMO_USERS_SEED);
      })
      .catch(() => {
        if (active) setDemoUsers([]);
      });
    return () => {
      active = false;
    };
  }, [provider]);

  useEffect(() => {
    if (user) {
      navigate(fromPath, { replace: true });
    }
  }, [user, navigate, fromPath]);

  const executeLogin = async (targetEmail: string, targetPassword: string) => {
    setErrorMessage('');
    setSubmitting(true);
    try {
      await signIn(targetEmail, targetPassword, rememberMe);
      try {
        localStorage.setItem(REMEMBER_ME_KEY, String(rememberMe));
        if (rememberMe) {
          localStorage.setItem(SAVED_EMAIL_KEY, targetEmail.trim().toLowerCase());
        } else {
          localStorage.removeItem(SAVED_EMAIL_KEY);
        }
      } catch {
        // ignora erro de localStorage
      }
      navigate(fromPath, { replace: true });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Não foi possível realizar o login.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'reset') {
      if (!email.trim()) {
        setErrorMessage('Informe seu e-mail cadastrado para recuperar a senha.');
        return;
      }
      setErrorMessage('');
      setSuccessMessage('');
      setSubmitting(true);
      try {
        await sendPasswordReset(email);
        setSuccessMessage(
          provider === 'firebase'
            ? 'Se o e-mail estiver cadastrado, enviamos um link para redefinição de senha.'
            : 'Modo local: em produção com Firebase, um e-mail de redefinição será enviado para este endereço.'
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Não foi possível enviar a recuperação de senha.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'register') {
      setErrorMessage('');
      setSuccessMessage('');
      if (!nome.trim()) {
        setErrorMessage('Informe seu nome completo.');
        return;
      }
      if (!email.trim()) {
        setErrorMessage('Informe seu e-mail de preferência.');
        return;
      }
      if (password.length < 6) {
        setErrorMessage('A senha deve possuir no mínimo 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('A confirmação de senha não coincide.');
        return;
      }

      setSubmitting(true);
      try {
        await register({
          nome: nome.trim(),
          email: email.trim(),
          password,
          serverType,
        });
        setPassword('');
        setConfirmPassword('');
        setNome('');
        setMode('login');
        setSuccessMessage(
          'Solicitação de cadastro enviada com sucesso! Seu acesso será liberado assim que o Diretor aprovar seu cadastro e definir seu nível de acesso.'
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Não foi possível concluir a solicitação de cadastro.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setErrorMessage('Informe seu e-mail e sua senha cadastrados.');
      return;
    }
    await executeLogin(email, password);
  };

  const handleQuickDemoLogin = async (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    await executeLogin(demoEmail, demoPassword);
  };

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-surface-page outline-none">
      {/* Painel Institucional Esquerdo — Cartografia Cívica de Precisão (MIV PMI) */}
      <section className="relative hidden lg:flex lg:col-span-7 flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-deepest via-brand-darker to-brand-dark text-white p-12 xl:p-16">
        {/* Luz direcional sutil no canto superior esquerdo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 60% at 18% 16%, rgba(39, 204, 255, 0.16), transparent 62%), radial-gradient(ellipse 55% 55% at 88% 85%, rgba(7, 90, 255, 0.22), transparent 60%)',
          }}
        />

        {/* Malha Urbana real de Itaquaquecetuba mascarada organicamente */}
        <img
          src="/assets/branding/malha-urbana.svg"
          alt=""
          decoding="async"
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-[0.09] brightness-0 invert cartographic-mask"
        />

        {/* Contorno vetorial do Limite Municipal */}
        <img
          src="/assets/branding/limite-municipal.svg"
          alt=""
          width={500}
          height={500}
          decoding="async"
          aria-hidden="true"
          className="pointer-events-none select-none absolute -bottom-16 -right-14 w-[420px] xl:w-[460px] h-auto opacity-[0.12] brightness-0 invert"
        />

        {/* Grafismo Oficial da Engrenagem Digital em plano discreto */}
        <img
          src="/assets/branding/engrenagem-digital-outline.webp"
          alt=""
          width={880}
          height={880}
          decoding="async"
          aria-hidden="true"
          className="pointer-events-none select-none absolute -top-28 -right-24 w-[400px] h-[400px] opacity-[0.11] brightness-200"
        />

        {/* Assinatura Conjunta Negativa no topo com margem de segurança */}
        <div className="relative z-10 flex items-center justify-between gap-4 py-2 choreo-meta">
          <img
            src="/assets/branding/logo-planejamento-dark.png"
            alt="Secretaria de Planejamento Urbano — Prefeitura Municipal de Itaquaquecetuba"
            width={900}
            height={193}
            decoding="async"
            fetchPriority="high"
            className="h-14 xl:h-16 w-auto object-contain"
          />
          <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.07] border border-white/15 font-mono text-[11px] font-medium tracking-wider text-white/80">
            ITAQUAQUECETUBA · SP
          </span>
        </div>

        {/* Mensagem Principal com coreografia editorial em onda */}
        <div className="relative z-10 max-w-xl my-auto py-8">
          <span className="choreo-meta inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.09] border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] text-brand-sky text-xs font-bold uppercase tracking-[0.12em]">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>Acesso Restrito a Servidores</span>
          </span>

          <p className="choreo-lead mt-5 font-display text-3xl xl:text-[2.65rem] font-extrabold tracking-[-0.03em] leading-[1.09] text-white">
            Portal Unificado de Atividades e Ferramentas
          </p>

          <p className="choreo-support mt-4 text-base text-white/88 leading-relaxed max-w-[56ch]">
            Ambiente integrado da Secretaria de Planejamento Urbano para controle de produtividade
            diária e acesso centralizado aos sistemas internos do município.
          </p>

          <div className="choreo-support mt-8 grid grid-cols-2 gap-4">
            <div className="rounded-2xl bg-brand-deepest/45 border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] p-4.5 backdrop-blur-md">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand-sky">
                DECATER
              </p>
              <p className="font-display text-sm font-bold tracking-tight text-white mt-1.5">
                Departamento de Cadastro Territorial
              </p>
              <p className="text-xs text-white/85 leading-relaxed mt-1">
                Atividades cadastrais, inscrições e Censo Imobiliário (CIM).
              </p>
            </div>
            <div className="rounded-2xl bg-brand-deepest/45 border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] p-4.5 backdrop-blur-md">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand-sky">
                DEGEO
              </p>
              <p className="font-display text-sm font-bold tracking-tight text-white mt-1.5">
                Departamento de Geoprocessamento
              </p>
              <p className="text-xs text-white/85 leading-relaxed mt-1">
                Bases cartográficas, análises espaciais e ferramentas WebGIS.
              </p>
            </div>
          </div>
        </div>

        <footer className="relative z-10 flex items-center justify-between text-xs text-white/80 border-t border-white/15 pt-5 choreo-meta">
          <span>Prefeitura Municipal de Itaquaquecetuba</span>
          <span className="font-mono font-semibold text-[11px] tracking-wider uppercase text-white/85">
            SMPU · DECATER &amp; DEGEO
          </span>
        </footer>
      </section>

      {/* Painel de Autenticação Direito */}
      <section className="lg:col-span-5 lg:border-l lg:border-slate-900/[0.07] flex flex-col justify-center items-center px-5 py-8 lg:py-6 pb-[max(2rem,env(safe-area-inset-bottom))] lg:pb-6 sm:px-10 bg-white">
        <div className="w-full max-w-md choreo-support">
          {/* Assinatura Conjunta Positiva (Fundo Claro — respeitando MIV_PMI.pdf) */}
          <div className="mb-6 lg:mb-5 flex flex-col items-center text-center">
            <div className="py-3 px-2 lg:hidden">
              <img
                src="/assets/branding/logo-planejamento-light.png"
                alt="Secretaria de Planejamento Urbano — Prefeitura Municipal de Itaquaquecetuba"
                width={900}
                height={193}
                decoding="async"
                fetchPriority="high"
                className="h-12 sm:h-14 w-auto object-contain"
              />
            </div>
            <div className="h-px w-24 bg-slate-200 my-4 lg:hidden" aria-hidden="true" />
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-[-0.025em]">
              {mode === 'register'
                ? 'Solicitar Cadastro de Servidor'
                : mode === 'reset'
                  ? 'Recuperar Senha'
                  : 'Entrar no Portal SMPU'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {mode === 'register'
                ? 'Cadastre seu e-mail de preferência e sua senha. O acesso será liberado após aceite do Diretor.'
                : mode === 'reset'
                  ? 'Informe o e-mail cadastrado para receber as instruções de redefinição.'
                  : 'Informe seu e-mail e senha cadastrados para acessar seus departamentos.'}
            </p>
          </div>

          {mode !== 'reset' && (
            <div
              role="group"
              aria-label="Modo de acesso"
              className="relative mb-5 grid grid-cols-2 p-1 rounded-xl bg-surface-subtle border border-slate-900/[0.08]"
            >
              {/* Pill deslizante contínua (compositor-only translateX) */}
              <span
                aria-hidden="true"
                style={{
                  transform: mode === 'register' ? 'translateX(100%)' : 'translateX(0%)',
                }}
                className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-white border border-slate-900/[0.06] shadow-[0_1px_3px_rgba(3,23,64,0.08)] sliding-indicator"
              />
              <button
                type="button"
                data-no-press="true"
                aria-pressed={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`relative z-10 min-h-[42px] sm:min-h-[38px] px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'login' ? 'text-brand-dark' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Já tenho acesso
              </button>
              <button
                type="button"
                data-no-press="true"
                aria-pressed={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`relative z-10 min-h-[42px] sm:min-h-[38px] px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  mode === 'register' ? 'text-brand-dark' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserPlus size={14} aria-hidden="true" />
                <span>Criar cadastro</span>
              </button>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              aria-live="polite"
              className="mb-5 p-3.5 rounded-xl bg-status-success-bg border border-status-success-border text-status-success text-xs font-medium flex items-start gap-2.5"
            >
              <CheckCircle2
                size={16}
                className="shrink-0 mt-0.5 text-status-success-solid"
                aria-hidden="true"
              />
              <span>{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger text-xs font-medium flex items-start gap-2.5"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-status-danger-solid" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="register-name"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
                >
                  Nome Completo *
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 pointer-events-none">
                    <User size={17} aria-hidden="true" />
                  </span>
                  <input
                    id="register-name"
                    type="text"
                    autoComplete="name"
                    required
                    maxLength={150}
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Seu nome completo"
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 text-base sm:text-sm font-medium text-slate-900 placeholder:text-slate-500 transition-colors"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                {mode === 'register' ? 'E-mail de Preferência *' : 'E-mail'}
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 pointer-events-none">
                  <Mail size={17} aria-hidden="true" />
                </span>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu.email@exemplo.com"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 text-base sm:text-sm font-medium text-slate-900 placeholder:text-slate-500 transition-colors"
                />
              </div>
            </div>

            {mode === 'register' && (
              <fieldset>
                <legend className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Tipo de Servidor *
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SERVER_TYPE_OPTIONS.map((opt) => {
                    const selected = serverType === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-start gap-2.5 min-h-[48px] p-2.5 rounded-xl border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-blue-50/80 border-brand-primary text-brand-dark shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="serverType"
                          value={opt.value}
                          checked={selected}
                          onChange={() => setServerType(opt.value)}
                          className="mt-0.5 w-4 h-4 accent-brand-primary shrink-0"
                        />
                        <span className="leading-tight min-w-0">
                          <span className="block text-xs font-extrabold">{opt.label}</span>
                          <span className="block text-[11px] text-slate-600 mt-0.5">{opt.hint}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                  >
                    {mode === 'register' ? 'Crie sua Senha *' : 'Senha'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="inline-flex items-center min-h-[44px] sm:min-h-[32px] px-1.5 -mr-1.5 rounded text-xs font-semibold text-brand-primary hover:text-brand-dark transition-colors cursor-pointer"
                    >
                      Esqueci minha senha
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 pointer-events-none">
                    <Lock size={17} aria-hidden="true" />
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    required
                    minLength={mode === 'register' ? 6 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Mínimo 6 caracteres' : 'Digite sua senha'}
                    className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 text-base sm:text-sm font-medium text-slate-900 placeholder:text-slate-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute inset-y-0 right-0 min-w-[44px] px-3 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff size={17} aria-hidden="true" />
                    ) : (
                      <Eye size={17} aria-hidden="true" />
                    )}
                  </button>
                </div>

                {mode === 'login' && (
                  <label className="mt-2 inline-flex items-center gap-2.5 min-h-[44px] sm:min-h-[32px] text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      id="login-remember-me"
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 accent-brand-primary cursor-pointer"
                    />
                    <span>Manter conectado neste computador</span>
                  </label>
                )}
              </div>
            )}

            {mode === 'register' && (
              <>
                <div>
                  <label
                    htmlFor="register-confirm-password"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
                  >
                    Confirmar Senha *
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 pointer-events-none">
                      <Lock size={17} aria-hidden="true" />
                    </span>
                    <input
                      id="register-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a senha cadastrada"
                      className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 text-base sm:text-sm font-medium text-slate-900 placeholder:text-slate-500 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute inset-y-0 right-0 min-w-[44px] px-3 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff size={17} aria-hidden="true" />
                      ) : (
                        <Eye size={17} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-status-warning-bg border border-status-warning-border px-3.5 py-2.5 text-xs text-status-warning-strong flex items-start gap-2">
                  <Clock size={15} className="text-status-warning shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    O acesso ao portal fica condicionado ao aceite do <strong>Diretor</strong>, que
                    definirá seu nível de permissão e departamento(s).
                  </span>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] mt-2 rounded-xl bg-brand-dark hover:bg-brand-primary disabled:opacity-60 text-white text-sm font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_10px_24px_-8px_rgba(6,55,152,0.5)] flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={17} className="animate-spin" aria-hidden="true" />
                  <span>
                    {mode === 'reset'
                      ? 'Enviando...'
                      : mode === 'register'
                        ? 'Enviando solicitação...'
                        : 'Autenticando...'}
                  </span>
                </>
              ) : mode === 'register' ? (
                <>
                  <UserPlus size={17} aria-hidden="true" />
                  <span>Solicitar Cadastro</span>
                </>
              ) : mode === 'reset' ? (
                <>
                  <Mail size={17} aria-hidden="true" />
                  <span>Enviar link de recuperação</span>
                </>
              ) : (
                <>
                  <KeyRound size={17} aria-hidden="true" />
                  <span>Acessar Portal</span>
                </>
              )}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Voltar para o login</span>
              </button>
            )}
          </form>

          {/* Painel de Perfis de Teste — carregado dinamicamente APENAS em modo local e login */}
          {provider === 'local' && mode === 'login' && demoUsers.length > 0 && (
            <div className="mt-7 pt-6 border-t border-slate-200">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <UserCheck size={14} className="text-brand-primary" aria-hidden="true" />
                  <span>Acesso Rápido — Teste de Permissões (Modo Local)</span>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {demoUsers.map((demo) => {
                  const scopeLabel =
                    demo.role === 'admin'
                      ? 'Admin · DECATER + DEGEO'
                      : demo.departments.length === 2
                        ? 'Gestor · DECATER + DEGEO'
                        : `Apenas ${demo.departments[0]?.toUpperCase()}`;

                  return (
                    <button
                      key={demo.uid}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleQuickDemoLogin(demo.email, demo.password)}
                      className="text-left p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50/70 hover:border-brand-primary/50 transition-colors cursor-pointer group"
                    >
                      <p className="text-xs font-bold text-slate-900 group-hover:text-brand-dark truncate">
                        {demo.nome}
                      </p>
                      <p className="text-[11px] font-semibold text-brand-dark mt-0.5">
                        {scopeLabel}
                      </p>
                      <p className="text-[10px] font-mono text-slate-600 truncate mt-0.5">
                        {demo.email}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <p className="mt-6 text-center text-xs text-slate-600">
            Problemas no acesso? Solicite ativação ou alteração de permissões ao administrador da
            SMPU.
          </p>
        </div>
      </section>
    </main>
  );
};
