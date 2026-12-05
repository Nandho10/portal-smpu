import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import type { LocalUserRecord } from '../../core/repositories/local/seedData';

export const LoginPage: React.FC = () => {
  const { user, signIn, sendPasswordReset, provider } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [demoUsers, setDemoUsers] = useState<LocalUserRecord[]>([]);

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
      await signIn(targetEmail, targetPassword);
      navigate(fromPath, { replace: true });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Não foi possível realizar o login.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetMode) {
      if (!email.trim()) return;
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

    if (!email.trim() || !password) return;
    await executeLogin(email, password);
  };

  const handleQuickDemoLogin = async (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    await executeLogin(demoEmail, demoPassword);
  };

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-surface-page outline-none">
      {/* Painel Institucional Esquerdo — Identidade Visual PMI / Engrenagem Digital */}
      <section className="relative hidden lg:flex lg:col-span-7 flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-darker via-brand-dark to-brand-navy text-white p-12 xl:p-16">
        {/* Grafismos Oficiais da Engrenagem Digital (Manual de Identidade Visual pág. 8 e 14) */}
        <img
          src="/assets/branding/engrenagem-digital-outline.webp"
          alt=""
          width={880}
          height={880}
          loading="lazy"
          decoding="async"
          aria-hidden="true"
          className="pointer-events-none select-none absolute -top-28 -right-24 w-[440px] h-[440px] opacity-15 brightness-200"
        />
        <img
          src="/assets/branding/engrenagem-digital-fill.webp"
          alt=""
          width={880}
          height={880}
          loading="lazy"
          decoding="async"
          aria-hidden="true"
          className="pointer-events-none select-none absolute -bottom-36 -left-24 w-[420px] h-[420px] opacity-20"
        />

        {/* Assinatura Conjunta Negativa no topo com margem de segurança */}
        <div className="relative z-10 py-2">
          <img
            src="/assets/branding/logo-planejamento-dark.png"
            alt="Secretaria de Planejamento Urbano — Prefeitura Municipal de Itaquaquecetuba"
            width={900}
            height={193}
            decoding="async"
            fetchPriority="high"
            className="h-14 xl:h-16 w-auto object-contain"
          />
        </div>

        {/* Mensagem Principal */}
        <div className="relative z-10 max-w-xl my-auto py-8">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-brand-sky text-xs font-bold uppercase tracking-[0.12em]">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>Acesso Restrito a Servidores</span>
          </span>

          <h2 className="mt-5 text-3xl xl:text-4xl font-extrabold tracking-tight leading-tight text-white">
            Portal Unificado de Atividades e Ferramentas
          </h2>

          <p className="mt-4 text-base text-white/80 leading-relaxed">
            Ambiente integrado da Secretaria de Planejamento Urbano para controle de produtividade
            diária e acesso centralizado aos sistemas internos do município.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-white/8 border border-white/15 p-4 backdrop-blur-xs">
              <p className="text-xs font-bold uppercase tracking-wider text-brand-sky">DECATER</p>
              <p className="text-sm font-semibold text-white mt-1">
                Departamento de Cadastro Territorial
              </p>
              <p className="text-xs text-white/75 mt-1">
                Atividades cadastrais, inscrições e Censo Imobiliário (CIM).
              </p>
            </div>
            <div className="rounded-xl bg-white/8 border border-white/15 p-4 backdrop-blur-xs">
              <p className="text-xs font-bold uppercase tracking-wider text-brand-sky">DEGEO</p>
              <p className="text-sm font-semibold text-white mt-1">
                Departamento de Geoprocessamento
              </p>
              <p className="text-xs text-white/75 mt-1">
                Bases cartográficas, análises espaciais e ferramentas WebGIS.
              </p>
            </div>
          </div>
        </div>

        <footer className="relative z-10 flex items-center justify-between text-xs text-white/75 border-t border-white/15 pt-5">
          <span>Prefeitura Municipal de Itaquaquecetuba</span>
          <span className="font-semibold text-[11px] tracking-wider uppercase text-white/75">
            SMPU · DECATER &amp; DEGEO
          </span>
        </footer>
      </section>

      {/* Painel de Autenticação Direito */}
      <section className="lg:col-span-5 flex flex-col justify-center items-center px-5 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-10 bg-white">
        <div className="w-full max-w-md">
          {/* Assinatura Conjunta Positiva (Fundo Claro — respeitando MIV_PMI.pdf) */}
          <div className="mb-8 flex flex-col items-center text-center">
            <div className="py-3 px-2">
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
            <div className="h-px w-24 bg-slate-200 my-4" aria-hidden="true" />
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Entrar no Portal SMPU
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Informe suas credenciais institucionais para acessar seus departamentos.
            </p>
          </div>

          {successMessage && (
            <div
              role="status"
              aria-live="polite"
              className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-start gap-2.5"
            >
              <CheckCircle2
                size={16}
                className="shrink-0 mt-0.5 text-emerald-600"
                aria-hidden="true"
              />
              <span>{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2.5"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                E-mail Institucional
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                  <Mail size={17} aria-hidden="true" />
                </span>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="servidor@itaquaquecetuba.sp.gov.br"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 text-base sm:text-sm font-medium text-slate-900 placeholder:text-slate-500 transition-colors"
                />
              </div>
            </div>

            {!resetMode && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                  >
                    Senha
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(true);
                      setErrorMessage('');
                      setSuccessMessage('');
                    }}
                    className="inline-flex items-center min-h-[28px] px-1 rounded text-xs font-semibold text-brand-primary hover:text-brand-dark transition-colors cursor-pointer"
                  >
                    Esqueci minha senha
                  </button>
                </div>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 pointer-events-none">
                    <Lock size={17} aria-hidden="true" />
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Digite sua senha"
                    className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 text-base sm:text-sm font-medium text-slate-900 placeholder:text-slate-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute inset-y-0 right-0 min-w-[44px] px-3 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] mt-2 rounded-xl bg-brand-dark hover:bg-brand-darker disabled:opacity-60 text-white text-sm font-bold shadow-sm hover:shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={17} className="animate-spin" aria-hidden="true" />
                  <span>{resetMode ? 'Enviando...' : 'Autenticando...'}</span>
                </>
              ) : (
                <>
                  <KeyRound size={17} aria-hidden="true" />
                  <span>{resetMode ? 'Enviar link de recuperação' : 'Acessar Portal'}</span>
                </>
              )}
            </button>

            {resetMode && (
              <button
                type="button"
                onClick={() => {
                  setResetMode(false);
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Voltar para o login</span>
              </button>
            )}
          </form>

          {/* Painel de Perfis de Teste — carregado dinamicamente APENAS em modo local */}
          {provider === 'local' && demoUsers.length > 0 && (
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
                      <p className="text-[11px] font-semibold text-brand-primary mt-0.5">
                        {scopeLabel}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 truncate mt-0.5">
                        {demo.email}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <p className="mt-6 text-center text-xs text-slate-500">
            Problemas no acesso? Solicite ativação ou alteração de permissões ao administrador da
            SMPU.
          </p>
        </div>
      </section>
    </main>
  );
};
