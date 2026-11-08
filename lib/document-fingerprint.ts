import { createHash } from "node:crypto";

export type FingerprintInput = {
  number: string;
  customerId: string;
  createdAt: Date;
  subtotal: string;
  tax: string;
  total: string;
  items: {
    id: string;
    description: string;
    quantity: number;
    unitPrice: string;
    total: string;
  }[];
};

/**
 * SHA-256 over a canonical serialisation of a quote or invoice. Any change
 * to its number, customer, line items or totals produces a different
 * fingerprint (and therefore a different guilloché seal). This is a content
 * hash, not a signature — there is no signing key behind it.
 */
export function documentFingerprint(doc: FingerprintInput) {
  const items = [...doc.items]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((item) => [
      item.id,
      item.description,
      item.quantity,
      item.unitPrice,
      item.total,
    ]);

  const canonical = JSON.stringify([
    doc.number,
    doc.customerId,
    doc.createdAt.toISOString(),
    doc.subtotal,
    doc.tax,
    doc.total,
    items,
  ]);

  return createHash("sha256").update(canonical).digest("hex");
}
