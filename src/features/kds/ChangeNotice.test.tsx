import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ChangeNotice, lineStyle } from "./ChangeNotice";

describe("US29 kitchen line changes", () => {
  afterEach(cleanup);

  it("renders only changed lines and preserves a single notice after reconnect", () => {
    const line = { status: "QUEUED" as const };
    const view = render(<ChangeNotice item={line} />);
    expect(view.container).toBeEmptyDOMElement();
    const updated = { ...line, modified: true };
    expect(lineStyle(updated)).not.toBe(lineStyle(line));
    view.rerender(<ChangeNotice item={updated} />);
    view.rerender(<ChangeNotice item={{ ...updated }} />);
    expect(screen.getAllByText(/Đã sửa/)).toHaveLength(1);
  });

  it("cancellation overrides modification and stays visible after acknowledgement", () => {
    const item = { status: "CANCELLED" as const, modified: true, cancelReason: "OUT_OF_STOCK" };
    const { rerender } = render(<ChangeNotice item={item} />);
    expect(screen.getByText(/Dừng chế biến · Hết món/)).toBeVisible();
    expect(screen.queryByText(/Đã sửa/)).not.toBeInTheDocument();
    const ack = { ...item, alertAcknowledgedAt: "2026-12-14T00:00:00Z" };
    rerender(<ChangeNotice item={ack} />);
    expect(screen.getByText(/Đã xác nhận cảnh báo/)).toBeVisible();
    expect(screen.getByText(/Dừng chế biến/)).toBeVisible();
    expect(lineStyle(ack)).toEqual(lineStyle(item));
  });

  it("does not echo unrecognized free text from older cancellation records", () => {
    render(<ChangeNotice item={{ status: "CANCELLED", cancelReason: "legacy-text" }} />);
    expect(screen.queryByText(/legacy-text/)).not.toBeInTheDocument();
  });
});
