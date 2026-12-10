import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { usePresence } from '../hooks/usePresence';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  headerTone?: 'light' | 'brand';
  maxWidthClass?: string;
  closeLabel?: string;
  closeDisabled?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Envolve corpo e rodapé em um <form> preservando cabeçalho/rodapé fixos */
  onSubmit?: (e: React.FormEvent) => void;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  icon,
  headerTone = 'light',
  maxWidthClass = 'max-w-lg',
  closeLabel = 'Fechar modal',
  closeDisabled = false,
  children,
  footer,
  onSubmit,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);

  useEffect(() => {
    onCloseRef.current = onClose;
    closeDisabledRef.current = closeDisabled;
  });

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const container = dialogRef.current;
    const focusInitial = () => {
      if (!container) return;
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      const firstInput = focusables.find((el) =>
        ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)
      );
      (firstInput || focusables[0] || container).focus();
    };
    const rafId = requestAnimationFrame(focusInitial);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!closeDisabledRef.current) {
          event.stopPropagation();
          onCloseRef.current();
        }
        return;
      }

      if (event.key === 'Tab' && container) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          event.preventDefault();
          container.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (event.shiftKey) {
          if (!active || active === first || !container.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !container.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      const prev = previousFocusRef.current;
      if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [open]);

  const { present, state } = usePresence(open, 200);

  if (!present) return null;

  const isBrandHeader = headerTone === 'brand';

  const bodyAndFooter = (
    <>
      <div className="p-4 sm:p-6 overflow-y-auto flex-1">{children}</div>
      {footer && (
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-900/[0.07] bg-surface-subtle/70 flex items-center justify-end gap-2 shrink-0 flex-wrap">
          {footer}
        </div>
      )}
    </>
  );

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-state={state}
      className="fixed inset-0 z-[100] bg-brand-deepest/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 ui-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !closeDisabled) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        data-state={state}
        className={`bg-white text-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-900/10 shadow-2xl ${maxWidthClass} w-full max-h-[92dvh] sm:max-h-[90vh] flex flex-col overflow-hidden outline-none ui-modal`}
      >
        <div
          className={`px-4 sm:px-6 py-3.5 sm:py-4 border-b flex items-center justify-between gap-3 shrink-0 ${
            isBrandHeader
              ? 'bg-brand-dark text-white border-brand-darker'
              : 'bg-white text-slate-900 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              <h2
                id={titleId}
                className={`text-base font-extrabold truncate ${
                  isBrandHeader ? 'text-white' : 'text-slate-900'
                }`}
              >
                {title}
              </h2>
              {subtitle && (
                <p
                  className={`text-xs mt-0.5 ${
                    isBrandHeader ? 'text-white/80' : 'text-slate-600'
                  }`}
                >
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={closeDisabled}
            aria-label={closeLabel}
            className={`min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-lg inline-flex items-center justify-center transition-colors shrink-0 disabled:opacity-50 ${
              isBrandHeader
                ? 'text-white hover:bg-white/15 cursor-pointer'
                : 'text-slate-600 hover:bg-slate-100 cursor-pointer'
            }`}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {onSubmit ? (
          <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
            {bodyAndFooter}
          </form>
        ) : (
          <div className="flex flex-col flex-1 min-h-0">{bodyAndFooter}</div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  busy?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'danger',
  busy = false,
}) => {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      maxWidthClass="max-w-md"
      closeDisabled={busy}
      icon={
        tone === 'danger' ? (
          <span className="w-9 h-9 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger inline-flex items-center justify-center">
            <AlertTriangle size={18} aria-hidden="true" />
          </span>
        ) : undefined
      }
      footer={
        <>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 rounded-xl disabled:opacity-60 text-white text-xs font-bold cursor-pointer ${
              tone === 'danger'
                ? 'bg-status-danger-solid hover:bg-status-danger-solid-hover'
                : 'bg-brand-dark hover:bg-brand-darker'
            }`}
          >
            {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
            <span>{confirmLabel}</span>
          </button>
        </>
      }
    >
      <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{description}</div>
    </Modal>
  );
};
