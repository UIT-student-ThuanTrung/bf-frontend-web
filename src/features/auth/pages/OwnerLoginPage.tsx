import { AuthInput, AuthLayout } from "@/shared/ui/public-entry/PublicEntry";
import { Button } from "@/shared/ui/Button";
import { MessageBox } from "@/shared/ui/MessageBox";
import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { ArrowRight, TabletSmartphone, Lock, Mail } from "lucide-react";
import { loginOwner, switchTenant, type TenantSummaryResponse } from "@/features/auth/api/auth-api";
import {
  beginOwnerReenrollment, confirmOwnerEnrollment, loginOwnerWithMfa, recoverOwnerMfa, verifyOwnerMfa,
  type OwnerMfaChallenge, type OwnerMfaEnrollment,
} from "@/features/auth/api/owner-mfa-api";
import { OwnerMfaCodes, OwnerMfaTotpInput } from "@/features/auth/components/OwnerMfaFields";
import { env } from "@/shared/config/env";
import { ApiError } from "@/shared/api/client";
import { decodeJwtClaims } from "@/shared/auth/jwt";
import { useAction } from "@/shared/lib/use-action";
import { useLogout } from "@/shared/auth/useLogout";
import { defaultRouteForRole } from "@/shared/auth/roles";
import { getSessionNotice, isSessionActive, startSession } from "@/shared/auth/session";
import { useSession } from "@/shared/auth/useSession";

export function OwnerLoginPage() {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState<OwnerMfaChallenge | null>(null);
  const [recovery, setRecovery] = useState(false);
  const [recoveryToken, setRecoveryToken] = useState<{ challengeToken: string; expiresAt: string } | null>(null);
  const [enrollment, setEnrollment] = useState<OwnerMfaEnrollment | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [backupCode, setBackupCode] = useState("");

  const action = useAction();
  const { logout, pending: loggingOut } = useLogout("/login");
  const [choices, setChoices] = useState<TenantSummaryResponse[]>([]);
  const [selected, setSelected] = useState("");
  const returnPath = from?.startsWith("/") && !from.startsWith("//") ? from : defaultRouteForRole("OWNER");

  const expiresAt = enrollment?.expiresAt ?? recoveryToken?.expiresAt ?? challenge?.expiresAt;
  const setMessage = action.setMessage;
  useEffect(() => {
    if (!expiresAt) return;
    const timeout = window.setTimeout(() => {
      setChallenge(null);
      setRecovery(false);
      setRecoveryToken(null);
      setEnrollment(null);
      setCode("");
      setBackupCode("");
      setMessage("Bước xác thực đã hết hạn. Vui lòng đăng nhập lại.");
    }, Math.max(0, Date.parse(expiresAt) - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [expiresAt, setMessage]);

  if (isSessionActive(session) && choices.length === 0) {
    return <Navigate to={defaultRouteForRole(session.claims.role)} replace />;
  }

  function finishLogin(data: Awaited<ReturnType<typeof loginOwner>>) {
    const claims = decodeJwtClaims(data.accessToken);
    if (data.availableTenants.length === 0) throw new ApiError("Không có gian hàng khả dụng. Vui lòng liên hệ hỗ trợ.", 403);
    if (claims.role !== "OWNER" || claims.tenantId !== data.currentTenant.id
        || !data.availableTenants.some(tenant => tenant.id === data.currentTenant.id)) {
      throw new Error("Ngữ cảnh đăng nhập không hợp lệ.");
    }
    clearMfa();
    if (data.availableTenants.length > 1) {
      setChoices(data.availableTenants);
      setSelected(data.currentTenant.id);
    }
    startSession(data.accessToken, Date.now(), {
      fullName: data.user?.fullName,
      email: data.user?.email ?? email.trim(),
      status: data.user?.status,
      tenantCode: data.currentTenant.tenantCode,
      tenantName: data.currentTenant.tenantName,
      availableTenants: data.availableTenants,
    }, data);
    if (data.availableTenants.length === 1) navigate(returnPath, { replace: true });
  }

  function clearMfa() {
    setChallenge(null);
    setRecovery(false);
    setRecoveryToken(null);
    setEnrollment(null);
    setBackupCodes([]);
    setCode("");
    setBackupCode("");
    action.setMessage("");
  }

  function assertUnexpired(expiresAt: string) {
    if (Date.parse(expiresAt) <= Date.now()) {
      clearMfa();
      throw new Error("Bước xác thực đã hết hạn. Vui lòng đăng nhập lại.");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void action.run(async signal => {
      try {
        if (enrollment) {
          assertUnexpired(enrollment.expiresAt);
          const result = await confirmOwnerEnrollment(enrollment.enrollmentToken, code, signal, true);
          clearMfa();
          setBackupCodes(result.backupCodes);
        } else if (recoveryToken) {
          assertUnexpired(recoveryToken.expiresAt);
          setEnrollment(await beginOwnerReenrollment(recoveryToken.challengeToken, signal));
          setRecoveryToken(null);
        } else if (challenge && recovery) {
          assertUnexpired(challenge.expiresAt);
          const result = await recoverOwnerMfa(challenge.challengeToken, backupCode.trim(), signal);
          clearMfa();
          setRecoveryToken(result);
        } else if (challenge) {
          assertUnexpired(challenge.expiresAt);
          finishLogin(await verifyOwnerMfa(challenge.challengeToken, code, signal));
        } else {
          const request = { email: email.trim(), password };
          const data = env.VITE_OWNER_MFA_ENABLED === "true"
            ? await loginOwnerWithMfa(request, signal)
            : await loginOwner(request, signal);
          if ("status" in data) {
            setChallenge(data);
          } else {
            finishLogin(data);
          }
        }
      } finally {
        setPassword("");
        setCode("");
        setBackupCode("");
      }
    });
  }

  function chooseTenant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void action.run(async signal => {
      if (!session || !choices.some(tenant => tenant.id === selected)) throw new Error("Gian hàng không hợp lệ.");
      if (selected !== session.claims.tenantId) {
        const result = await switchTenant(selected, signal);
        const claims = decodeJwtClaims(result.accessToken);
        if (claims.role !== "OWNER" || claims.subject !== session.claims.subject
            || claims.tenantId !== selected || result.currentTenant.id !== selected) {
          throw new Error("Ngữ cảnh chuyển gian hàng không hợp lệ.");
        }
        startSession(result.accessToken, Date.now(), {
          ...session.profile, tenantCode: result.currentTenant.tenantCode, tenantName: result.currentTenant.tenantName,
        }, undefined, true);
      }
      navigate(returnPath, { replace: true });
    });
  }

  if (isSessionActive(session) && choices.length > 1) {
    return <main className="min-h-screen bg-slate-100 grid place-items-center p-4">
      <form onSubmit={chooseTenant} className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow">
        <h1 className="text-xl font-bold">Chọn gian hàng</h1>
        <label className="block">Gian hàng làm việc
          <select className="mt-1 block w-full rounded border p-2" value={selected}
            onChange={event => setSelected(event.target.value)} disabled={action.busy || loggingOut}>
            {choices.map(tenant => <option key={tenant.id} value={tenant.id}>{tenant.tenantName}</option>)}
          </select>
        </label>
        {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
        <div className="flex gap-3">
          <button disabled={action.busy || loggingOut} className="rounded bg-blue-600 px-4 py-2 text-white">Tiếp tục</button>
          <button type="button" disabled={action.busy || loggingOut} onClick={() => void logout()}>Đăng xuất</button>
        </div>
      </form>
    </main>;
  }

  if (challenge || recoveryToken || enrollment || backupCodes.length > 0) {
    return <main className="min-h-screen bg-slate-100 grid place-items-center p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow">
        <h1 className="text-xl font-bold">Xác thực hai bước</h1>
        {backupCodes.length > 0 ? <OwnerMfaCodes codes={backupCodes} onDone={clearMfa} /> : <>
          {enrollment && <p className="break-all">Nhập khóa thiết lập vào ứng dụng xác thực: <strong>{enrollment.secret}</strong></p>}
          {recoveryToken && <p>Đăng ký lại ứng dụng xác thực để tiếp tục.</p>}
          {recovery && challenge
            ? <label className="block">Mã dự phòng<input type="password" autoComplete="off" required disabled={action.busy}
              className="mt-1 block w-full rounded border p-2" value={backupCode} onChange={event => setBackupCode(event.target.value)} /></label>
            : !recoveryToken && <OwnerMfaTotpInput code={code} onChange={setCode} pending={action.busy} />}
          {action.message && <MessageBox tone="error">{action.message}</MessageBox>}
          <button disabled={action.busy} className="rounded bg-indigo-600 px-4 py-2 text-white">
            {action.busy ? "Đang xác thực…" : "Tiếp tục"}
          </button>
          {challenge && !recovery && <button type="button" disabled={action.busy} className="block text-indigo-700"
            onClick={() => { setCode(""); action.setMessage(""); setRecovery(true); }}>Dùng mã dự phòng</button>}
          {recovery && <p>Nếu không còn mã dự phòng, tính năng tự khôi phục không khả dụng.</p>}
          <button type="button" disabled={action.busy} onClick={clearMfa}>Quay về đăng nhập</button>
        </>}
      </form>
    </main>;
  }

  return (
    <AuthLayout>
      <h1>Đăng nhập quản trị</h1>
      <p>Dùng tài khoản chủ quán để vào trang quản trị.</p>
      <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
        {getSessionNotice() && <p role="status" className="text-sm text-slate-600">{getSessionNotice()}</p>}
        <AuthInput icon={Mail} id="email" name="email" type="email" label="Email" required
          autoComplete="username" placeholder="Nhập địa chỉ email" value={email} onChange={e => setEmail(e.target.value)} />
        <AuthInput icon={Lock} id="password" name="password" type="password" label="Mật khẩu" required
          autoComplete="current-password" placeholder="Nhập mật khẩu" value={password} onChange={e => setPassword(e.target.value)} />
        <div className="text-right"><Link to="/forgot-password" className="entry-link">Quên mật khẩu?</Link></div>
        {action.message && <p role="alert" className="text-sm text-rose-700">{action.message}</p>}
        <Button type="submit" disabled={action.busy} className="entry-cta w-full">
          {action.busy ? "Đang đăng nhập…" : "Đăng nhập"} <ArrowRight size={18} />
        </Button>
      </form>
      <p className="mt-6 text-center text-slate-600">Chưa có cửa hàng? <Link to="/register" className="entry-link">Đăng ký ngay</Link></p>
      <Link to="/device/login" className="mt-6 flex items-center gap-3 border-t pt-5">
        <span className="rounded-xl bg-indigo-50 p-3 text-indigo-700"><TabletSmartphone /></span>
        <div className="mr-auto"><b>Bạn là nhân viên?</b><p className="text-sm text-slate-600">Vào quầy hoặc bếp bằng mã PIN</p></div>
        <ArrowRight className="shrink-0" size={18} />
      </Link>
    </AuthLayout>
  );
}
