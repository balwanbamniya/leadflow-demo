import { describe, expect, it } from "vitest";
import {
  dayParam,
  enumParam,
  likePattern,
  sortParam,
} from "@/lib/queries/pagination";

describe("search param guards", () => {
  it("narrows enums", () => {
    const statuses = ["new", "won"] as const;
    expect(enumParam("won", statuses)).toBe("won");
    expect(enumParam("'; drop table", statuses)).toBe("");
    expect(enumParam(undefined, statuses)).toBe("");
  });

  it("accepts only real yyyy-MM-dd days", () => {
    expect(dayParam("2026-10-23")).toBe("2026-10-23");
    expect(dayParam("2026-13-45")).toBe("");
    expect(dayParam("yesterday")).toBe("");
  });

  it("ignores prototype keys when picking a sort column", () => {
    const columns = { name: 1, createdAt: 2 };
    expect(sortParam("createdAt", columns, "name")).toBe("createdAt");
    expect(sortParam("toString", columns, "name")).toBe("name");
    expect(sortParam(undefined, columns, "name")).toBe("name");
  });

  it("escapes ILIKE wildcards and trims whitespace", () => {
    expect(likePattern("  50% off_deal\\test  ")).toBe(
      "%50\\% off\\_deal\\\\test%",
    );
    expect(likePattern("INV-001")).toBe("%INV-001%");
  });
});
