import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/client";
import type { components } from "@/shared/api/generated/schema";
import { getSessionEpoch } from "@/shared/auth/session";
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
  const query = useQuery({ queryKey: key, gcTime: 0, retry: false, refetchOnWindowFocus: false,
    queryFn: ({signal}) => apiClient<Group[]>(groupsPath, { signal }) });
  const [draft, edit] = useState<Definition>();
  const [original, setOriginal] = useState<Group>();
  const [chosen, choose] = useState<string[]>();
  const [notice, notify] = useState("");
  const groups = query.data ?? [];
  const previous = groups.filter(g => product && g.products.includes(product.id)).map(g => g.id);
  const selected = chosen ?? previous;
  const save = useMutation({
    mutationFn: async () => {
      if (draft) {
        const { name, minimum, maximum, items } = draft;
        return apiClient<string>(original ? groupsPath + "/" + original.id : groupsPath,
          {method: original ? "PUT" : "POST", body: { name, minimum, maximum, items }});
      }
      if (!product) throw new Error();
      return apiClient<string>(base + "/" + product.id + "/option-groups",
        { method: "PUT", body: { previous, groups: selected } });
    },
    onSuccess: async id => {
      void client.invalidateQueries({queryKey: ["pos-options"]});
      if (!draft) { close(); return; }
      if (product && !original) choose([...selected, id]);
      edit(undefined);
      notify(product ? "Đã lưu nhóm. Nhấn Lưu cho món để áp dụng lựa chọn." : "Đã lưu nhóm tùy chọn.");
      await query.refetch();
    },
  });
  function start(group?: Group) {
    save.reset(); notify(""); setOriginal(group); edit(group ?? empty());
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    if (draft) {
      const names = draft.items.map(i => i.name.trim().toLowerCase());
      if (!draft.name.trim() || names.includes("") || new Set(names).size !== names.length) {
        notify("Nhập tên nhóm và tên từng lựa chọn, không trùng nhau."); return;
      }
      if (draft.minimum > draft.maximum || draft.maximum > draft.items.length) {
        notify("Số tối thiểu không được vượt tối đa. Số tối đa không vượt số lựa chọn."); return;
      }
    }
    notify(""); save.mutate();
  }
  return <Dialog title={draft ? (original ? "Sửa nhóm tùy chọn" : "Tạo nhóm tùy chọn") :
    product ? "Tùy chọn · " + product.productName : "Nhóm tùy chọn"} onClose={close} busy={save.isPending}>
    {query.isError ? <p role="alert">Không tải được cấu hình. Đóng và thử lại.</p> :
      query.isFetching ? <p role="status">Đang tải nhóm…</p> :
      <form onSubmit={submit}>
        <fieldset disabled={save.isPending} className="grid min-w-0 gap-3">
          {draft ? <>
            {original && <p>Thay đổi sẽ áp dụng cho {original.products.length} món đang dùng nhóm này.</p>}
            <label>Tên nhóm<input required maxLength={80} value={draft.name} onChange={e => edit({...draft,name:e.target.value})}/></label>
            <div className="grid grid-cols-2 gap-3">
              <label>Chọn tối thiểu<input type="number" min={0} required value={Number.isNaN(draft.minimum) ? "" : draft.minimum} onChange={e => edit({...draft,minimum:e.target.valueAsNumber})}/></label>
              <label>Chọn tối đa<input type="number" min={1} required value={Number.isNaN(draft.maximum) ? "" : draft.maximum} onChange={e => edit({...draft,maximum:e.target.valueAsNumber})}/></label>
            </div>
            <p className="text-sm">Tối thiểu 0 cho phép bỏ qua. Tối đa 1 để chỉ chọn một.</p>
            {draft.items.map((item,index) => {
              const change = (patch: Partial<typeof item>) => edit({...draft,items:draft.items.map((v,i)=> i===index ? {...v,...patch} : v)});
              return <div key={item.id ?? index} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
                <label>Tên lựa chọn {index+1}<input required maxLength={80} value={item.name} onChange={e=>change({name:e.target.value})}/></label>
                <label>Giá cộng thêm (đ)<input type="number" required min={0} max={99999999999999} value={Number.isNaN(item.price) ? "" : item.price} onChange={e=>change({price:e.target.valueAsNumber})}/></label>
                <label><input type="checkbox" disabled={!!item.id} checked={item.topping} onChange={e=>change({topping:e.target.checked})}/> Topping</label>
                {!item.id && draft.items.length>1 && <button type="button" onClick={()=>edit({...draft,items:draft.items.filter((_,i)=>i!==index)})}>Bỏ dòng</button>}
              </div>;
            })}
            <p className="text-sm">Bỏ dấu Topping cho mức đường, đá. Lựa chọn đã lưu được giữ để bảo toàn công thức.</p>
            <button type="button" onClick={()=>edit({...draft,items:[...draft.items,blank()]})}>+ Thêm lựa chọn</button>
            <button type="button" onClick={()=>{edit(undefined);save.reset();notify("");}}>Quay lại</button>
          </> : <>
            {product && <p>Chọn nhóm bán kèm. Bỏ chọn tất cả để món không có tùy chọn.</p>}
            {!groups.length && <p>Chưa có nhóm tùy chọn.</p>}
            {groups.map(g=><div key={g.id} className="rounded-xl border border-slate-200 p-3">
              <label className="font-semibold">{product && <input type="checkbox" checked={selected.includes(g.id)}
                onChange={e=>choose(e.target.checked ? [...selected,g.id] : selected.filter(id=>id!==g.id))}/>} {g.name}</label>
              <p className="text-sm">Chọn {g.minimum}–{g.maximum} · {g.products.length} món</p>
              <p className="my-2 break-words text-sm">{g.items.map(i=>i.name+(i.price ? " +"+formatVnd(i.price) : "")).join(" · ")}</p>
              {!product && <button type="button" onClick={()=>start(g)}>Sửa nhóm {g.name}</button>}
            </div>)}
            <button type="button" onClick={()=>start()}>+ Tạo nhóm tùy chọn</button>
          </>}
          {notice && <p role="status">{notice}</p>}
          {save.isError && <p role="alert">Chưa xác nhận lưu. Kiểm tra lại cấu hình và tải lại trước khi thử tiếp.</p>}
          {(draft || product) && <button className="primary" type="submit">{save.isPending ? "Đang lưu…" : draft ? "Lưu nhóm" : "Lưu cho món"}</button>}
        </fieldset>
      </form>}
  </Dialog>;
}
