import { Plus, ImageOff, Image, Utensils } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ProductPhoto } from "@/features/catalog/ProductPhoto";
import { getSessionEpoch } from "@/shared/auth/session";
import { formatVnd } from "@/shared/lib/format";
import { ReadError } from "@/shared/ui/ReadFeedback";
import { clearItem, readItem, rememberItem } from "../api/itemDraft";
import { menu, menuOptions, type Command, type Ticket } from "../api/tickets";
import "./order-menu.css";

type Props = { order: Ticket; disabled: boolean; submit: (command: Command) => void };
type Product = Awaited<ReturnType<typeof menu>>[number];

function unavailable(reason?: string) {
  return reason === "OUT_OF_STOCK" ? "Hết món" : reason === "OUT_OF_HOURS" ? "Ngoài giờ bán" : "Tạm ngưng";
}

export function OrderMenu({ order, disabled, submit, readOnly }: Omit<Props, "order"> & { order?: Ticket; readOnly?: boolean }) {
  const query = useQuery({ queryKey: ["pos-menu", getSessionEpoch()], queryFn: ({ signal }) => menu(signal), retry: false, staleTime: 0 });
  const [search, setSearch] = useState("");
  const [category, filter] = useState("");
  const [photos, showPhotos] = useState(true);
  const [choice, setChoice] = useState(() => ({ version: order?.version, product: "", draft: order && readItem(order) }));

  const [dirty, mark] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const last = useRef<HTMLButtonElement | null>(null);
  const products = query.data ?? [];
  const selected = products.find(p => choice.product ? p.id === choice.product :
    p.variants.some(v => v.isActive && v.id === choice.draft?.variantId));
  const selectedId = selected?.id;
  if (choice.version !== order?.version) {
    setChoice({ version: order?.version, product: "", draft: order && readItem(order) });
    mark(false);
  }
  useEffect(() => {
    if (readOnly) return;
    const target = selectedId ? panel.current : grid.current;
    if (!target) return;
    target.scrollIntoView?.({ block: "nearest" });
    if (selectedId) { target.scrollTop = 0; target.focus({ preventScroll: true }); }
    else last.current?.focus({ preventScroll: true });
  }, [selectedId, readOnly]);
  function pick(product?: Product, button?: HTMLButtonElement) {
    if (!order || readOnly) return;
    if (product && product.id === selectedId) {
      panel.current?.scrollIntoView?.({ block: "nearest" });
      return;
    }
    if ((dirty || choice.draft) && !window.confirm("Bỏ lựa chọn chưa thêm vào đơn?")) return;
    if (button) last.current = button;
    clearItem(order);
    mark(false);
    const sizes = product?.variants.filter(v => v.isActive);
    if (sizes?.length === 1) rememberItem(order, sizes[0].id, [], "1");
    setChoice({ version: order.version, product: product?.id ?? "", draft: undefined });
  }
  if (query.isError) return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <p>Đang tải thực đơn…</p>;
  const categories = new Map(products.filter(p => p.categoryId).map(p => [p.categoryId, p.categoryName]));
  const items = products.filter(p => (!category || p.categoryId === category) &&
    p.productName.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi").trim()));
  return <div className="order-picker">
    <div className="picker-layout" data-detail={!!selected && !readOnly}>
      <div className="picker-list" ref={grid}>
        <div className="picker-tools">
          <h3>Thực đơn</h3>
          <input type="search" aria-label="Tìm món" placeholder="Tìm món…" value={search} onChange={e => setSearch(e.target.value)} />
          <button type="button" onClick={() => showPhotos(!photos)}>
            {photos ? <ImageOff size={18} /> : <Image size={18} />}{photos ? "Ẩn ảnh" : "Hiện ảnh"}
          </button>
        </div>
        {!!categories.size && <div className="desk-categories" role="group" aria-label="Nhóm món">
          <button aria-pressed={!category} onClick={() => filter("")}>Tất cả</button>
          {Array.from(categories, ([id, name]) => <button type="button" key={id}
            aria-pressed={category === id} onClick={() => filter(id ?? "")}>{name || "Khác"}</button>)}
        </div>}
        {readOnly && <strong>Thực đơn chỉ xem</strong>}
        <div className="picker-grid">
          {!items.length && <p>Không có món phù hợp.</p>}
          {items.map(p => {
            const sizes = p.variants.filter(v => v.isActive);
            const active = p.isAvailable && p.status === "ACTIVE" && sizes.length > 0;
            return <button key={p.id} type="button" disabled={!order || readOnly || disabled || query.isFetching || !active}
              aria-pressed={p.id === selectedId} onClick={e => pick(p, e.currentTarget)}>
              {photos && <span className="desk-photo"><Utensils aria-hidden="true" /><ProductPhoto url={p.imageUrl} /></span>}
              {active && !readOnly && <Plus className="desk-plus" aria-hidden="true" />}
              <span className="desk-label">{p.productName}
                {!active ? <small>{unavailable(p.unavailableReason || p.status)}</small> :
                  sizes.length === 1 ? <small>{sizes[0].sizeName} · {formatVnd(sizes[0].basePrice)}</small> :
                  <small>Từ {formatVnd(Math.min(...sizes.map(v => v.basePrice)))} · {sizes.length} cỡ</small>}
              </span>
            </button>;
          })}
        </div>
      </div>
      <div className="picker-panel" ref={panel} tabIndex={-1} role="region" aria-label="Tùy chỉnh món">
        {selected && order ? <>
          <div className="picker-title">
            {photos && <ProductPhoto url={selected.imageUrl} />}
            <strong>{selected.productName}</strong>
            <button type="button" disabled={disabled} onClick={() => pick()}>← Thực đơn</button>
          </div>
          {choice.draft && <p role="status">Có lựa chọn chưa đồng bộ. Kiểm tra món và nhập lại ghi chú trước khi thêm.
            <button type="button" disabled={disabled} onClick={() => pick()}>Bỏ lựa chọn</button></p>}
          {selected.isAvailable && selected.status === "ACTIVE" ?
            <Customize key={selected.id + order.version} product={selected} order={order} submit={submit}
              disabled={!!readOnly || disabled || query.isFetching} changed={() => mark(true)} /> :
            <p role="status">{unavailable(selected.unavailableReason || selected.status)}</p>}
        </> : <p className="picker-empty">Chọn món để xem kích cỡ, topping và ghi chú.</p>}
      </div>
    </div>
  </div>;
}

function Customize({ product, order, disabled, submit, changed }: Props & { product: Product; changed: () => void }) {
  const [draft] = useState(() => readItem(order));
  const sizes = product.variants.filter(v => v.isActive);
  const [size, setSize] = useState(draft?.variantId ?? (sizes.length === 1 ? sizes[0].id : ""));
  const variant = sizes.find(v => v.id === size);
  const [selected, choose] = useState<string[]>(draft?.options ?? []);
  const [quantity, change] = useState(draft?.quantity ?? "1");
  const options = useQuery({ queryKey: ["pos-options", getSessionEpoch(), product.id],
    queryFn: ({ signal }) => menuOptions(product.id, signal), retry: false, gcTime: 0 });
  if (options.isError) return <ReadError error={options.error} retry={() => void options.refetch()} />;
  if (!options.data) return <p role="status">Đang tải tùy chọn…</p>;
  if (!options.data.available) return <p role="status">{unavailable(options.data.unavailableReason)}</p>;
  const groups = options.data.groups.map(g => ({ ...g, count: g.items.filter(i => selected.includes(i.id)).length }))
    .sort((a,b) => Number(b.required) - Number(a.required));
  const valid = groups.every(g => (!g.required && g.count === 0) ||
    (g.count >= g.minSelect && g.count <= g.maxSelect)) &&
    groups.reduce((sum, g) => sum + g.count, 0) === selected.length && selected.length <= 100;
  const extra = groups.flatMap(g => g.items).reduce((sum, item) =>
    sum + (selected.includes(item.id) ? item.priceDelta : 0), 0);
  const amount = variant && Number.isSafeInteger(+quantity) && +quantity > 0 ? (variant.basePrice + extra) * +quantity : undefined;
  const blocked = disabled || options.isFetching || !valid || amount === undefined;
  function update(nextSize: string, next: string[], qty: string) {
    changed();
    setSize(nextSize);
    choose(next);
    change(qty);
    if (nextSize) rememberItem(order, nextSize, next, qty);
  }
  return <form onSubmit={event => {
    event.preventDefault();
    if (blocked || !variant) return;
    const note = String(new FormData(event.currentTarget).get("note") ?? "").trim();
    submit({ kind: "items", tableId: order.tableId, orderId: order.orderId, shiftId: order.shiftId,
      version: order.version, key: crypto.randomUUID(), body: { variantId: variant.id, optionItemIds: selected,
        quantity: Number(quantity), note: note || undefined } });
  }}>
    <div className="picker-options">
      <fieldset disabled={disabled || options.isFetching}>
        <legend>Kích cỡ · {variant ? variant.sizeName : "Chọn một cỡ"}</legend>
        <div className="picker-row">{sizes.map(v => <button type="button" key={v.id} aria-pressed={size === v.id}
          onClick={() => update(v.id, selected, quantity)}>{v.sizeName} · {formatVnd(v.basePrice)}</button>)}</div>
      </fieldset>
      {groups.map(g => <fieldset key={g.id} disabled={disabled || options.isFetching}>
        <legend>{g.name} · {g.required ? "Bắt buộc" : "Tùy chọn"} · Chọn {g.minSelect}–{g.maxSelect}</legend>
        {g.items.map(i => <label key={i.id}><input type="checkbox" checked={selected.includes(i.id)}
          disabled={!selected.includes(i.id) && (g.count >= g.maxSelect || selected.length >= 100)}
          onChange={e => update(size, e.target.checked ? [...selected, i.id] : selected.filter(id => id !== i.id), quantity)} />
          {i.name} · {i.priceDelta.toLocaleString("vi-VN")} đ</label>)}
        {g.required && g.items.length < g.minSelect && <p role="alert">Không đủ tùy chọn đang bán.</p>}
      </fieldset>)}
      <div className="picker-row">
        <button type="button" aria-label="Giảm số lượng" disabled={disabled || +quantity <= 1}
          onClick={() => update(size, selected, String(+quantity - 1))}>−</button>
        <label>Số lượng<input type="number" name="quantity" min="1" step="1" required value={quantity}
          disabled={disabled} onChange={e => update(size, selected, e.target.value)} /></label>
        <button type="button" aria-label="Tăng số lượng" disabled={disabled}
          onClick={() => update(size, selected, String(+quantity + 1))}>+</button>
      </div>
      <label>Ghi chú<input name="note" maxLength={200} disabled={disabled} onChange={changed} /></label>
    </div>
    <button className="primary" disabled={blocked}>Thêm vào đơn
      <span aria-live="polite">{amount === undefined ? variant ? "Nhập số lượng" : "Chọn kích cỡ" : formatVnd(amount)}</span></button>
  </form>;
}
