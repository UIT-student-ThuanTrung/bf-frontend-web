import { Link } from "react-router";
import { ArrowRight, ChefHat, CircleCheck, Monitor, Package, Store, TabletSmartphone } from "lucide-react";
import { deviceLoginPath } from "@/shared/auth/roles";
import { OrderPreview, PosPreview, PublicHeader } from "@/shared/ui/public-entry/PublicEntry";

const areas = [
  { icon: Store, title: "Quản trị cửa hàng", detail: "Thực đơn, nhân viên và báo cáo", to: "/admin/dashboard", color: "bg-indigo-50 text-indigo-700" },
  { icon: Monitor, title: "Quầy bán hàng", detail: "Gọi món, quản lý bàn và tính tiền", to: deviceLoginPath("pos"), color: "bg-emerald-50 text-emerald-700" },
  { icon: ChefHat, title: "Bếp & pha chế", detail: "Nhận món và cập nhật tiến độ", to: deviceLoginPath("kds"), color: "bg-orange-50 text-orange-700" },
];

const workflow = [
  { icon: Monitor, color: "bg-indigo-50 text-indigo-700", title: "Gọi món nhanh ngay tại bàn", text: "Ghi món theo bàn, thêm yêu cầu riêng của khách và gửi thẳng xuống bếp." },
  { icon: ChefHat, color: "bg-orange-50 text-orange-700", title: "Ra món đúng lúc, đúng ý khách", text: "Bếp thấy rõ ghi chú từng món. Nhân viên phục vụ dễ dàng theo dõi món nào đã sẵn sàng." },
  { icon: CircleCheck, color: "bg-emerald-50 text-emerald-700", title: "Tính tiền gọn, doanh thu rõ", text: "Thu ngân đối chiếu đơn ngay tại quầy. Chủ quán nắm doanh thu từng chi nhánh." },
];

export function LandingPage() {
  return (
    <div className="bf-entry">
      <PublicHeader page="home" />
      <main>
        <section className="entry-hero">
          <div className="entry-width grid items-center lg:grid-cols-[46%_54%]">
            <div className="pt-12 lg:py-16">
              <div className="entry-kicker">Quản lý quán ăn &amp; cà phê</div>
              <h1>Từ lúc gọi món<br /><span>đến khi tính tiền.</span></h1>
              <p className="max-w-[525px] leading-relaxed text-slate-600 sm:text-lg">
                Ghi món tại bàn, chuyển đơn xuống bếp và theo dõi doanh thu từng chi nhánh trên BF F&amp;B.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/register" className="entry-cta">Đăng ký cửa hàng <ArrowRight size={18} /></Link>
                <Link to="/login" className="entry-cta entry-secondary">Đăng nhập</Link>
              </div>
            </div>
            <div className="entry-tablet"><PosPreview /></div>
          </div>
        </section>
        <section id="vai-tro" className="entry-width py-9">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold tracking-tight">Bạn làm việc ở đâu?</h2>
            <Link className="entry-link flex items-center gap-2" to="/device/setup"><TabletSmartphone size={18} />Thiết lập thiết bị mới</Link>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            {areas.map(({ icon: Icon, title, detail, to, color }) => (
              <Link key={to} to={to} className="flex items-center gap-3 rounded-2xl border border-slate-200 p-4 transition hover:border-indigo-400 hover:shadow-md xl:p-6">
                <span className={`rounded-xl p-3 ${color}`}><Icon /></span>
                <div className="mr-auto"><h3 className="text-lg font-bold">{title}</h3><p className="text-sm text-slate-600">{detail}</p></div>
                <ArrowRight size={18} className="shrink-0 text-slate-500" />
              </Link>
            ))}
          </div>
        </section>
        <section id="tinh-nang" className="entry-width border-t py-12">
          <div className="entry-kicker">Tính năng · Bán hàng tại quán</div>
          <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-5xl">Phối hợp nhịp nhàng <span>từ quầy đến bếp</span></h2>
          <div className="my-9 grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
            <div className="flex justify-center rounded-3xl bg-indigo-50 px-3 py-8 sm:px-8"><OrderPreview /></div>
            <ol className="space-y-8">
              {workflow.map(({ icon: Icon, color, title, text }) => (
                <li key={title} className="flex items-start gap-4">
                  <span className={`rounded-xl p-3 ${color}`}><Icon /></span>
                  <div><h3 className="mb-2 text-xl font-bold">{title}</h3><p className="leading-relaxed text-slate-600">{text}</p></div>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex items-start gap-4 border-t pt-6">
            <span className="rounded-xl bg-indigo-50 p-3 text-indigo-700"><Package /></span>
            <div><h3 className="text-lg font-bold">Chủ động chuẩn bị nguyên liệu</h3><p className="text-slate-600">Theo dõi tồn kho và định lượng từng món để lên kế hoạch nhập hàng sát nhu cầu.</p></div>
          </div>
        </section>
      </main>
    </div>
  );
}
