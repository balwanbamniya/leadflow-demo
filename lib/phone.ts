import {
  type CountryCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js";

/** Numbers typed without a country code are read as this country's. */
export const defaultCountry = (process.env.NEXT_PUBLIC_DEFAULT_COUNTRY ||
  "IN") as CountryCode;

/** "+91 98765 43210", "098765 43210" → "+919876543210"; null when it isn't a real number. */
export function toE164(raw: string | null | undefined) {
  if (!raw?.trim()) return null;
  const parsed = parsePhoneNumberFromString(raw, defaultCountry);
  return parsed?.isValid() ? parsed.number : null;
}

/** Digits only, for wa.me links. */
export function whatsappLink(number: string, text?: string) {
  const digits = (toE164(number) ?? number).replace(/\D/g, "");
  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${digits}${query}`;
}
