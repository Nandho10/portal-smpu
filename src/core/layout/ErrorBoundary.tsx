import React from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message:
        error instanceof Error && error.message
          ? error.message
          : 'Ocorreu um erro inesperado ao exibir esta tela.',
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('Erro capturado pelo ErrorBoundary do Portal SMPU:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-screen bg-surface-page flex items-center justify-center p-6"
      >
        <div
          role="alert"
          className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center"
        >
          <div className="w-12 h-12 mx-auto rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger flex items-center justify-center">
            <AlertTriangle size={22} aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-lg font-extrabold text-slate-900">
            Não foi possível exibir esta seção
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">{this.state.message}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-brand-dark hover:bg-brand-darker text-white text-xs font-bold cursor-pointer"
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Recarregar página</span>
            </button>
            <a
              href="/"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
            >
              <Home size={14} aria-hidden="true" />
              <span>Voltar ao Hub</span>
            </a>
          </div>
        </div>
      </main>
    );
  }
}
