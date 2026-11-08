import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { documentCounters } from "@/db/schema";
import { getBusinessSettings } from "@/lib/business";
import { formatDocumentNumber } from "@/lib/document-number";
import { todayKey } from "@/lib/time";

/**
 * INV-2026-0001, with the prefix from business settings. One upsert
 * statement bumps the series counter, so two concurrent creates can never
 * draw the same number (the old count(*)+1 approach could, and then hit the
 * unique index).
 */
export async function nextDocumentNumber(kind: "quote" | "invoice") {
  const settings = await getBusinessSettings();
  const prefix =
    kind === "quote" ? settings.quotePrefix : settings.invoicePrefix;
  const year = Number(todayKey().slice(0, 4));
  const [{ value }] = await db
    .insert(documentCounters)
    .values({ key: `${prefix}-${year}`, value: 1 })
    .onConflictDoUpdate({
      target: documentCounters.key,
      set: { value: sql`${documentCounters.value} + 1` },
    })
    .returning({ value: documentCounters.value });
  return formatDocumentNumber(prefix, year, value);
}
