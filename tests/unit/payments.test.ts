import { describe, expect, it } from "vitest";
import { csvField, toCsv } from "@/lib/csv";
import { effectiveTaxRate } from "@/lib/document-tax";
import { isPayableStatus, reminderDueToday } from "@/lib/invoice-state";

const base = {
  status: "sent",
  dueDate: "2026-11-10",
  reminderCount: 0,
  lastReminderAt: null,
  balance: 1180,
};

describe("reminderDueToday", () => {
  it("nudges three days before, on the day, and not in between", () => {
    expect(reminderDueToday(base, "2026-11-07", null)).toBe("upcoming");
    expect(reminderDueToday(base, "2026-11-08", "2026-11-07")).toBeNull();
    expect(reminderDueToday(base, "2026-11-10", "2026-11-07")).toBe("due");
    expect(reminderDueToday(base, "2026-11-01", null)).toBeNull();
  });

  it("repeats weekly while overdue", () => {
    const overdue = { ...base, status: "overdue", reminderCount: 2 };
    expect(reminderDueToday(overdue, "2026-11-11", null)).toBe("overdue");
    expect(reminderDueToday(overdue, "2026-11-16", "2026-11-10")).toBeNull();
    expect(reminderDueToday(overdue, "2026-11-17", "2026-11-10")).toBe(
      "overdue",
    );
  });

  it("stops at five, once paid, without a due date, or if already sent today", () => {
    expect(
      reminderDueToday({ ...base, reminderCount: 5 }, "2026-11-10", null),
    ).toBeNull();
    expect(
      reminderDueToday({ ...base, balance: 0 }, "2026-11-10", null),
    ).toBeNull();
    expect(
      reminderDueToday({ ...base, status: "paid" }, "2026-11-10", null),
    ).toBeNull();
    expect(
      reminderDueToday({ ...base, dueDate: null }, "2026-11-10", null),
    ).toBeNull();
    expect(reminderDueToday(base, "2026-11-10", "2026-11-10")).toBeNull();
  });
});

describe("isPayableStatus", () => {
  it("only sent and overdue invoices take payments", () => {
    expect(isPayableStatus("sent")).toBe(true);
    expect(isPayableStatus("overdue")).toBe(true);
    expect(isPayableStatus("draft")).toBe(false);
    expect(isPayableStatus("paid")).toBe(false);
    expect(isPayableStatus("cancelled")).toBe(false);
  });
});

describe("effectiveTaxRate", () => {
  it("recovers the saved rate from subtotal and tax", () => {
    expect(effectiveTaxRate("1000.00", "180.00")).toBe(18);
    expect(effectiveTaxRate(1234, 61.7)).toBe(5);
    expect(effectiveTaxRate("0", "0")).toBe(0);
  });
});

describe("csv", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvField('Acme, "Ltd"')).toBe('"Acme, ""Ltd"""');
    expect(csvField("two\nlines")).toBe('"two\nlines"');
    expect(csvField(null)).toBe("");
  });

  it("defuses spreadsheet formulas but keeps negative numbers", () => {
    expect(csvField("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvField("-12.50")).toBe("-12.50");
  });

  it("joins rows with CRLF", () => {
    expect(toCsv(["a", "b"], [[1, "x,y"]])).toBe('a,b\r\n1,"x,y"');
  });
});
