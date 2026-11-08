export function formatDocumentNumber(
  prefix: string,
  year: number,
  sequence: number,
) {
  return `${prefix}-${year}-${String(sequence).padStart(4, "0")}`;
}

export type LineItemInput = {
  description: string;
  quantity: number;
  unitPrice: number;
};

/** Server-side totals for quotes and invoices — the form's own figures are never trusted. */
export function computeTotals(items: LineItemInput[], taxRatePercent: number) {
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
  );
  const tax = roundMoney(subtotal * (taxRatePercent / 100));
  return { subtotal, tax, total: roundMoney(subtotal + tax) };
}

export function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}
