import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { X } from "lucide-react";

type DialogProps = {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  hideCloseButton?: boolean;
  className?: string;
};

export function Dialog({
  title,
  children,
  onClose,
  busy = false,
  hideCloseButton = false,
  className = "",
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    const dialog = ref.current;
    const parent = dialog?.parentElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (before instanceof HTMLElement && before.isConnected) before.focus();
      else if (parent?.isConnected) parent.querySelector<HTMLElement>("[data-dialog-return-focus]")?.focus();
    };
  }, []);
  function keyboard(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]',
      ),
    ).filter((el) => !el.closest("fieldset:disabled") && el.getClientRects().length > 0);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) {
      event.preventDefault();
      event.currentTarget.focus();
      return;
    }
    if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === event.currentTarget)) {
      event.preventDefault();
      first.focus();
    }
  }
  return (
    <dialog
      tabIndex={-1}
      onKeyDown={keyboard}
      className={`cp4-dialog cp4-screen m-auto ${className}`.trim()}
      ref={ref}
      aria-labelledby="cp4-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="cp4-dialog-title" className="text-lg font-bold tracking-tight text-slate-900">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Đóng hộp thoại"
          disabled={busy}
          onClick={onClose}
          className="!m-0 !min-h-0 !min-w-0 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg !border-0 !bg-transparent !p-0 text-slate-400 transition-colors hover:!bg-slate-100 hover:text-slate-700 disabled:opacity-50"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {children}
      {!hideCloseButton && (
        <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            Đóng
          </button>
        </div>
      )}
    </dialog>
  );
}
