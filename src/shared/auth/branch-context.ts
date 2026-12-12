import { useSyncExternalStore } from "react";

export interface BranchInfo {
  branchId: string;
  branchCode: string;
  branchName: string;
  address?: string;
  status?: "ACTIVE" | "INACTIVE";
}

let activeBranchId = "";
let availableBranches: BranchInfo[] = [];
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((l) => l());
}

export function getActiveBranchId(): string {
  return activeBranchId;
}

export function setActiveBranchId(branchId: string): void {
  if (activeBranchId === branchId) return;
  activeBranchId = branchId;
  notify();
}

export function setAvailableBranches(branches: BranchInfo[]): void {
  availableBranches = branches;
  if (branches.length === 0) {
    activeBranchId = "";
  } else if (!availableBranches.some((b) => b.branchId === activeBranchId)) {
    activeBranchId = availableBranches[0].branchId;
  }
  notify();
}

export function getAvailableBranches(): BranchInfo[] {
  return availableBranches;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useActiveBranch(): {
  branchId: string;
  branch: BranchInfo | null;
  branches: BranchInfo[];
  setBranchId: (id: string) => void;
} {
  const branchId = useSyncExternalStore(subscribe, getActiveBranchId, getActiveBranchId);
  const branches = useSyncExternalStore(subscribe, getAvailableBranches, getAvailableBranches);
  const branch = branches.find((b) => b.branchId === branchId) ?? branches[0] ?? null;
  return { branchId, branch, branches, setBranchId: setActiveBranchId };
}
