import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CurrencyInput, formatCurrencyInput, parseCurrencyInput } from "./CurrencyInput";

describe("CurrencyInput", () => {
  it("formats integers with Vietnamese dot thousand separators", () => {
    expect(formatCurrencyInput(0)).toBe("0");
    expect(formatCurrencyInput(1000)).toBe("1.000");
    expect(formatCurrencyInput(20000)).toBe("20.000");
    expect(formatCurrencyInput(1440000)).toBe("1.440.000");
    expect(parseCurrencyInput("1.440.000 đ")).toBe(1440000);
  });

  it("renders formatted value and emits numeric updates when typing", () => {
    const onValueChange = vi.fn();
    render(<CurrencyInput aria-label="Số tiền" value={20000} onValueChange={onValueChange} />);
    const input = screen.getByLabelText("Số tiền") as HTMLInputElement;
    expect(input.value).toBe("20.000");
    fireEvent.change(input, { target: { value: "150.000" } });
    expect(onValueChange).toHaveBeenCalledWith(150000);
  });
});
