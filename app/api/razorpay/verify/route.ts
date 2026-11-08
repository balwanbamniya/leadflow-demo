import { authorizeApi } from "@/lib/dal";
import { verifyInvoicePayment } from "@/lib/razorpay-checkout";

/** Portal checkout success handler; only the invoice's own customer may confirm it. */
export async function POST(request: Request) {
  const authz = await authorizeApi("customer");
  if (authz.error) return authz.error;

  return verifyInvoicePayment(
    await request.json().catch(() => null),
    (invoice) => invoice.customer?.userId === authz.user.id,
    { userId: authz.user.id, type: "customer" },
  );
}
