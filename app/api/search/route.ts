import { desc, eq, ilike, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { customers, invoices, leads, quotes } from "@/db/schema";
import { authorizeApi } from "@/lib/dal";
import {
  customerScope,
  invoiceScope,
  leadScope,
  quoteScope,
  scoped,
} from "@/lib/permissions";
import { likePattern } from "@/lib/queries/pagination";
import { leadStatusLabels } from "@/lib/status-maps";

type SearchResult = {
  id: string;
  kind: "lead" | "customer" | "quote" | "invoice";
  title: string;
  subtitle: string;
  href: string;
};

/** ⌘K search across leads, customers, quotes and invoices the viewer may see. */
export async function GET(request: Request) {
  const authz = await authorizeApi("owner", "staff");
  if ("error" in authz) return authz.error;
  const q = (new URL(request.url).searchParams.get("q") ?? "")
    .trim()
    .slice(0, 80);
  if (q.length < 2) return NextResponse.json({ results: [] });

  const like = likePattern(q);
  const digits = q.replace(/\D/g, "");
  const phoneLike = digits.length >= 4 ? `%${digits}%` : null;
  const viewer = authz.user;

  const [leadRows, customerRows, quoteRows, invoiceRows] = await Promise.all([
    db
      .select({
        id: leads.id,
        name: leads.name,
        email: leads.email,
        phone: leads.phone,
        status: leads.status,
      })
      .from(leads)
      .where(
        scoped(
          leadScope(viewer),
          or(
            ilike(leads.name, like),
            ilike(leads.email, like),
            ilike(leads.company, like),
            phoneLike ? ilike(leads.phoneE164, phoneLike) : undefined,
          ),
        ),
      )
      .orderBy(desc(leads.createdAt))
      .limit(5),
    db
      .select({
        id: customers.id,
        name: customers.name,
        email: customers.email,
        phone: customers.phone,
      })
      .from(customers)
      .where(
        scoped(
          customerScope(viewer),
          or(
            ilike(customers.name, like),
            ilike(customers.email, like),
            ilike(customers.company, like),
            phoneLike ? ilike(customers.phoneE164, phoneLike) : undefined,
            phoneLike ? ilike(customers.phone, phoneLike) : undefined,
          ),
        ),
      )
      .limit(5),
    db
      .select({
        id: quotes.id,
        number: quotes.quoteNumber,
        status: quotes.status,
        customer: customers.name,
      })
      .from(quotes)
      .leftJoin(customers, eq(quotes.customerId, customers.id))
      .where(
        scoped(
          quoteScope(viewer),
          or(ilike(quotes.quoteNumber, like), ilike(customers.name, like)),
        ),
      )
      .orderBy(desc(quotes.createdAt))
      .limit(5),
    db
      .select({
        id: invoices.id,
        number: invoices.invoiceNumber,
        status: invoices.status,
        customer: customers.name,
      })
      .from(invoices)
      .leftJoin(customers, eq(invoices.customerId, customers.id))
      .where(
        scoped(
          invoiceScope(viewer),
          or(ilike(invoices.invoiceNumber, like), ilike(customers.name, like)),
        ),
      )
      .orderBy(desc(invoices.createdAt))
      .limit(5),
  ]);

  const results: SearchResult[] = [
    ...customerRows.map((row) => ({
      id: row.id,
      kind: "customer" as const,
      title: row.name,
      subtitle: [row.email, row.phone].filter(Boolean).join(" · "),
      href: `/customers/${row.id}`,
    })),
    ...leadRows.map((row) => ({
      id: row.id,
      kind: "lead" as const,
      title: row.name,
      subtitle: [leadStatusLabels[row.status], row.email ?? row.phone]
        .filter(Boolean)
        .join(" · "),
      href: `/leads/${row.id}`,
    })),
    ...quoteRows.map((row) => ({
      id: row.id,
      kind: "quote" as const,
      title: row.number,
      subtitle: [row.customer, row.status].filter(Boolean).join(" · "),
      href: `/quotes/${row.id}`,
    })),
    ...invoiceRows.map((row) => ({
      id: row.id,
      kind: "invoice" as const,
      title: row.number,
      subtitle: [row.customer, row.status].filter(Boolean).join(" · "),
      href: `/invoices/${row.id}`,
    })),
  ];
  return NextResponse.json(
    { results },
    { headers: { "Cache-Control": "no-store" } },
  );
}
