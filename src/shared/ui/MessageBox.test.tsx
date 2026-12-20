import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MessageBox } from "./MessageBox";

afterEach(cleanup);

it("lets the user close and reopen a retryable notification inside a dialog", () => {
  const retry = vi.fn();
  render(<dialog open aria-label="Ca làm việc">
    <MessageBox tone="error" action={{ label: "Thử tải lại", run: retry }}>Không tải được ca.</MessageBox>
  </dialog>);
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("alert")).toHaveTextContent("Không tải được ca.");
  fireEvent.click(dialog.getByRole("button", { name: "Đóng thông báo" }));
  expect(dialog.queryByRole("alert")).toBeNull();
  fireEvent.click(dialog.getByRole("button", { name: "Xem lại thông báo" }));
  fireEvent.click(dialog.getByRole("button", { name: "Thử tải lại" }));
  expect(retry).toHaveBeenCalledOnce();
});

it("presents new messages after a previous message has been closed", () => {
  const { rerender } = render(<MessageBox tone="success">Đã đăng ký quầy.</MessageBox>);
  fireEvent.click(screen.getByRole("button", { name: "Đóng thông báo" }));
  expect(screen.queryByRole("status")).toBeNull();
  rerender(<MessageBox tone="success">Đã mở ca.</MessageBox>);
  expect(screen.getByRole("status")).toHaveTextContent("Đã mở ca.");
});
