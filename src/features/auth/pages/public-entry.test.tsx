import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { response } from "@/test/cp4-fixtures";
import { RegisterPage } from "./RegisterPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keeps registration data while changing previews and validates the second step before submitting", async () => {
  const request = vi.fn(async () => response({ userId: "example", registrationProof: "example-proof" }));
  vi.stubGlobal("fetch", request);
  render(<MemoryRouter><RegisterPage /></MemoryRouter>);
  function fill(label: string, value: string) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  function click(name: string) {
    fireEvent.click(screen.getByRole("button", { name }));
  }
  fill("Họ và tên", "Nguyễn Minh An");
  fill("Email đăng nhập", "an@example.invalid");
  fill("Số điện thoại", "0901234567");
  click("Thanh toán");
  expect(screen.getByLabelText("Họ và tên")).toHaveValue("Nguyễn Minh An");
  click("Tiếp tục");
  await screen.findByLabelText("Tên cửa hàng");
  fill("Tên cửa hàng", "Mộc Coffee");
  fill("Mã cửa hàng", "moc-coffee");
  fill("Mật khẩu quản trị", "Example1!");
  fill("Xác nhận mật khẩu", "Example2!");
  click("Tạo cửa hàng");
  expect(await screen.findByText(/Mật khẩu nhập lại không khớp/)).toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(1);
  click("Quay lại");
  expect(screen.getByLabelText("Email đăng nhập")).toHaveValue("an@example.invalid");
  expect(screen.queryByText(/Mật khẩu nhập lại không khớp/)).not.toBeInTheDocument();
});
