import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import {
  appointmentScope,
  can,
  customerScope,
  invoiceScope,
  leadScope,
  quoteScope,
  scoped,
} from "@/lib/permissions";

const owner = { id: "owner-1", role: "owner" as const };
const staff = { id: "staff-1", role: "staff" as const };
const dialect = new PgDialect();

function render(condition: ReturnType<typeof leadScope>) {
  if (!condition) throw new Error("expected a condition");
  return dialect.sqlToQuery(condition);
}

describe("capabilities", () => {
  it("keeps billing, team and settings with owners", () => {
    for (const check of Object.values(can)) {
      expect(check(owner)).toBe(true);
      expect(check(staff)).toBe(false);
    }
  });
});

describe("scopes", () => {
  it("lets owners see everything", () => {
    for (const scope of [
      leadScope,
      customerScope,
      appointmentScope,
      quoteScope,
      invoiceScope,
    ]) {
      expect(scope(owner)).toBeUndefined();
    }
  });

  it("limits staff leads to theirs plus unassigned", () => {
    const { sql, params } = render(leadScope(staff));
    expect(sql).toContain('"leads"."assigned_to" = $1');
    expect(sql).toContain('"leads"."assigned_to" is null');
    expect(params).toEqual(["staff-1"]);
  });

  it("limits staff customers to managed, booked or lead-linked ones", () => {
    const { sql, params } = render(customerScope(staff));
    expect(sql).toContain('"customers"."managed_by" = $1');
    expect(sql).toContain('"appointments"."staff_id"');
    expect(sql).toContain('"leads"."assigned_to"');
    expect(params.every((value) => value === "staff-1")).toBe(true);
  });

  it("scopes quotes and invoices through the customer scope", () => {
    expect(render(quoteScope(staff)).sql).toContain(
      '"quotes"."customer_id" in',
    );
    expect(render(invoiceScope(staff)).sql).toContain(
      '"invoices"."customer_id" in',
    );
  });

  it("combines with other filters, ignoring an owner's empty scope", () => {
    expect(scoped(undefined, undefined)).toBeUndefined();
    expect(scoped(leadScope(owner), leadScope(staff))).toBeDefined();
  });
});
