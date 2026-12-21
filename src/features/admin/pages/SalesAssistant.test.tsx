import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { endSession, startSession } from "@/shared/auth/session";
import { branchA, defaultInventoryResponse, inventoryView, json, mockInventory, token } from "@/test/inventory-fixtures";
import { SalesAssistant } from "./SalesAssistant";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

it("uses explicit submit and displays a server answer, criteria and history", async () => {
  startSession(token({ branch_id: branchA }));
  const result = { question: "Doanh thu hôm nay?", status: "ANSWER", askedAt: "2026-12-20T10:00:00Z",
    message: "Theo kỳ bán", from: "2026-12-20", to: "2026-12-20",
    results: [{ criterion: "Doanh thu sau hoàn", unit: "đ", answer: "150.000 đ", points: [{ label: "Thu", value: 150000 }] }] };
  let posts = 0;
  mockInventory(async (url, init) => {
    if (!url.endsWith("/sales/questions")) return defaultInventoryResponse(url, init);
    if (init?.method === "POST") { posts++; return json(result); }
    return json(posts ? [result] : []);
  });
  inventoryView(<SalesAssistant scope="a" />);
  fireEvent.change(screen.getByLabelText("Câu hỏi của bạn"), { target: { value: result.question } });
  expect(posts).toBe(0);
  fireEvent.click(screen.getByText("Hỏi trợ lý"));
  await screen.findByText(/Doanh thu hôm nay/);
  expect(screen.getAllByText("150.000 đ").length).toBe(2);
  expect(posts).toBe(1);
});

it("does not make up data or automatically repeat a rate limited question", async () => {
  startSession(token({ branch_id: branchA }));
  let posts = 0;
  mockInventory(async (url, init) => {
    if (!url.endsWith("/sales/questions")) return defaultInventoryResponse(url, init);
    if (init?.method === "POST") { posts++; return json(null, 429); }
    return json([]);
  });
  inventoryView(<SalesAssistant scope="b" />);
  fireEvent.click(screen.getByText(/Hôm nay món nào/));
  fireEvent.click(screen.getByText("Hỏi trợ lý"));
  await screen.findByText(/Đã đạt giới hạn/);
  expect(posts).toBe(1);
});
