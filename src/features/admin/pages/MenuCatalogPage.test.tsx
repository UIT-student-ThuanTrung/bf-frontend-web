import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { failure, bodyOf, branchA, inventoryView, json, mockInventory, otherId, receiptId, tenantId, token } from "@/test/inventory-fixtures";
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
it("previews locally and persists the returned photo reference only on save", async () => {
  startSession(token({ role: "OWNER", branch_id: branchA, sub: otherId }));
  const imageUrl = "/api/v1/products/photos/" + receiptId;
  const product = { id: otherId, tenantId, imageUrl: "/menu-cafe.jpg#flan", categoryId: otherId, categoryName: "Bánh", productCode: "BA",
    productName: "Bánh A", price: 32000, unit: "Phần", variants: [], status: "ACTIVE", isTopping: false };
  const writes: unknown[] = [];
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL() { return "blob:preview"; }
    static revokeObjectURL() {}
  });
  mockInventory(async (url, opts) => {
    if (url.endsWith("/photos")) {
      writes.push((opts?.body as FormData).get("file"));
      return json({ imageUrl });
    }
    if (new URL(url).pathname.endsWith("/categories")) return json([{ id: otherId, categoryName: "Bánh", status: "ACTIVE" }]);
    if (opts?.method === "PUT") {
      writes.push(bodyOf(opts).imageUrl);
      return writes.length === 2 ? failure("Conflict", 409) : json(product);
    }
    return json([product]);
  });
  inventoryView(<MenuCatalogPage />);
  fireEvent.click(await screen.findByText("Sửa"));
  const input = screen.getByLabelText("Tải ảnh từ máy");
  fireEvent.change(input, { target: { files: [new File(["x"], "menu.txt", { type: "text/plain" })] } });
  expect(screen.getByRole("alert")).toHaveTextContent("JPEG");
  const file = new File(["test"], "menu.png", { type: "image/png" });
  fireEvent.change(input, { target: { files: [file] } });
  expect(await screen.findByAltText("Ảnh món")).toBeInTheDocument();
  expect(writes).toHaveLength(0);
  fireEvent.click(screen.getByText("Lưu thay đổi"));
  await waitFor(() => expect(writes).toEqual([file, imageUrl]));
  expect(await screen.findByRole("combobox", { name: /Ảnh món/ })).toHaveValue(imageUrl);
  await waitFor(() => expect(screen.getByText("Lưu thay đổi")).toBeEnabled());
  fireEvent.click(screen.getByText("Lưu thay đổi"));
  await waitFor(() => expect(writes).toEqual([file, imageUrl, imageUrl]));
});
