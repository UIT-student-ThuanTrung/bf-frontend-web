import { registerSessionCleanup } from "@/shared/auth/session";
import { ApiError } from "@/shared/api/client";
import type { Publish } from "@/features/recipes/api/recipe-api";

// There is no canonical idempotent publish API. Retain uncertainty without inventing one.
const pending = new Map<string, Publish>();
registerSessionCleanup(() => pending.clear());
export const pendingPublish = (key: string) => pending.get(key);
export function beginPublish(key: string, body: Publish) {
  if (pending.has(key)) throw new Error("Kiểm tra lịch sử trước khi bắt đầu một lần công bố mới.");
  pending.set(key, structuredClone(body));
}
export function finishPublish(key: string) { pending.delete(key); }
export function definiteRejection(error: unknown) { return error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408; }
