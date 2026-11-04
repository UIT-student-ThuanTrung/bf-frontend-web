interface ComingSoonPageProps {
  title: string;
  description?: string;
}

export function ComingSoonPage({ title, description }: ComingSoonPageProps) {
  return (
    <div className="max-w-xl mx-auto mt-16 bg-white border border-slate-200 rounded-xl p-8 text-center shadow-sm">
      <h2 className="text-xl font-bold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm text-slate-600">
        {description ??
          "Màn hình này đang được phát triển. Dữ liệu và thao tác sẽ được bổ sung khi API tương ứng sẵn sàng."}
      </p>
    </div>
  );
}
