import { z } from "zod";
import { ownerLoginSchema, type OwnerLoginRequest } from "./auth-api";
import { apiClient } from "@/shared/api/client";

const base = "/api/v1/auth/owner-mfa";
const timestamp = z.iso.datetime({ offset: true });
const challenge = z.object({ challengeToken: z.string().min(1), expiresAt: timestamp });
const loginChallenge = challenge.extend({ status: z.literal("MFA_REQUIRED") });
const recoveryChallenge = challenge.extend({ status: z.literal("MFA_REENROLL_REQUIRED") });
const enrollment = z.object({
  enrollmentToken: z.string().min(1),
  secret: z.string().min(1),
  expiresAt: timestamp,
});
const enrollmentResult = z.object({ backupCodes: z.array(z.string().min(1)).min(1) });

export type OwnerMfaChallenge = z.infer<typeof loginChallenge>;
export type OwnerMfaEnrollment = z.infer<typeof enrollment>;

export async function loginOwnerWithMfa(body: OwnerLoginRequest, signal: AbortSignal) {
  const response = await apiClient(base + "/login", { method: "POST", body, signal, skipAuth: true });
  if (response && typeof response === "object" && "status" in response) {
    return loginChallenge.parse(response);
  }
  return ownerLoginSchema.parse(response);
}

export async function verifyOwnerMfa(challengeToken: string, code: string, signal: AbortSignal) {
  return ownerLoginSchema.parse(await apiClient(base + "/verify", {
    method: "POST", body: { challengeToken, code }, signal, skipAuth: true,
  }));
}

export async function recoverOwnerMfa(challengeToken: string, backupCode: string, signal: AbortSignal) {
  return recoveryChallenge.parse(await apiClient(base + "/recovery", {
    method: "POST", body: { challengeToken, backupCode }, signal, skipAuth: true,
  }));
}

export async function beginOwnerEnrollment(password: string, signal: AbortSignal) {
  return enrollment.parse(await apiClient(base + "/enrollment", {
    method: "POST", body: { password }, signal, noRefresh: true,
  }));
}

export async function beginOwnerReenrollment(challengeToken: string, signal: AbortSignal) {
  return enrollment.parse(await apiClient(base + "/re-enrollment", {
    method: "POST", body: { challengeToken }, signal, skipAuth: true,
  }));
}

export async function confirmOwnerEnrollment(
  enrollmentToken: string, code: string, signal: AbortSignal, recovering = false,
) {
  const path = recovering ? "/re-enrollment/confirm" : "/enrollment/confirm";
  return enrollmentResult.parse(await apiClient(base + path, {
    method: "POST", body: { enrollmentToken, code }, signal, noRefresh: true, skipAuth: recovering,
  }));
}
