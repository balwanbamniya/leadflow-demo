/** Sum of captured (successful) payments, as a number of rupees. */
export function capturedTotal(payments: { status: string; amount: string }[]) {
  return payments
    .filter((payment) => payment.status === "captured")
    .reduce((sum, payment) => sum + Number.parseFloat(payment.amount), 0);
}

/** Whether captured payments cover the invoice total (in paise, avoiding float drift). */
export function isInvoiceCovered(
  payments: { status: string; amount: string }[],
  invoiceTotal: string | number,
) {
  const capturedPaise = payments
    .filter((payment) => payment.status === "captured")
    .reduce(
      (sum, payment) =>
        sum + Math.round(Number.parseFloat(payment.amount) * 100),
      0,
    );
  const totalPaise = Math.round(Number(invoiceTotal) * 100);
  return capturedPaise >= totalPaise;
}

/** Target status when a paid invoice becomes underpaid after a refund. */
export function reopenedInvoiceStatus(
  dueDate: string | null,
  today: string,
): "sent" | "overdue" {
  return dueDate !== null && dueDate < today ? "overdue" : "sent";
}
