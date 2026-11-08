import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { createInvoiceOrder } from "@/lib/razorpay-checkout";

/** Public checkout from an emailed invoice link — the unguessable token is the authority. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.publicToken, token),
    with: { customer: true, payments: true },
  });
  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  return createInvoiceOrder(invoice);
}
