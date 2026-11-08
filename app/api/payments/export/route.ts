import { desc } from "drizzle-orm";
import { toCsv } from "@/lib/csv";
import { authorizeApi } from "@/lib/dal";
import {
  paymentDate,
  paymentFilters,
  paymentRowsQuery,
} from "@/lib/queries/payments";
import { paymentMethodLabels, paymentStatusLabels } from "@/lib/status-maps";
import { businessDayKey, todayKey } from "@/lib/time";

/** The /payments list as CSV, with the same filters — for the accountant or a spreadsheet. */
export async function GET(request: Request) {
  const authz = await authorizeApi("owner");
  if ("error" in authz) return authz.error;

  const search = new URL(request.url).searchParams;
  const { where } = paymentFilters({
    q: search.get("q") ?? undefined,
    status: search.get("status") ?? undefined,
    method: search.get("method") ?? undefined,
    from: search.get("from") ?? undefined,
    to: search.get("to") ?? undefined,
  });
  const rows = await paymentRowsQuery()
    .where(where)
    .orderBy(desc(paymentDate))
    .limit(10_000);

  const csv = toCsv(
    [
      "Date",
      "Invoice",
      "Customer",
      "Method",
      "Reference",
      "Status",
      "Amount",
      "Currency",
      "Recorded by",
      "Notes",
    ],
    rows.map((row) => [
      businessDayKey(row.paidAt),
      row.invoiceNumber,
      row.customerName,
      paymentMethodLabels[row.method] ?? row.method,
      row.reference ?? row.razorpayPaymentId,
      paymentStatusLabels[row.status] ?? row.status,
      row.amount,
      row.currency,
      row.recordedByName,
      row.notes,
    ]),
  );

  return new Response(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="payments-${todayKey()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
