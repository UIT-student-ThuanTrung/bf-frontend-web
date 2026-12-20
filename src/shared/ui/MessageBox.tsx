import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import "./message-box.css";

type Tone = "error" | "info" | "success";
const styles = {
  error: { title: "Cần kiểm tra", Icon: CircleAlert },
  info: { title: "Thông báo", Icon: Info },
  success: { title: "Hoàn tất", Icon: CircleCheck },
};
const stacks = new WeakMap<HTMLElement, { element: HTMLDivElement; count: number }>();
const DISPLAY_MS = 6000;

export function MessageBox({ children, tone = "info", id, action, details, onDismiss }: {
  children: ReactNode;
  tone?: Tone;
  id?: string;
  action?: { label: string; run: () => void; busy?: boolean };
  details?: ReactNode;
  onDismiss?: () => void;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<HTMLDivElement>();
  const [dismissed, setDismissed] = useState<ReactNode>();
  const { title, Icon } = styles[tone];
  const hasMessage = children != null && children !== "" && children !== false;
  const visible = hasMessage && children !== dismissed;
  useEffect(() => setDismissed(undefined), [children, tone]);
  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setDismissed(children), DISPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [children, tone, visible]);
  useLayoutEffect(() => {
    const parent = marker.current?.closest("dialog") ?? document.body;
    let stack = stacks.get(parent);
    if (!stack) {
      const element = document.createElement("div");
      element.className = "bf-message-stack";
      parent.append(element);
      stack = { element, count: 0 };
      stacks.set(parent, stack);
    }
    stack.count++;
    setHost(stack.element);
    return () => {
      if (--stack.count === 0) {
        stacks.delete(parent);
        stack.element.remove();
      }
    };
  }, []);

  return <>
    <span ref={marker} hidden />
    {hasMessage && action && children === dismissed && <button type="button" onClick={() => setDismissed(undefined)}>Xem lại thông báo</button>}
    {visible && host && createPortal(
      <section className="bf-message" data-tone={tone} aria-label={title}>
        <Icon className="bf-message-icon" size={21} aria-hidden="true" />
        <div className="bf-message-body">
          <strong>{title}</strong>
          <p id={id} role={tone === "error" ? "alert" : "status"}>{children}</p>
          {details}
          {action && <button type="button" className="bf-message-action" disabled={action.busy} onClick={action.run}>
            {action.busy ? "Đang tải…" : action.label}
          </button>}
        </div>
        <button type="button" className="bf-message-close" aria-label="Đóng thông báo" onClick={() => {
          setDismissed(children);
          onDismiss?.();
        }}>
          <X size={18} aria-hidden="true" />
        </button>
      </section>,
      host,
    )}
  </>;
}
