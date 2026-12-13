import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Dialog } from "@/shared/ui/Dialog";
afterEach(cleanup);
it("sau mutation ẩn dòng, dialog trả focus về heading có khai báo thay vì body", () => {
  function Page() {
    const [visible, setVisible] = useState(true); const [open, setOpen] = useState(false);
    return <section><h1 tabIndex={-1} data-dialog-return-focus>Danh mục</h1>{visible && <button onClick={() => setOpen(true)}>Chi tiết</button>}{open && <Dialog title="Sửa" onClose={() => setOpen(false)}><button onClick={() => { setVisible(false); setOpen(false); }}>Ẩn dòng</button></Dialog>}</section>;
  }
  render(<Page />); const trigger = screen.getByRole("button", { name: "Chi tiết" }); trigger.focus(); fireEvent.click(trigger); fireEvent.click(screen.getByRole("button", { name: "Ẩn dòng" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); expect(screen.getByRole("heading", { name: "Danh mục" })).toHaveFocus();
});
