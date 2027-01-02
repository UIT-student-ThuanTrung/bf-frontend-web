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

it("filters via category tree, switches grid/table views, edits category, and confirms delete", async () => {
  startSession(token({ role: "OWNER", branch_id: branchA, sub: otherId }));
  const catA = { id: otherId, tenantId, categoryCode: "DM-1", categoryName: "Cà phê", displayOrder: 1, status: "ACTIVE" };
  const catB = { id: receiptId, tenantId, categoryCode: "DM-2", categoryName: "Trà trống", displayOrder: 2, status: "ACTIVE" };
  const productA = {
    id: "11111111-1111-4111-8111-111111111111",
    tenantId,
    categoryId: catA.id,
    categoryName: catA.categoryName,
    productCode: "CF-01",
    productName: "Cà phê muối",
    price: 39000,
    unit: "Ly",
    variants: [],
    status: "ACTIVE",
    isTopping: false,
    imageUrl: "/menu-cafe.jpg#coffee",
  };
  const calls: Array<{ method: string; path: string; body?: Record<string, unknown> }> = [];
  mockInventory(async (url, opts) => {
    const path = new URL(url).pathname;
    const method = opts?.method ?? "GET";
    if (method !== "GET") {
      calls.push({ method, path, body: opts?.body ? bodyOf(opts) : undefined });
    }
    if (path.endsWith("/categories") && method === "GET") return json([catA, catB]);
    if (path.includes("/categories/") && method === "PUT") return json({ ...catA, categoryName: "Cà phê đặc sản" });
    if (path.includes("/categories/") && method === "DELETE") return json(null);
    return json([productA]);
  });

  inventoryView(<MenuCatalogPage />);
  expect(await screen.findByText("Cà phê muối")).toBeInTheDocument();

  // Chuyển sang Bảng gọn và quay lại Thẻ ảnh
  fireEvent.click(screen.getByRole("button", { name: /Bảng gọn/ }));
  expect(screen.getByRole("table")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Thẻ ảnh/ }));
  expect(screen.queryByRole("table")).not.toBeInTheDocument();

  // Mở rộng nhánh cây danh mục Cà phê để thấy món con
  fireEvent.click(screen.getByRole("button", { name: /Mở rộng danh mục Cà phê/ }));
  expect(screen.getAllByText("Cà phê muối").length).toBeGreaterThanOrEqual(2);

  // Chọn danh mục Cà phê và sửa tên qua PUT /api/v1/categories/{id}
  fireEvent.click(screen.getByRole("button", { name: /Cà phê\s*1/ }));
  const tree = screen.getByRole("complementary", { name: /Cây danh mục thực đơn/ });
  const editCatBtn = Array.from(tree.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Sửa");
  expect(editCatBtn).toBeDefined();
  fireEvent.click(editCatBtn!);
  fireEvent.change(screen.getByLabelText(/Tên danh mục/), { target: { value: "Cà phê đặc sản" } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu danh mục" }));
  await waitFor(() =>
    expect(calls.some((c) => c.method === "PUT" && c.path.endsWith(`/categories/${catA.id}`))).toBe(true),
  );

  // Chọn danh mục rỗng và xóa có xác nhận
  fireEvent.click(screen.getByRole("button", { name: /Trà trống\s*0/ }));
  fireEvent.click(screen.getByRole("button", { name: /Xóa danh mục Trà trống/ }));
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận xóa" }));
  await waitFor(() =>
    expect(calls.some((c) => c.method === "DELETE" && c.path.endsWith(`/categories/${catB.id}`))).toBe(true),
  );
});
