import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Pagination } from "@/shared/ui/ReadFeedback";

afterEach(cleanup);
it("pagination trong form không gửi PIN/approval ngoài ý muốn", () => {
  const submitted = vi.fn(); const change = vi.fn();
  render(<form onSubmit={event => { event.preventDefault(); submitted(); }}><Pagination page={0} last={false} total={40} busy={false} change={change} /></form>);
  fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
  expect(change).toHaveBeenCalledWith(1); expect(submitted).not.toHaveBeenCalled();
});
