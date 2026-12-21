import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/shared/api/client";
import type { operations } from "@/shared/api/generated/schema";
import { getSessionEpoch } from "@/shared/auth/session";

const privatePath = /^\/api\/v1\/products\/photos\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export async function uploadPhoto(file: File) {
  const body = new FormData();
  body.append("file", file);
  type Result = operations["uploadProductPhoto"]["responses"][201]["content"]["application/json"];
  const photo = await apiClient<NonNullable<Result["data"]>>("/api/v1/products/photos", { method: "POST", body });
  if (!privatePath.test(photo.imageUrl)) throw new Error("Invalid photo response");
  return photo.imageUrl;
}

function Preview({ blob }: { blob: Blob }) {
  const [source, setSource] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    setSource(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return source ? <img src={source} className="size-14 shrink-0 rounded-xl object-cover" alt="Ảnh món" /> : null;
}

function PrivatePhoto({ path }: { path: string }) {
  const slot = useRef<HTMLSpanElement>(null);
  const [visible, show] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (visible || !slot.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) show(true);
    }, { rootMargin: "80px" });
    observer.observe(slot.current);
    return () => observer.disconnect();
  }, [visible]);
  const query = useQuery({
    enabled: visible,
    queryKey: ["menu-photo", getSessionEpoch(), path],
    queryFn: async ({ signal }) => {
      const result = await apiClient(path, { signal, responseMode: "blob", headers: { Accept: "image/jpeg, application/json" } });
      if (result.data.type.split(";")[0] !== "image/jpeg") throw new Error("Invalid photo");
      return result.data;
    },
    retry: false, staleTime: 300000, gcTime: 60000,
  });
  if (query.isError) return null;
  return <span ref={slot} className="inline-block size-14 shrink-0 rounded-xl bg-slate-100">
    {query.data && <Preview blob={query.data} />}
  </span>;
}

export function PhotoUpload({ file, change }: { file?: File; change: (file?: File) => void }) {
  const [error, warn] = useState("");
  return <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
    <label className="block text-sm font-medium">Tải ảnh từ máy
      <input className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:bg-blue-100 file:px-3 file:py-2 file:text-blue-800"
        type="file" accept="image/jpeg,image/png" onChange={event => {
          const selected = event.target.files?.[0];
          event.target.value = "";
          if (!selected) return;
          if (!["image/jpeg", "image/png"].includes(selected.type) || !selected.size || selected.size > 5 * 1024 * 1024) {
            warn("Chọn ảnh JPEG hoặc PNG không rỗng, tối đa 5 MB.");
            return;
          }
          warn("");
          change(selected);
        }} />
    </label>
    <p className="text-xs text-slate-600">JPEG hoặc PNG, tối đa 5 MB và 20 megapixel. Ảnh mới chỉ được tải lên khi lưu món.</p>
    {error && <p role="alert">{error}</p>}
    {file && <div className="flex items-center gap-3 text-sm">
      <Preview key={file.name + file.lastModified} blob={file} />
      <span className="min-w-0 flex-1 break-all">{file.name}</span>
      <button type="button" className="text-blue-700" onClick={() => { warn(""); change(); }}>Bỏ ảnh mới</button>
    </div>}
  </div>;
}


const pictures = [
  ["tiramisu", "Tiramisu"], ["flan", "Bánh flan"], ["croissant", "Croissant"],
  ["coffee", "Cà phê sữa đá"], ["latte", "Cà phê sữa nóng"], ["tea", "Trà trái cây"],
  ["milk-tea", "Trà sữa trân châu"], ["matcha", "Matcha latte"], ["cheesecake", "Bánh phô mai"],
].map(([key, label]) => ({ url: "/menu-cafe.jpg#" + key, label }));

export function ProductPhoto({ url }: { url?: string | null }) {
  const [failed, fail] = useState("");
  if (!url || failed === url) return null;
  if (privatePath.test(url)) return <PrivatePhoto key={url} path={url} />;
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
        {privatePath.test(value) && value !== original && <option value={value}>Ảnh vừa tải lên</option>}
        {original && !pictures.some(p => p.url === original) && <option value={original}>Ảnh hiện có</option>}
        {pictures.map(p => <option key={p.url} value={p.url}>{p.label} · minh họa</option>)}
      </select>
    </label>
  </div>;
}
