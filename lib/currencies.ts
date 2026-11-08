/** Currencies the settings page offers, each formatted the way its home market writes it. */
export const CURRENCIES = {
  INR: { label: "Indian rupee (₹)", locale: "en-IN" },
  USD: { label: "US dollar ($)", locale: "en-US" },
  EUR: { label: "Euro (€)", locale: "en-IE" },
  GBP: { label: "British pound (£)", locale: "en-GB" },
  AED: { label: "UAE dirham (AED)", locale: "en-AE" },
  AUD: { label: "Australian dollar (A$)", locale: "en-AU" },
  CAD: { label: "Canadian dollar (C$)", locale: "en-CA" },
  SGD: { label: "Singapore dollar (S$)", locale: "en-SG" },
} as const;

export type CurrencyCode = keyof typeof CURRENCIES;

export const CURRENCY_CODES = Object.keys(CURRENCIES) as CurrencyCode[];

export function isCurrencyCode(value: string): value is CurrencyCode {
  return Object.hasOwn(CURRENCIES, value);
}

/** "₹", "$", "AED"… — the short form shown next to amount inputs. */
export function currencySymbol(code: string) {
  if (!isCurrencyCode(code)) return code;
  return /\(([^)]+)\)/.exec(CURRENCIES[code].label)?.[1] ?? code;
}
