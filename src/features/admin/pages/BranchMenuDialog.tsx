import { MessageBox } from "@/shared/ui/MessageBox";
import { useState, type FormEvent } from "react";
import { useAction } from "@/shared/lib/use-action";
import { formatVnd } from "@/shared/lib/format";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { Input } from "@/shared/ui/Input";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { removeBranchMenuOverride, saveBranchMenuOverride, useBranchMenu, type BranchMenuProduct } from "../api/branch-menu";

type BranchScope = { tenantId: string; branchId: string };

export function BranchMenuDialog({ scope, name, onClose }: { scope: BranchScope; name: string; onClose: () => void }) {
  const query = useBranchMenu(scope);
  const action = useAction();
  const [productId, selectProduct] = useState("");
  const [notice, setNotice] = useState("");
  const selected = query.data?.products.find(product => product.productId === productId);

  return <Dialog title={"Giá và trạng thái bán · " + name} busy={action.busy} onClose={onClose}>
    {query.isPending && <p role="status">Đang tải thực đơn chi nhánh…</p>}
    {query.isError && <ReadError error={query.error} busy={query.isFetching} retry={() => void query.refetch()} />}
    {query.isSuccess && (query.data.products.length === 0 ? <p>Chưa có món để cấu hình.</p> :
      <label className="block">Chọn món
        <select className="block w-full rounded border p-2" value={productId} disabled={action.busy}
          onChange={event => { selectProduct(event.target.value); action.setMessage(""); setNotice(""); }}>
          <option value="">Chọn món</option>
          {query.data.products.map(product => <option value={product.productId} key={product.productId}>
            {product.productName}
          </option>)}
        </select>
      </label>)}
    {!query.isError && selected && <OverrideForm
      key={JSON.stringify([selected.productId, selected.priceOverride, selected.availabilityOverride])}
      product={selected} disabled={action.busy || query.isFetching}
      save={input => void action.run(async signal => {
        setNotice("");
        await saveBranchMenuOverride(scope, selected.productId, input, signal);
        const updated = await query.refetch();
        if (!signal.aborted && updated.isSuccess) setNotice("Đã lưu cấu hình món tại chi nhánh.");
      })}
      reset={() => void action.run(async signal => {
        setNotice("");
        await removeBranchMenuOverride(scope, selected.productId, signal);
        const updated = await query.refetch();
        if (!signal.aborted && updated.isSuccess) setNotice("Đã dùng lại cấu hình mặc định.");
      })} />}
    {notice && <MessageBox tone="success">{notice}</MessageBox>}
    {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
  </Dialog>;
}

function OverrideForm({ product, disabled, save, reset }: {
  product: BranchMenuProduct;
  disabled: boolean;
  save: (input: { priceOverride: number | null; available: boolean | null }) => void;
  reset: () => void;
}) {
  const [price, setPrice] = useState(product.priceOverride?.toString() ?? "");
  const [priceError, setPriceError] = useState<string | undefined>();
  const [availability, setAvailability] = useState(product.availabilityOverride === null
    ? "" : product.availabilityOverride ? "sell" : "pause");
  const configured = product.priceOverride !== null || product.availabilityOverride !== null;
  const trimmedPrice = price.trim();
  const validPrice = trimmedPrice === "" || (/^[0-9]{1,12}$/.test(trimmedPrice) && Number.isSafeInteger(Number(trimmedPrice)));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    if (!validPrice) {
      setPriceError("Giá ghi đè phải là số nguyên không âm (tối đa 12 chữ số).");
      return;
    }
    setPriceError(undefined);
    save({ priceOverride: trimmedPrice === "" ? null : Number(trimmedPrice), available: availability === "" ? null : availability === "sell" });
  }

  return <form className="space-y-3" noValidate onSubmit={submit}>
    <p>Trạng thái hiện tại · {product.available ? "Đang bán" : "Đang ngưng bán"}</p>
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm" aria-label="Giá theo cỡ món">
        <thead><tr><th scope="col">Cỡ món</th><th scope="col">Giá mặc định</th><th scope="col">Giá chi nhánh</th></tr></thead>
        <tbody>{product.variants.map(variant => <tr key={variant.variantId}>
          <th scope="row">{variant.variantName}</th>
          <td>{formatVnd(variant.basePrice)}</td>
          <td>{formatVnd(variant.effectivePrice)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <Input id="branch-menu-price" label="Giá ghi đè (₫)" inputMode="numeric"
      value={price} error={priceError} disabled={disabled}
      onChange={event => {
        setPrice(event.target.value);
        if (priceError) setPriceError(undefined);
      }} />
    <p className="text-sm">Để trống để dùng giá mặc định của từng cỡ món. Giá ghi đè áp dụng cho mọi cỡ.</p>
    <label className="block">Trạng thái bán tại chi nhánh
      <select className="block w-full rounded border p-2" disabled={disabled}
        value={availability} onChange={event => setAvailability(event.target.value)}>
        <option value="">Dùng trạng thái mặc định</option>
        <option value="sell">Cho phép bán</option>
        <option value="pause">Ngưng bán</option>
      </select>
    </label>
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={disabled}>Lưu cấu hình món</Button>
      {configured && <Button type="button" variant="secondary" disabled={disabled} onClick={reset}>Xóa ghi đè</Button>}
    </div>
  </form>;
}
