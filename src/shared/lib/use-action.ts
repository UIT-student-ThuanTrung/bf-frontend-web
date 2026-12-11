import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/shared/api/client";
export function useAction() {
  const lock = useRef(false); const controller = useRef<AbortController | null>(null); const mounted = useRef(true); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controller.current?.abort(); }; }, []);
  const run = useCallback(async (action: (signal: AbortSignal) => Promise<void>) => { if (lock.current) return; lock.current = true; setBusy(true); setMessage(""); try { controller.current = new AbortController(); await action(controller.current.signal); } catch (error) { if (mounted.current) setMessage(errorMessage(error)); } finally { lock.current = false; if (mounted.current) setBusy(false); } }, []);
  return { busy, message, setMessage, run };
}
