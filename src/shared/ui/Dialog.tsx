import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
export function Dialog({ title, children, onClose, busy = false }: { title: string; children: ReactNode; onClose: () => void; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const before = document.activeElement; const dialog = ref.current; const parent = dialog?.parentElement; dialog?.showModal(); return () => { dialog?.close(); if (before instanceof HTMLElement && before.isConnected) before.focus(); else if (parent?.isConnected) parent.querySelector<HTMLElement>("[data-dialog-return-focus]")?.focus(); }; }, []);
  function keyboard(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')).filter(el => !el.closest("fieldset:disabled") && el.getClientRects().length > 0);
    const first = items[0]; const last = items[items.length - 1];
    if (!first || !last) { event.preventDefault(); event.currentTarget.focus(); return; }
    if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || document.activeElement === event.currentTarget)) { event.preventDefault(); first.focus(); }
  }
  return <dialog tabIndex={-1} onKeyDown={keyboard} className="cp4-dialog cp4-screen" ref={ref} aria-labelledby="cp4-dialog-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}><h2 id="cp4-dialog-title">{title}</h2>{children}<button type="button" disabled={busy} onClick={onClose}>Đóng</button></dialog>;
}
