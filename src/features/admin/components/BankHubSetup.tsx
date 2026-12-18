import { useMutation, useQuery } from "@tanstack/react-query";
import { chooseBankHubAccount, getBankHubAccounts, startBankHubLink,
  type PaymentSettingsResponse } from "@/features/auth/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { Button } from "@/shared/ui/Button";

interface Props {
  branchId: string;
  onSelected: (settings: PaymentSettingsResponse) => void;
}

export function BankHubSetup({ branchId, onSelected }: Props) {
  const accounts = useQuery({
    queryKey: ["auth", "bank-hub", branchId],
    queryFn: ({ signal }) => getBankHubAccounts(branchId, signal),
    retry: false,
  });
  const link = useMutation({
    mutationFn: async () => {
      const result = await startBankHubLink(branchId);
      const url = new URL(result.url);
      if (!["https://bankhub.sepay.vn", "https://bankhub-sandbox.sepay.vn"].includes(url.origin)
        || url.username || url.password || !url.pathname.startsWith("/link/")) {
        throw new Error("Địa chỉ xác thực SePay không hợp lệ.");
      }
      return url.href;
    },
  });
  const select = useMutation({
    mutationFn: (accountId: string) => chooseBankHubAccount(branchId, accountId),
    onSuccess: (settings) => {
      onSelected(settings);
      void accounts.refetch();
    },
  });
  const error = link.error ?? select.error ?? accounts.error;

  return <section className="space-y-3 rounded-xl border border-slate-200 p-4">
    <h3 className="font-semibold text-slate-900">Kết nối ngân hàng qua SePay</h3>
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" disabled={link.isPending || select.isPending} onClick={() => link.mutate()}>
        {link.isPending ? "Đang mở kết nối…" : "Kết nối ngân hàng"}
      </Button>
      {link.data && <a className="rounded-lg px-3 py-2 text-sm font-semibold text-blue-700 underline"
        href={link.data} target="_blank" rel="noopener noreferrer">Mở trang xác thực SePay</a>}
      <Button variant="ghost" disabled={accounts.isFetching || select.isPending} onClick={() => void accounts.refetch()}>
        Tải lại tài khoản
      </Button>
    </div>
    {link.data && <p className="text-sm text-slate-600">Xác thực trên trang SePay rồi quay lại bấm Tải lại tài khoản.</p>}
    {accounts.data?.map(account => <div className="flex flex-wrap items-center justify-between gap-2 text-sm" key={account.id}>
      <span>{account.bankName} · {account.accountNumber} · {account.accountName}</span>
      {account.selected ? <span className="text-emerald-700">Đang nhận tiền</span>
        : <Button size="sm" variant="secondary" disabled={select.isPending} onClick={() => select.mutate(account.id)}>
          Dùng tài khoản này
        </Button>}
    </div>)}
    {error && <p className="text-sm text-red-700" role="alert">{error instanceof ApiError && error.status === 503
      ? "Quản trị viên cần cấu hình kết nối SePay Bank Hub trên máy chủ."
      : "Chưa thực hiện được thao tác với SePay. Vui lòng kiểm tra lại hoặc thử lại sau."}</p>}
  </section>;
}
