import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { authorizeApi } from "@/lib/dal";
import { createInvoiceOrder } from "@/lib/razorpay-checkout";

const bodySchema = z.object({ invoiceId: z.uuid() });

/** Portal checkout: a signed-in customer paying one of their own invoices. */
export async function POST(request: Request) {
  const authz = await authorizeApi("customer");
  if (authz.error) return authz.error;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, parsed.data.invoiceId),
    with: { customer: true, payments: true },
  });
  if (!invoice || invoice.customer?.userId !== authz.user.id) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  return createInvoiceOrder(invoice);
}
