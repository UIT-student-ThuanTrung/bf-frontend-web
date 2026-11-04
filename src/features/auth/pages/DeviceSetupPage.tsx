import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { resolveTenant } from "@/features/auth/api/auth-api";
import { ApiError } from "@/shared/api/client";
import { getDeviceConfig, saveDeviceConfig } from "@/shared/device/device-config";

// Mã gian hàng theo quy ước: chữ thường không dấu, số và dấu gạch ngang, 4–30 ký tự.
const TENANT_CODE_PATTERN = /^[a-z0-9-]{4,30}$/;

export function DeviceSetupPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState(() => getDeviceConfig()?.tenantCode ?? "");
  const [validationError, setValidationError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (tenantCode: string) => resolveTenant(tenantCode),
    onSuccess: (info) => {
      saveDeviceConfig({ tenantCode: info.tenantCode, tenantId: info.tenantId, tenantName: info.tenantName });
      navigate("/device/login", { replace: true });
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = code.trim().toLowerCase();
    if (!TENANT_CODE_PATTERN.test(normalized)) {
      setValidationError("Mã gian hàng chỉ gồm chữ thường, số và dấu gạch ngang (4–30 ký tự).");
      return;
    }
    setValidationError(null);
    mutation.mutate(normalized);
  }

  const apiMessage = mutation.error instanceof ApiError ? mutation.error.message : null;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-12 px-4">
      <div className="mx-auto w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Thiết lập thiết bị</h1>
        <p className="mt-1 text-sm text-slate-600">
          Nhập mã gian hàng một lần duy nhất để thiết bị này làm việc đúng cửa hàng.
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="tenant-code" className="block text-sm font-medium text-slate-700">
              Mã gian hàng
            </label>
            <input
              id="tenant-code"
              name="tenantCode"
              required
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="ví dụ: trasuatac"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {(validationError || apiMessage) && (
            <p role="alert" className="text-sm text-rose-600">
              {validationError ?? apiMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={mutation.isPending}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending ? "Đang kiểm tra…" : "Tiếp tục"}
          </button>
        </form>
      </div>
    </div>
  );
}
