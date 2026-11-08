/** The business as printed on documents and emails — a client-safe subset of the settings row. */
export type Issuer = {
  name: string;
  legalName: string | null;
  logoUrl: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  taxId: string | null;
  taxLabel: string;
  documentFooter: string | null;
};

/** "GSTIN" for GST, otherwise e.g. "VAT no." — how the tax registration is captioned. */
export function taxIdCaption(taxLabel: string) {
  return taxLabel.trim().toUpperCase() === "GST" ? "GSTIN" : `${taxLabel} no.`;
}
