import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { endSession, startSession } from "@/shared/auth/session";
import { bodyOf, branchA, inventoryView, json, mockInventory, otherId, receiptId, token } from "@/test/inventory-fixtures";
import { MenuOptions } from "./MenuOptions";

afterEach(() => { cleanup(); endSession(); vi.unstubAllGlobals(); });

// MOCK: assignment on one product must not change the shared definition.
it("removes a group only from the selected product", async () => {
  startSession(token({role:"OWNER", branch_id:branchA}));
  const writes: unknown[] = [];
  mockInventory(async (url, opts) => {
    if (opts?.method === "PUT") {
      expect(url).toContain("/products/" + receiptId + "/option-groups");
      writes.push(bodyOf(opts));
      return json(receiptId);
    }
    return json([{id:otherId,name:"Cà phê",minimum:0,maximum:1,items:[],products:[receiptId]}]);
  });
  inventoryView(<MenuOptions product={{id:receiptId,productName:"Latte"}} close={vi.fn()}/>);
  fireEvent.click(await screen.findByRole("checkbox"));
  fireEvent.click(screen.getByText("Lưu cho món"));
  await waitFor(()=>expect(writes).toEqual([{previous:[otherId],groups:[]}]));
});

it("creates a required topping group with surcharge", async () => {
  startSession(token({role:"MANAGER", branch_id:branchA}));
  const writes: unknown[] = [];
  mockInventory(async (_, opts) => {
    if (opts?.method === "POST") { writes.push(bodyOf(opts)); return json(otherId); }
    return json([]);
  });
  inventoryView(<MenuOptions close={vi.fn()}/>);
  fireEvent.click(await screen.findByText("+ Tạo nhóm tùy chọn"));
  for (const [label,value] of [["Tên nhóm","Cà phê"],["Chọn tối thiểu","1"],["Tên lựa chọn 1","Kem"],["Giá cộng thêm (đ)","5000"]]) {
    fireEvent.change(screen.getByLabelText(label),{target:{value}});
  }
  fireEvent.click(screen.getByText("Lưu nhóm"));
  await waitFor(()=>expect(writes).toEqual([{name:"Cà phê",minimum:1,maximum:1,items:[{id:null,name:"Kem",price:5000,topping:true}]}]));
});
