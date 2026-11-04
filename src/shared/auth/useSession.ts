import { useSyncExternalStore } from "react";
import { getSessionSnapshot, subscribeSession, type Session } from "@/shared/auth/session";

export function useSession(): Session | null {
  return useSyncExternalStore(subscribeSession, getSessionSnapshot, getSessionSnapshot);
}
