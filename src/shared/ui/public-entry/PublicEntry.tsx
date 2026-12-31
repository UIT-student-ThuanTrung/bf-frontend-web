import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ArrowLeft, Clock, type LucideIcon } from "lucide-react";
import { Input, type InputProps } from "@/shared/ui/Input";
import "./public-entry.css";

type Page = "home" | "login" | "register";

export function PublicHeader({ page }: { page: Page }) {
  const home = page === "home";
  return (
    <header className="border-b border-slate-200 bg-white">
      <nav className="entry-width flex min-h-[72px] items-center gap-3 sm:gap-7 lg:min-h-[86px]" aria-label="Điều hướng chính">
        <Link to="/" className="mr-auto flex items-center gap-2 text-lg font-bold tracking-tight sm:text-2xl">
          <span className="entry-logo">BF</span>
          <span className={home ? "hidden min-[420px]:inline" : ""}>BF F&amp;B</span>
        </Link>
        {home ? (
          <div className="mr-auto hidden gap-8 font-medium lg:flex">
            <a href="#tinh-nang">Tính năng</a>
            <a href="#vai-tro">Truy cập theo vai trò</a>
          </div>
        ) : (
          <Link to="/" className="flex items-center gap-2"><ArrowLeft size={16} /> Trang chủ</Link>
        )}
        {home && <Link to="/login" className="font-semibold">Đăng nhập</Link>}
        <Link to={page === "register" ? "/login" : "/register"}
          className={home ? "entry-cta" : "entry-cta entry-secondary hidden sm:inline-flex"}>
          {page === "register" ? "Đăng nhập" : "Đăng ký cửa hàng"}
        </Link>
      </nav>
    </header>
  );
}

export function PosPreview() {
  return <img className="w-full" width="770" height="575" src="/entry/pos.png"
    alt="Màn hình bán hàng minh họa đơn Bàn 06 gồm ba món, tổng cộng 115.000 đ" />;
}

const dishes = [
  { photo: "coffee", name: "Cà phê sữa", note: "Ít đá", price: "32.000 đ" },
  { photo: "matcha", name: "Matcha latte", note: "50% đường", price: "48.000 đ" },
  { photo: "croissant", name: "Croissant", note: "", price: "35.000 đ" },
];

export function OrderPreview({ paid = false }: { paid?: boolean }) {
  return (
    <figure className="entry-ticket" aria-label="Đơn hàng minh họa">
      <figcaption className="mb-4 flex items-center justify-between">
        <strong className="text-xl sm:text-2xl">Bàn 06</strong>
        <span className={`rounded-full px-3 py-2 text-xs font-semibold ${paid ? "bg-emerald-50 text-emerald-800" : "bg-orange-50 text-orange-800"}`}>
          {paid ? "Đã thanh toán" : "Đang làm"}
        </span>
      </figcaption>
      {dishes.map(dish => (
        <div key={dish.photo} className="flex items-center gap-3 border-t border-slate-100 py-3 sm:gap-5">
          <img src={`/entry/${dish.photo}.jpg`} width="60" height="60" alt="" className="w-11 rounded-xl sm:w-[60px]" />
          <div className="mr-auto"><strong>{dish.name}</strong><p className="text-sm text-slate-600">{dish.note}</p></div>
          <b>{paid ? dish.price : "× 1"}</b>
        </div>
      ))}
      <div className="flex items-center justify-between border-t-2 border-dashed pt-4 font-bold">
        {paid ? <>Tiền mặt <span className="text-2xl text-indigo-700">115.000 đ</span></>
          : <>3 món <span className="flex items-center gap-2 text-indigo-700"><Clock size={18} />09:42</span></>}
      </div>
    </figure>
  );
}

const slides = [
  ["Bán hàng tại quầy", "Quầy ghi món.", "Bếp nhận ngay.", "Chọn món theo bàn, ghi chú khẩu vị và chuyển đơn đến đúng khu vực chế biến."],
  ["Bếp & pha chế", "Bếp xem từng món,", "đọc từng ghi chú.", "Cà phê ít đá, matcha giảm đường. Nhân viên xem yêu cầu theo từng món và cập nhật tiến độ trên màn hình bếp."],
  ["Thanh toán", "Tính tiền theo bàn,", "theo dõi doanh thu.", "Thu ngân kiểm tra các món trước khi nhận tiền. Chủ quán theo dõi doanh thu và các khoản thu chi."],
];

function Showcase({ initial }: { initial: number }) {
  const [slide, setSlide] = useState(initial);
  const [category, title, accent, description] = slides[slide];
  return (
    <aside className="entry-showcase" aria-label="Tính năng cửa hàng">
      <div key={category} aria-live="polite" className="entry-slide">
        <div className="entry-kicker">{category}</div>
        <h2>{title}<br /><span>{accent}</span></h2>
        <p className="max-w-[520px] text-lg leading-relaxed text-slate-600">{description}</p>
        <div className="entry-visual">
          {slide === 0 ? <PosPreview /> : <OrderPreview paid={slide === 2} />}
        </div>
      </div>
      <div className="flex justify-center" role="group" aria-label="Chọn minh họa">
        {slides.map(([label], index) => (
          <button type="button" key={label} aria-label={label} aria-pressed={index === slide}
            className="entry-dot" onClick={() => setSlide(index)} />
        ))}
      </div>
    </aside>
  );
}

export function AuthLayout({ step = 0, children }: { step?: 0 | 1 | 2; children: ReactNode }) {
  return (
    <div className="bf-entry">
      <PublicHeader page={step ? "register" : "login"} />
      <main className="entry-auth">
        <div className="entry-width entry-columns">
          <Showcase key={step} initial={step} />
          <section className="entry-panel">{children}</section>
        </div>
      </main>
    </div>
  );
}

export function AuthInput({ icon: Icon, ...props }: InputProps & { icon: LucideIcon }) {
  return (
    <div className="entry-input">
      <Input {...props} />
      <Icon aria-hidden="true" size={18} />
    </div>
  );
}
