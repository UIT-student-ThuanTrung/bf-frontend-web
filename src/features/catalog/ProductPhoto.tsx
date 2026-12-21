import { useState } from "react";

const pictures = [
  ["tiramisu", "Tiramisu"], ["flan", "Bánh flan"], ["croissant", "Croissant"],
  ["coffee", "Cà phê sữa đá"], ["latte", "Cà phê sữa nóng"], ["tea", "Trà trái cây"],
  ["milk-tea", "Trà sữa trân châu"], ["matcha", "Matcha latte"], ["cheesecake", "Bánh phô mai"],
].map(([key, label]) => ({ url: "/menu-cafe.jpg#" + key, label }));

export function ProductPhoto({ url }: { url?: string | null }) {
  const [failed, fail] = useState("");
  if (!url || failed === url) return null;
  const tile = pictures.findIndex(p => p.url === url);
  if (tile >= 0) return <span aria-hidden="true" className="inline-block size-14 shrink-0 rounded-xl"
    style={{ backgroundImage: "url(/menu-cafe.jpg)", backgroundSize: "303% 303%",
      backgroundPosition: (tile % 3) * 50 + "% " + Math.floor(tile / 3) * 50 + "%" }} />;
  if (!/^https:\/\//i.test(url) && !/^\/[a-z0-9_-]/i.test(url)) return null;
  return <img alt="" loading="lazy" referrerPolicy="no-referrer" className="size-14 shrink-0 rounded-xl object-cover"
    src={url} onError={() => fail(url)} />;
}

export function PhotoPicker({ value, original, change }: {
  value: string; original?: string | null; change: (url: string) => void;
}) {
  return <div className="flex items-center gap-3">
    <ProductPhoto url={value} />
    <label className="flex-1 text-sm font-medium">Ảnh món · dùng chung các kích cỡ
      <select className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-3"
        value={value} onChange={event => change(event.target.value)}>
        <option value="">Không dùng ảnh</option>
        {original && !pictures.some(p => p.url === original) && <option value={original}>Ảnh hiện có</option>}
        {pictures.map(p => <option key={p.url} value={p.url}>{p.label} · minh họa</option>)}
      </select>
    </label>
  </div>;
}
