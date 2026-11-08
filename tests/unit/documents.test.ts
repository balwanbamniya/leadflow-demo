import { describe, expect, it } from "vitest";
import { computeTotals, formatDocumentNumber } from "@/lib/document-number";
import { capturedTotal } from "@/lib/payments";

describe("formatDocumentNumber", () => {
  it("pads the sequence within a yearly series", () => {
    expect(formatDocumentNumber("INV", 2026, 7)).toBe("INV-2026-0007");
    expect(formatDocumentNumber("Q", 2026, 12345)).toBe("Q-2026-12345");
  });
});

describe("computeTotals", () => {
  it("rounds tax to the paisa", () => {
    expect(
      computeTotals(
        [
          { description: "Deep clean", quantity: 3, unitPrice: 333.33 },
          { description: "Callout", quantity: 1, unitPrice: 0.01 },
        ],
        18,
      ),
    ).toEqual({ subtotal: 1000, tax: 180, total: 1180 });
  });

  it("handles zero tax", () => {
    expect(
      computeTotals([{ description: "x", quantity: 2, unitPrice: 49.995 }], 0),
    ).toEqual({ subtotal: 99.99, tax: 0, total: 99.99 });
  });
});

describe("capturedTotal", () => {
  it("only counts captured payments", () => {
    expect(
      capturedTotal([
        { status: "captured", amount: "500.00" },
        { status: "created", amount: "1180.00" },
        { status: "failed", amount: "1180.00" },
        { status: "refunded", amount: "200.00" },
        { status: "captured", amount: "180.50" },
      ]),
    ).toBe(680.5);
  });
});
