import { useQuery } from "@tanstack/react-query";
import { useInventoryScope } from "@/features/inventory/api/use-inventory";
import { getReceipt, listReceipts, receiptApprovers, outboxEvents, receiptSettings, supplierDebt, downloadReceiptImage } from "@/features/inventory/receipts/api/receipt-api";

export function useReceiptList(status: string, page: number, size: number) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "receipts", status, page, size], enabled: !!scope.branchId, retry: false, queryFn: ({ signal }) => listReceipts(status, page, size, signal) });
}
export function useReceipt(id: string) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "receipt", id], enabled: !!scope.branchId && !!id, retry: false, refetchOnMount: "always", queryFn: ({ signal }) => getReceipt(id, signal) });
}
export function useReceiptApprovers(page: number) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "receipt-approvers", page], enabled: !!scope.branchId, retry: false, queryFn: ({ signal }) => receiptApprovers(page, signal) });
}
export function useReceiptSettings() {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "receipt-settings"], enabled: !!scope.branchId, retry: false, queryFn: ({ signal }) => receiptSettings(signal) });
}
export function useReceiptOutbox(status: string, enabled: boolean) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "receipt-outbox", status], enabled: enabled && !!scope.branchId, retry: false, queryFn: ({ signal }) => outboxEvents(status, signal) });
}
export function useReceiptDebt(id: string) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "receipt-debt", id], enabled: !!scope.branchId && !!id, retry: false, queryFn: ({ signal }) => supplierDebt(id, signal) });
}
export function useReceiptImage(url: string) {
  const scope = useInventoryScope();
  return useQuery({ queryKey: [...scope.key, "receipt-image", url], enabled: !!scope.branchId && !!url, retry: false, gcTime: 0, queryFn: ({ signal }) => downloadReceiptImage(url, signal) });
}
