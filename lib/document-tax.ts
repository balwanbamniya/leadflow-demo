/** The tax rate a document was saved with, recovered from its stored subtotal and tax. */
export function effectiveTaxRate(
  subtotal: string | number,
  tax: string | number,
) {
  const base = Number(subtotal);
  return base > 0 ? Math.round((Number(tax) / base) * 10_000) / 100 : 0;
}
