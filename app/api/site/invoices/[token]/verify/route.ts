import { verifyInvoicePayment } from "@/lib/razorpay-checkout";

/** Success handler for the public invoice link: the order must belong to this token's invoice. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  return verifyInvoicePayment(
    await request.json().catch(() => null),
    (invoice) => invoice.publicToken === token,
    { userId: null, type: "public" },
  );
}
