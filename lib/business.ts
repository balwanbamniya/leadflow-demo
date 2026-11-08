import "server-only";
import { asc, eq } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { businessHours, businessSettings, services } from "@/db/schema";
import { env } from "@/lib/env";
import type { Issuer } from "@/lib/issuer";

export type BusinessSettings = typeof businessSettings.$inferSelect;

/** Used until the owner first saves the settings page (and by fresh installs before seeding). */
const DEFAULT_SETTINGS: BusinessSettings = {
  id: 1,
  name: "Northstar Client Services",
  legalName: null,
  logoUrl: null,
  email: null,
  phone: null,
  whatsappNumber: null,
  website: null,
  address: null,
  taxId: null,
  currency: "INR",
  taxLabel: "GST",
  defaultTaxRate: "0",
  invoicePrefix: "INV",
  quotePrefix: "Q",
  paymentTermsDays: 14,
  quoteValidityDays: 30,
  documentFooter: null,
  autoInvoiceReminders: true,
  googleReviewUrl: null,
  autoReviewRequests: false,
  whatsappAutoReply: null,
  autoConfirmBookings: false,
  minNoticeHours: 12,
  maxAdvanceDays: 60,
  slotIntervalMinutes: 30,
  bufferMinutes: 0,
  concurrentBookings: 1,
  updatedAt: new Date(0),
};

/** The business profile, once per request. */
export const getBusinessSettings = cache(
  async (): Promise<BusinessSettings> => {
    const row = await db.query.businessSettings.findFirst({
      where: eq(businessSettings.id, 1),
    });
    return row ?? DEFAULT_SETTINGS;
  },
);

export function toIssuer(settings: BusinessSettings): Issuer {
  return {
    name: settings.name,
    legalName: settings.legalName,
    logoUrl: settings.logoUrl,
    email: settings.email,
    phone: settings.phone,
    website: settings.website,
    address: settings.address,
    taxId: settings.taxId,
    taxLabel: settings.taxLabel,
    documentFooter: settings.documentFooter,
  };
}

/** Active catalog entries in display order. */
export const getActiveServices = cache(async () =>
  db.query.services.findMany({
    where: eq(services.isActive, true),
    orderBy: [asc(services.sortOrder), asc(services.name)],
  }),
);

export const getBusinessHours = cache(async () =>
  db.query.businessHours.findMany({
    orderBy: [asc(businessHours.weekday), asc(businessHours.opensAt)],
  }),
);

/** Sender branding for React Email templates. */
export function toEmailBrand(settings: BusinessSettings) {
  return {
    name: settings.name,
    logoUrl: settings.logoUrl,
    address: settings.address,
    email: settings.email,
    phone: settings.phone,
  };
}

/** Absolute base URL for links in emails (BETTER_AUTH_URL is already the public origin). */
export function appUrl(path = "") {
  const base = env.BETTER_AUTH_URL.replace(/\/$/, "");
  return `${base}${path}`;
}

/** Services shown on the public site, in display order. */
export const getPublicServices = cache(async () =>
  (await getActiveServices()).filter((service) => service.isPublic),
);
