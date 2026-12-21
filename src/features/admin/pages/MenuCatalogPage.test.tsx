import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { bodyOf, branchA, inventoryView, json, mockInventory, otherId, receiptId, tenantId, token } from "@/test/inventory-fixtures";
import { MenuCatalogPage } from "./MenuCatalogPage";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

// MOCK: existing Catalog data and successful PUT. No real product changes.
it.each([null, "/menu-cafe.jpg#flan", ""])("preserves, replaces or removes a photo on edit (%s)", async replacement => {
  startSession(token({ role: "OWNER", branch_id: branchA, sub: otherId }));
  const product = { id: receiptId, tenantId, categoryId: otherId, categoryName: "Bánh", productCode: "BA",
    productName: "Bánh A", price: 32000, unit: "Phần", variants: [], status: "ACTIVE", isTopping: false,
    imageUrl: "https://images.example.invalid/a.jpg" };
  const writes: Record<string, unknown>[] = [];
  mockInventory(async (url, opts) => {
    if (new URL(url).pathname.endsWith("/categories")) return json([{ id: otherId, categoryName: "Bánh", status: "ACTIVE" }]);
    if (opts?.method === "PUT") { writes.push(bodyOf(opts)); return json(product); }
    return json([product]);
  });
  inventoryView(<MenuCatalogPage />);
  fireEvent.click(await screen.findByText("Sửa"));
  const picker = screen.getByLabelText(/Ảnh món/);
  expect(picker).toHaveValue(product.imageUrl);
  for (const image of document.querySelectorAll("img")) fireEvent.error(image);
  expect(document.querySelectorAll("img")).toHaveLength(0);
  if (replacement !== null) fireEvent.change(picker, { target: { value: replacement } });
  fireEvent.click(screen.getByText("Lưu thay đổi"));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0].imageUrl).toBe(replacement === null ? product.imageUrl : replacement || undefined);
});
