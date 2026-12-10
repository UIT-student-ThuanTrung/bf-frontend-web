import { useSyncExternalStore } from "react";

export interface BranchInfo {
  branchId: string;
  branchCode: string;
  branchName: string;
  address?: string;
  status?: "ACTIVE" | "INACTIVE";
}

const DEFAULT_BRANCHES: BranchInfo[] = [
  { branchId: "br-q1", branchCode: "CN-Q1", branchName: "Chi nhánh Quận 1", address: "123 Lê Lợi, Q.1, TP.HCM", status: "ACTIVE" },
  { branchId: "br-q3", branchCode: "CN-Q3", branchName: "Chi nhánh Quận 3", address: "45 Võ Văn Tần, Q.3, TP.HCM", status: "ACTIVE" },
  { branchId: "br-td", branchCode: "CN-TD", branchName: "Chi nhánh Thủ Đức", address: "88 Võ Văn Ngân, TP. Thủ Đức", status: "ACTIVE" },
];

let activeBranchId: string = DEFAULT_BRANCHES[0].branchId;
let availableBranches: BranchInfo[] = DEFAULT_BRANCHES;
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
  availableBranches = branches.length > 0 ? branches : DEFAULT_BRANCHES;
  if (!availableBranches.some((b) => b.branchId === activeBranchId)) {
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
  branch: BranchInfo;
  branches: BranchInfo[];
  setBranchId: (id: string) => void;
} {
  const branchId = useSyncExternalStore(subscribe, getActiveBranchId, getActiveBranchId);
  const branches = useSyncExternalStore(subscribe, getAvailableBranches, getAvailableBranches);
  const branch = branches.find((b) => b.branchId === branchId) ?? branches[0];
  return { branchId, branch, branches, setBranchId: setActiveBranchId };
}
