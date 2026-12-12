import { useSyncExternalStore } from "react";
import {
  getSessionBootstrapping,
  getSessionSnapshot,
  subscribeSession,
  type Session,
} from "@/shared/auth/session";

export function useSession(): Session | null {
  return useSyncExternalStore(subscribeSession, getSessionSnapshot, getSessionSnapshot);
}

export function useSessionBootstrapping(): boolean {
  return useSyncExternalStore(subscribeSession, getSessionBootstrapping, getSessionBootstrapping);
}
