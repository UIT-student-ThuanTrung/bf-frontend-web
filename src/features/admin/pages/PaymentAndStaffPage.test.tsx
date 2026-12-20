import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PaymentAndStaffPage } from "./PaymentAndStaffPage";
import { endSession, startSession } from "@/shared/auth/session";
import {
  bodyOf, branchA, defaultInventoryResponse, failure, inventoryView, json, mockInventory, token,
} from "@/test/inventory-fixtures";

vi.mock("qrcode", () => ({ default: { toDataURL: async () => "data:image/png;base64,AAAA" } }));

afterEach(() => {
  cleanup();
  endSession();
  vi.unstubAllGlobals();
});

it("saves the receiving account before verification and only then allows enabling VietQR", async () => {
  startSession(token({ branch_id: branchA }));
  let settings = {
    cashEnabled: true, vietQrEnabled: false, cardEnabled: false, walletEnabled: false, vatRate: 8,
    bankBin: null as string | null, accountNumber: null as string | null, accountName: null as string | null,
    webhookSecretConfigured: false, vietQrVerifiedAt: null as string | null,
  };
  let providerReady = false;
  const updates: Record<string, unknown>[] = [];
  mockInventory(async (url, options) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/payment-settings")) {
      if (options?.method === "PUT") {
        const input = bodyOf(options);
        updates.push(input);
        settings = { ...settings, ...input };
      }
      return json(settings);
    }
    if (path.endsWith("/vietqr-verification")) {
      if (!providerReady) return failure("VietQR callback connection is not provisioned", 401);
      return json({ reference: "T000000000001", amount: 2000,
        qrCode: "https://vietqr.app/img?acc=00123456&bank=970422&amount=2000&des=SEVQR%20T000000000001",
        expiresAt: new Date(Date.now() + 600_000) });
    }
    if (path.endsWith("/staffs")) return json([]);
    return defaultInventoryResponse(url, options);
  });
  inventoryView(<PaymentAndStaffPage />);
  fireEvent.click(screen.getByRole("button", { name: "Cấu hình Thanh toán VietQR" }));
  const save = await screen.findByRole("button", { name: "Lưu cấu hình thanh toán" });
  const verify = screen.getByRole("button", { name: "Tạo phiên xác minh" });
  const toggle = screen.getByRole("checkbox", { name: "VietQR" });
  await waitFor(() => expect(save).toBeEnabled());
  expect(toggle).toBeDisabled();

  fireEvent.change(screen.getByLabelText("Số tài khoản nhận tiền"), { target: { value: "00123456" } });
  fireEvent.change(screen.getByLabelText("Tên chủ tài khoản"), { target: { value: "CHU CUA HANG" } });
  expect(verify).toBeDisabled();
  fireEvent.click(save);
  await waitFor(() => expect(verify).toBeEnabled());
  expect(updates[0]).toMatchObject({ accountNumber: "00123456", vietQrEnabled: false });

  fireEvent.click(verify);
  expect(await screen.findByText(/Quản trị viên cần kiểm tra kết nối nhận thông báo/)).toBeVisible();
  expect(save).toBeEnabled();
  expect(toggle).toBeDisabled();

  providerReady = true;
  fireEvent.click(verify);
  expect(await screen.findByText("SEVQR T000000000001")).toBeVisible();
  expect(screen.getByText(/Chuyển thử 2\.000/)).toBeVisible();
  expect(screen.getByRole("img", { name: "Mã VietQR xác minh" })).toHaveAttribute("src", expect.stringContaining("amount=2000"));
  const checkCredit = screen.getByRole("button", { name: "Kiểm tra báo có" });
  await waitFor(() => expect(checkCredit).toBeEnabled());
  settings = { ...settings, vietQrVerifiedAt: new Date().toISOString() };
  fireEvent.click(checkCredit);
  await waitFor(() => expect(toggle).toBeEnabled());
  fireEvent.click(toggle);
  fireEvent.click(save);
  await waitFor(() => expect(updates[1]).toMatchObject({ vietQrEnabled: true }));

  fireEvent.change(screen.getByLabelText("Số tài khoản nhận tiền"), { target: { value: "00654321" } });
  expect(toggle).toBeDisabled();
  expect(toggle).not.toBeChecked();
  expect(verify).toBeDisabled();
  fireEvent.click(save);
  await waitFor(() => expect(updates[2]).toMatchObject({ accountNumber: "00654321", vietQrEnabled: false }));
});
