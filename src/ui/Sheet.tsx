import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { FormError } from './form';

/**
 * Opens a native modal dialog, which brings focus trapping and Escape handling.
 * React's autoFocus runs before the dialog is open and is lost, so an element
 * that should start focused is marked with data-autofocus instead.
 */
function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      (dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog).focus();
    }
    return () => dialog?.close();
  }, []);
  return ref;
}

/**
 * iOS-style form sheet. Save sits in the header, so the on-screen keyboard can
 * never cover it. A FormError keeps the sheet open and shows its message.
 */
export function FormSheet({
  title,
  submitLabel = 'Save',
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  submitLabel?: string;
  onSubmit: () => void | Promise<unknown>;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useModal();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      await onSubmit();
      onClose();
    } catch (cause) {
      setSaving(false);
      setError(
        cause instanceof FormError
          ? cause.message
          : 'Could not save on this device. Your earlier data is unchanged.',
      );
    }
  };

  return (
    <dialog
      ref={ref}
      aria-label={title}
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="sheet overflow-hidden rounded-t-[1.75rem] bg-surface text-ink outline-none"
    >
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="flex max-h-[inherit] flex-col"
      >
        <header className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-line px-2 py-1.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 justify-self-start px-3 text-primary"
          >
            Cancel
          </button>
          <h2 className="font-semibold">{title}</h2>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 justify-self-end px-3 font-bold text-primary disabled:opacity-40"
          >
            {submitLabel}
          </button>
        </header>
        {error && (
          <p role="alert" className="bg-danger-soft px-5 py-3 text-sm font-medium text-danger">
            {error}
          </p>
        )}
        <div className="space-y-5 overflow-y-auto overscroll-contain p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {children}
        </div>
      </form>
    </dialog>
  );
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onResult,
}: ConfirmOptions & { onResult: (confirmed: boolean) => void }) {
  const ref = useModal();
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onResult(false);
      }}
      className="alert w-[min(20rem,calc(100vw-3rem))] rounded-card bg-surface p-6 text-center text-ink"
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 mb-5 text-sm text-muted">{message}</p>
      <div className="grid gap-2">
        <button
          type="button"
          onClick={() => onResult(true)}
          className="min-h-12 rounded-full bg-danger-soft font-semibold text-danger"
        >
          {confirmLabel}
        </button>
        <button
          type="button"
          data-autofocus
          onClick={() => onResult(false)}
          className="min-h-12 rounded-full bg-sunken font-semibold"
        >
          Cancel
        </button>
      </div>
    </dialog>
  );
}
