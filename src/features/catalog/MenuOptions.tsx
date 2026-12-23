import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Pencil, Trash2 } from "lucide-react";
import { apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionEpoch } from "@/shared/auth/session";
import { CurrencyInput } from "@/shared/ui/CurrencyInput";
import { Dialog } from "@/shared/ui/Dialog";
import { formatVnd } from "@/shared/lib/format";

type Group = components["schemas"]["MenuOptionGroup"];
type Definition = components["schemas"]["MenuOptionDefinition"];
type Product = { id: string; productName: string };
const base = "/api/v1/products";
const groupsPath = base + "/option-groups";
const blank = () => ({ id: null, name: "", price: 0, topping: true });
const empty = () => ({ name: "", minimum: 0, maximum: 1, items: [blank()] });

export function MenuOptions({ product, close }: { product?: Product; close: () => void }) {
  const client = useQueryClient();
  const key = ["menu-options", getSessionEpoch()];
  const query = useQuery({
    queryKey: key,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => apiClient<Group[]>(groupsPath, { signal }),
  });
  const [draft, edit] = useState<Definition>();
  const [original, setOriginal] = useState<Group>();
  const [chosen, choose] = useState<string[]>();
  const [notice, notify] = useState("");
  const [confirmHideGroup, setConfirmHideGroup] = useState<Group | null>(null);
  const groups = query.data ?? [];
  const previous = groups.filter((g) => product && g.products.includes(product.id)).map((g) => g.id);
  const selected = chosen ?? previous;

  const save = useMutation({
    mutationFn: async () => {
      if (draft) {
        const { name, minimum, maximum, items } = draft;
        return apiClient<string>(original ? groupsPath + "/" + original.id : groupsPath, {
          method: original ? "PUT" : "POST",
          body: { name, minimum, maximum, items },
        });
      }
      if (!product) throw new Error();
      return apiClient<string>(base + "/" + product.id + "/option-groups", {
        method: "PUT",
        body: { previous, groups: selected },
      });
    },
    onSuccess: async (id) => {
      void client.invalidateQueries({ queryKey: ["pos-options"] });
      if (!draft) {
        close();
        return;
      }
      if (product && !original) choose([...selected, id]);
      edit(undefined);
      notify(product ? "Đã lưu nhóm. Nhấn Lưu cho món để áp dụng lựa chọn." : "Đã lưu nhóm tùy chọn.");
      await query.refetch();
    },
  });

  const deactivateGroup = useMutation({
    mutationFn: (groupId: string) => apiClient<void>(groupsPath + "/" + groupId, { method: "DELETE" }),
    onSuccess: async () => {
      setConfirmHideGroup(null);
      notify("Đã ẩn nhóm tùy chọn. Dữ liệu công thức và đơn cũ vẫn được bảo toàn.");
      void client.invalidateQueries({ queryKey: ["pos-options"] });
      await query.refetch();
    },
    onError: () => {
      setConfirmHideGroup(null);
      notify("Chưa ẩn được nhóm tùy chọn. Vui lòng thử lại.");
    },
  });

  function start(group?: Group) {
    save.reset();
    notify("");
    setConfirmHideGroup(null);
    setOriginal(group);
    edit(group ?? empty());
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    if (draft) {
      const names = draft.items.map((i) => i.name.trim().toLowerCase());
      if (!draft.name.trim() || names.includes("") || new Set(names).size !== names.length) {
        notify("Nhập tên nhóm và tên từng lựa chọn, không trùng nhau.");
        return;
      }
      if (draft.minimum > draft.maximum || draft.maximum > draft.items.length) {
        notify("Số tối thiểu không được vượt tối đa. Số tối đa không vượt số lựa chọn.");
        return;
      }
    }
    notify("");
    save.mutate();
  }

  const busy = save.isPending || deactivateGroup.isPending;

  return (
    <Dialog
      title={
        draft
          ? original
            ? "Sửa nhóm tùy chọn"
            : "Tạo nhóm tùy chọn"
          : product
            ? "Tùy chọn · " + product.productName
            : "Nhóm tùy chọn"
      }
      onClose={close}
      busy={busy}
      className="!max-w-2xl"
    >
      {query.isError ? (
        <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          Không tải được cấu hình. Đóng và thử lại.
        </p>
      ) : query.isFetching ? (
        <p role="status" className="mt-4 text-sm text-slate-500">
          Đang tải nhóm…
        </p>
      ) : (
        <form onSubmit={submit} className="mt-4">
          <fieldset disabled={busy} className="grid min-w-0 gap-4">
            {draft ? (
              <>
                {original && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3.5 py-2.5 text-xs font-medium text-blue-800">
                    <span>Thay đổi sẽ áp dụng cho {original.products.length} món đang dùng nhóm này.</span>
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 font-semibold text-blue-700 shadow-sm">
                      {original.products.length} món
                    </span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-12">
                  <label className="grid gap-1 text-xs font-semibold text-slate-700 sm:col-span-6">
                    <span>Tên nhóm</span>
                    <input
                      required
                      maxLength={80}
                      placeholder="VD: Lượng đá, Topping..."
                      value={draft.name}
                      onChange={(e) => edit({ ...draft, name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-700 sm:col-span-3">
                    <span>Chọn tối thiểu</span>
                    <input
                      type="number"
                      min={0}
                      required
                      value={Number.isNaN(draft.minimum) ? "" : draft.minimum}
                      onChange={(e) => edit({ ...draft, minimum: e.target.valueAsNumber })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-slate-700 sm:col-span-3">
                    <span>Chọn tối đa</span>
                    <input
                      type="number"
                      min={1}
                      required
                      value={Number.isNaN(draft.maximum) ? "" : draft.maximum}
                      onChange={(e) => edit({ ...draft, maximum: e.target.valueAsNumber })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </label>
                </div>
                <p className="m-0 text-xs text-slate-500">
                  Tối thiểu 0 cho phép bỏ qua. Tối đa 1 để chỉ chọn một.
                </p>

                <div className="grid max-h-[42vh] gap-2.5 overflow-y-auto pr-1">
                  {draft.items.map((item, index) => {
                    const change = (patch: Partial<typeof item>) =>
                      edit({ ...draft, items: draft.items.map((v, i) => (i === index ? { ...v, ...patch } : v)) });
                    const canRemove = draft.items.length > 1;
                    return (
                      <div
                        key={item.id ?? `new-${index}`}
                        className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 transition-colors hover:border-slate-300"
                      >
                        <div className="grid gap-3 sm:grid-cols-12">
                          <div className="flex items-start gap-2.5 sm:col-span-7">
                            <span
                              aria-hidden="true"
                              className="mt-6 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700"
                            >
                              {index + 1}
                            </span>
                            <label className="grid min-w-0 flex-1 gap-1 text-xs font-semibold text-slate-700">
                              <span>Tên lựa chọn {index + 1}</span>
                              <input
                                required
                                maxLength={80}
                                placeholder="VD: Ít đá, Trân châu đen..."
                                value={item.name}
                                onChange={(e) => change({ name: e.target.value })}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                              />
                            </label>
                          </div>
                          <div className="grid gap-1 text-xs font-semibold text-slate-700 sm:col-span-5">
                            <label htmlFor={`option-item-price-${index}`}>Giá cộng thêm (đ)</label>
                            <CurrencyInput
                              id={`option-item-price-${index}`}
                              required
                              value={Number.isNaN(item.price) ? "" : item.price}
                              onValueChange={(val) => change({ price: val })}
                            />
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                          {item.id ? (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                                item.topping
                                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
                                  : "bg-slate-200/70 text-slate-600 ring-1 ring-inset ring-slate-300/80"
                              }`}
                            >
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              {item.topping ? "Topping · Đã khóa" : "Ghi chú bếp · Đã khóa"}
                            </span>
                          ) : (
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                              <input
                                type="checkbox"
                                checked={item.topping}
                                onChange={(e) => change({ topping: e.target.checked })}
                                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                              />
                              <span
                                className={`rounded-full px-2 py-0.5 ${
                                  item.topping ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                Topping
                              </span>
                            </label>
                          )}

                          {canRemove && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextItems = draft.items.filter((_, i) => i !== index);
                                const nextMax = Math.min(draft.maximum, nextItems.length);
                                const nextMin = Math.min(draft.minimum, nextMax);
                                edit({ ...draft, items: nextItems, minimum: nextMin, maximum: Math.max(1, nextMax) });
                              }}
                              className="!m-0 !min-h-0 inline-flex items-center gap-1.5 rounded-lg border border-rose-200 !bg-rose-50 px-2.5 py-1 text-xs font-semibold !text-rose-700 transition-colors hover:!bg-rose-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              {item.id ? "Ẩn lựa chọn" : "Bỏ dòng"}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="m-0 text-xs text-slate-500">
                  Bỏ dấu Topping cho mức đường, đá. Lựa chọn đã lưu khi ẩn sẽ ngừng hiển thị trên POS nhưng vẫn giữ nguyên công thức &amp; lịch sử đơn cũ.
                </p>

                <button
                  type="button"
                  onClick={() => edit({ ...draft, items: [...draft.items, blank()] })}
                  className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-blue-300 !bg-blue-50/60 text-sm font-semibold !text-blue-700 transition-colors hover:!bg-blue-100/70"
                >
                  + Thêm lựa chọn
                </button>
              </>
            ) : (
              <>
                {product && (
                  <p className="m-0 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    Chọn nhóm bán kèm cho món này. Bỏ chọn tất cả để món không có tùy chọn.
                  </p>
                )}
                {!groups.length && (
                  <p className="m-0 rounded-xl border border-dashed border-slate-200 py-6 text-center text-sm text-slate-500">
                    Chưa có nhóm tùy chọn nào.
                  </p>
                )}

                {confirmHideGroup && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-900">
                    <p className="m-0 font-semibold">Ẩn nhóm tùy chọn &ldquo;{confirmHideGroup.name}&rdquo;?</p>
                    <p className="mt-1 text-xs text-rose-700">
                      Nhóm này sẽ ngừng hiện trên POS và thực đơn mới; công thức BOM và lịch sử đơn cũ vẫn được giữ an toàn.
                    </p>
                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmHideGroup(null)}
                        className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={() => deactivateGroup.mutate(confirmHideGroup.id)}
                        className="inline-flex h-8 items-center rounded-lg !border-0 !bg-rose-600 px-3 text-xs font-semibold !text-white hover:!bg-rose-700"
                      >
                        {deactivateGroup.isPending ? "Đang ẩn…" : "Xác nhận ẩn nhóm"}
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid max-h-[46vh] gap-3 overflow-y-auto pr-1">
                  {groups.map((g) => (
                    <div
                      key={g.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-blue-200"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-slate-900">
                          {product && (
                            <input
                              type="checkbox"
                              checked={selected.includes(g.id)}
                              onChange={(e) =>
                                choose(e.target.checked ? [...selected, g.id] : selected.filter((id) => id !== g.id))
                              }
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                          )}
                          <span>{g.name}</span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                            Chọn {g.minimum}–{g.maximum}
                          </span>
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                            {g.products.length} món
                          </span>
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {g.items.map((i) => (
                          <span
                            key={i.id ?? i.name}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                              i.topping
                                ? "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200/80"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {i.name}
                            {i.price ? <span className="font-semibold text-blue-700">+{formatVnd(i.price)}</span> : null}
                          </span>
                        ))}
                      </div>

                      {!product && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                          <button
                            type="button"
                            onClick={() => start(g)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 !bg-blue-50/70 px-3 text-xs font-semibold !text-blue-700 transition-colors hover:!bg-blue-100"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Sửa nhóm {g.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmHideGroup(g)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 !bg-rose-50/70 px-3 text-xs font-semibold !text-rose-700 transition-colors hover:!bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Ẩn nhóm
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => start()}
                  className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-blue-300 !bg-blue-50/60 text-sm font-semibold !text-blue-700 transition-colors hover:!bg-blue-100/70"
                >
                  + Tạo nhóm tùy chọn
                </button>
              </>
            )}

            {notice && (
              <p role="status" className="m-0 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
                {notice}
              </p>
            )}
            {save.isError && (
              <p role="alert" className="m-0 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                Chưa xác nhận lưu. Kiểm tra lại cấu hình và tải lại trước khi thử tiếp.
              </p>
            )}

            {(draft || product) && (
              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-3">
                {draft && (
                  <button
                    type="button"
                    onClick={() => {
                      edit(undefined);
                      save.reset();
                      notify("");
                    }}
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    Quay lại
                  </button>
                )}
                <button
                  className="primary inline-flex h-10 items-center justify-center rounded-lg !border-0 !bg-[#0070f4] px-5 text-sm font-semibold !text-white shadow-sm transition-colors hover:!bg-blue-700"
                  type="submit"
                >
                  {save.isPending ? "Đang lưu…" : draft ? "Lưu nhóm" : "Lưu cho món"}
                </button>
              </div>
            )}
          </fieldset>
        </form>
      )}
    </Dialog>
  );
}
