import { loadEnvConfig } from "@next/env";
import {
  and,
  eq,
  getTableColumns,
  inArray,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";

/**
 * Demo seed (`DEMO_SEED=1 pnpm db:seed`) for the fictional business
 * **Northstar Client Services** — a small creative & business advisory studio
 * in Pune, India.
 *
 * Creates demo logins (password `demo1234`):
 *   - owner@demo.com     Aarav Mehta, Founder (owner)
 *   - staff@demo.com     Ishita Kulkarni, Consultant (staff)
 *   - customer@demo.com  Kavya Rao, Kavya Rao Photography (customer portal)
 *
 * …plus the business profile, services, opening hours, leads across the whole
 * pipeline, bookings, quotes, invoices, payments, inbox threads, tasks, notes,
 * notifications and six months of history for the dashboard charts.
 *
 * All demo rows use the fixed id prefix `f0000000-0000-4000-8000-…`, so
 * re-running the seed resets them (dates stay relative to today and anything
 * demo visitors changed is put back). All people, companies, addresses, phone
 * numbers and tax ids are fictional.
 *
 * Safety: refuses to run unless `DEMO_SEED=1` is set. Only point
 * `DATABASE_URL` at a throwaway / demo database.
 */
async function main() {
  loadEnvConfig(process.cwd());

  if (process.env.DEMO_SEED !== "1") {
    throw new Error(
      "Refusing to seed demo data. Point DATABASE_URL at a throwaway database and run: DEMO_SEED=1 pnpm db:seed",
    );
  }

  const { auth } = await import("../auth");
  const { db } = await import("./index");
  const schema = await import("./schema");
  const { addDaysToKey, parseBusinessDateTime, todayKey } = await import(
    "../lib/time"
  );
  const { slugify } = await import("../lib/slug");

  const siteUrl = (
    process.env.BETTER_AUTH_URL ?? "http://localhost:3000"
  ).replace(/\/$/, "");
  const bookingLink = `${siteUrl}/site/book`;

  const id = (kind: number, n: number) =>
    `f0000000-0000-4000-8000-${String(kind).padStart(4, "0")}${String(n).padStart(8, "0")}`;
  /**
   * Re-running the seed resets demo rows instead of skipping them, so dates
   * stay relative to today and anything visitors changed is put back.
   */
  const refresh = <T extends PgTable>(
    table: T,
    ...keys: (keyof T["$inferInsert"] & string)[]
  ) => {
    const columns = getTableColumns(table);
    return Object.fromEntries(
      keys.map((key) => [key, sql.raw(`excluded."${columns[key].name}"`)]),
    );
  };

  // ---------------------------------------------------------------------------
  // 1. Team & portal accounts
  // ---------------------------------------------------------------------------
  const demoPassword = "demo1234";
  const accounts = [
    { name: "Aarav Mehta", email: "owner@demo.com", role: "owner" as const },
    {
      name: "Ishita Kulkarni",
      email: "staff@demo.com",
      role: "staff" as const,
    },
    {
      name: "Rohan Deshpande",
      email: "rohan@demo.com",
      role: "staff" as const,
    },
    {
      name: "Sneha Joshi",
      email: "sneha@demo.com",
      role: "staff" as const,
    },
    {
      name: "Kavya Rao",
      email: "customer@demo.com",
      role: "customer" as const,
    },
  ];

  async function ensureAccount(account: (typeof accounts)[number]) {
    let [record] = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.email, account.email));
    if (!record) {
      await auth.api.signUpEmail({
        body: {
          name: account.name,
          email: account.email,
          password: demoPassword,
        },
      });
      [record] = await db
        .select()
        .from(schema.user)
        .where(eq(schema.user.email, account.email));
    }
    if (!record)
      throw new Error(`Could not create demo account: ${account.email}`);
    await db
      .update(schema.user)
      .set({
        name: account.name,
        role: account.role,
        emailVerified: true,
        deactivatedAt: null,
      })
      .where(eq(schema.user.id, record.id));
    return record.id;
  }

  // Sequential, so sign-ups don't race each other.
  const accountIds: string[] = [];
  for (const account of accounts) {
    accountIds.push(await ensureAccount(account));
  }
  const [owner, ishita, rohan, sneha, kavyaUser] = accountIds;
  const consultants = [ishita, rohan];

  // ---------------------------------------------------------------------------
  // 2. Business profile, services & opening hours
  // ---------------------------------------------------------------------------
  const businessProfile = {
    id: 1,
    name: "Northstar Client Services",
    legalName: "Northstar Client Services LLP",
    email: "hello@northstar.example",
    phone: "+91 20 4000 1234",
    whatsappNumber: "+91 90000 12345",
    website: "https://northstar.example",
    address: "Office 402, Example Business Park\nBaner, Pune 411045",
    taxId: "27ABCDE1234F1Z5",
    currency: "INR",
    taxLabel: "GST",
    defaultTaxRate: "18.00",
    invoicePrefix: "INV",
    quotePrefix: "Q",
    paymentTermsDays: 14,
    quoteValidityDays: 30,
    documentFooter:
      "One clear place to manage every enquiry, meeting, proposal, and payment.\nUPI: northstar@examplebank · Payment due within 14 days of the invoice date.",
    googleReviewUrl: "https://northstar.example/review",
    autoReviewRequests: false,
    whatsappAutoReply: null,
    autoConfirmBookings: false,
    minNoticeHours: 12,
    maxAdvanceDays: 60,
    slotIntervalMinutes: 30,
    bufferMinutes: 15,
    concurrentBookings: 1,
  };
  await db
    .insert(schema.businessSettings)
    .values(businessProfile)
    .onConflictDoUpdate({
      target: schema.businessSettings.id,
      set: businessProfile,
    });

  const serviceCatalog = [
    {
      name: "Discovery consultation",
      description:
        "A 45-minute session to understand your business, goals and the best next step.",
      durationMinutes: 45,
      priceFrom: "1500.00",
      isBookable: true,
    },
    {
      name: "Brand and website review",
      description:
        "A detailed audit of your brand, website and online presence with a prioritised action list.",
      durationMinutes: 90,
      priceFrom: "5000.00",
      isBookable: true,
    },
    {
      name: "Marketing strategy package",
      description:
        "Positioning, channel plan, content calendar and a 90-day roadmap — scoped after a consultation.",
      durationMinutes: 120,
      priceFrom: "25000.00",
      isBookable: false,
    },
    {
      name: "Monthly advisory retainer",
      description:
        "Ongoing strategy, reviews and priority support for growing businesses — custom quote.",
      durationMinutes: 60,
      priceFrom: null,
      isBookable: false,
    },
  ];
  await db
    .insert(schema.services)
    .values(
      serviceCatalog.map((service, i) => ({
        id: id(17, i + 1),
        slug: slugify(service.name),
        sortOrder: i,
        isPublic: true,
        isActive: true,
        ...service,
      })),
    )
    .onConflictDoUpdate({
      target: schema.services.id,
      set: refresh(
        schema.services,
        "name",
        "slug",
        "description",
        "durationMinutes",
        "priceFrom",
        "isBookable",
        "isPublic",
        "isActive",
        "sortOrder",
      ),
    });
  const service = (name: string) => {
    const index = serviceCatalog.findIndex((s) => s.name === name);
    return { id: id(17, index + 1), ...serviceCatalog[index] };
  };
  const discovery = service("Discovery consultation");
  const review = service("Brand and website review");
  const strategy = service("Marketing strategy package");
  const retainer = service("Monthly advisory retainer");

  // Mon–Fri with a lunch break, Saturday mornings, closed Sunday.
  const weekdayHours = [1, 2, 3, 4, 5].flatMap((weekday) => [
    { weekday, opensAt: "09:30", closesAt: "13:00" },
    { weekday, opensAt: "14:00", closesAt: "18:30" },
  ]);
  await db.delete(schema.businessHours);
  await db
    .insert(schema.businessHours)
    .values([
      ...weekdayHours,
      { weekday: 6, opensAt: "10:00", closesAt: "14:00" },
    ]);

  // ---------------------------------------------------------------------------
  // 3. Customers (fictional Pune businesses & professionals)
  // ---------------------------------------------------------------------------
  const customerSeed = [
    {
      name: "Kavya Rao",
      company: "Kavya Rao Photography",
      email: "customer@demo.com",
      address: "Aundh, Pune 411007",
    },
    {
      name: "Siddharth Patil",
      company: "Patil Home Interiors",
      email: "siddharth@patilinteriors.example",
      address: "Kothrud, Pune 411038",
    },
    {
      name: "Meera Iyer",
      company: "Chai & Crumb Café",
      email: "meera@chaiandcrumb.example",
      address: "Koregaon Park, Pune 411001",
    },
    {
      name: "Aditya Kulkarni",
      company: "Kulkarni Physio Clinic",
      email: "aditya@kulkarniphysio.example",
      address: "Baner, Pune 411045",
    },
    {
      name: "Neha Sharma",
      company: "Sharma & Associates (CA)",
      email: "neha@sharmaassociates.example",
      address: "Viman Nagar, Pune 411014",
    },
    {
      name: "Farhan Shaikh",
      company: "FitForge Studio",
      email: "farhan@fitforge.example",
      address: "Wakad, Pune 411057",
    },
    {
      name: "Ananya Bose",
      company: "Bose Learning Hub",
      email: "ananya@boselearning.example",
      address: "Hadapsar, Pune 411028",
    },
    {
      name: "Vikram Joshi",
      company: "Joshi Auto Care",
      email: "vikram@joshiautocare.example",
      address: "Pimple Saudagar, Pune 411027",
    },
  ];
  const customerCount = customerSeed.length;
  const customerPhone = (i: number) =>
    `+91900000${String(1000 + i + 1).slice(-4)}`;
  await db
    .insert(schema.customers)
    .values(
      customerSeed.map((customer, i) => ({
        id: id(1, i + 1),
        userId: i === 0 ? kavyaUser : null,
        managedBy: i % 2 ? ishita : owner,
        name: customer.name,
        email: customer.email,
        phone: customerPhone(i),
        phoneE164: customerPhone(i),
        company: customer.company,
        address: customer.address,
        notes: "Demo customer (fictional).",
      })),
    )
    .onConflictDoUpdate({
      target: schema.customers.id,
      set: refresh(
        schema.customers,
        "userId",
        "managedBy",
        "name",
        "email",
        "phone",
        "phoneE164",
        "company",
        "address",
      ),
    });

  // ---------------------------------------------------------------------------
  // 4. Leads across the pipeline
  // ---------------------------------------------------------------------------
  const prospects = [
    // 1 — The hero story: Kavya's website enquiry, now a won customer.
    {
      name: "Kavya Rao",
      email: "customer@demo.com",
      company: "Kavya Rao Photography",
      service: strategy.name,
      message:
        "I run a small photography studio and want a proper marketing plan for next year — more weddings and brand shoots.",
      status: "won" as const,
      source: "website" as const,
      customer: 0,
    },
    {
      name: "Rhea Kapoor",
      company: "Bloom Florist",
      service: discovery.name,
      message: "Looking for help to grow our Instagram orders.",
      status: "new" as const,
      source: "website" as const,
    },
    {
      name: "Omkar Gaikwad",
      company: "Gaikwad Civil Works",
      service: review.name,
      message: "Our website is outdated. Can you review it?",
      status: "contacted" as const,
      source: "referral" as const,
    },
    {
      name: "Aditya Kulkarni",
      email: "aditya@kulkarniphysio.example",
      company: "Kulkarni Physio Clinic",
      service: review.name,
      message: "Need more online bookings for the clinic.",
      status: "won" as const,
      source: "direct" as const,
      customer: 3,
    },
    {
      name: "Tanvi Mehra",
      company: "Mehra Yoga",
      service: strategy.name,
      message: "Launching a second studio — need a launch marketing plan.",
      status: "quote_sent" as const,
      source: "website" as const,
    },
    {
      name: "Harsh Vora",
      company: "Vora Electricals",
      service: discovery.name,
      message: "Want to understand how to get more B2B leads.",
      status: "lost" as const,
      source: "other" as const,
    },
    {
      name: "Pooja Nair",
      company: "Nair Dental Care",
      service: review.name,
      message: "Can you audit our Google profile and site?",
      status: "new" as const,
      source: "referral" as const,
    },
    {
      name: "Kunal Bhat",
      company: "Bhat Tutorials",
      service: discovery.name,
      message: "Need guidance on pricing our new online course.",
      status: "contacted" as const,
      source: "website" as const,
    },
    {
      name: "Sanya Malhotra",
      company: "Sanya Designs",
      service: retainer.name,
      message: "Interested in a monthly advisory arrangement.",
      status: "quote_sent" as const,
      source: "direct" as const,
    },
    {
      name: "Meera Iyer",
      email: "meera@chaiandcrumb.example",
      company: "Chai & Crumb Café",
      service: strategy.name,
      message: "Opening a second outlet and need a local marketing plan.",
      status: "won" as const,
      source: "website" as const,
      customer: 2,
    },
    {
      name: "Rajat Sinha",
      company: "Sinha Logistics",
      service: discovery.name,
      message: "Exploring options to improve customer onboarding.",
      status: "lost" as const,
      source: "referral" as const,
    },
    {
      name: "Isha Chawla",
      company: "Chawla Boutique",
      service: review.name,
      message: "Our online store isn't converting. Please help.",
      status: "new" as const,
      source: "website" as const,
    },
    {
      name: "Nikhil Rane",
      company: "Rane Fitness",
      service: strategy.name,
      message: "Want to plan memberships campaign for the new year.",
      status: "contacted" as const,
      source: "other" as const,
    },
    {
      name: "Divya Menon",
      company: "Menon Architects",
      service: retainer.name,
      message: "Looking for a long-term brand partner.",
      status: "quote_sent" as const,
      source: "referral" as const,
    },
    {
      name: "Farhan Shaikh",
      email: "farhan@fitforge.example",
      company: "FitForge Studio",
      service: review.name,
      message: "Need a review of our brand before rebranding.",
      status: "won" as const,
      source: "direct" as const,
      customer: 5,
    },
    {
      name: "Alok Pandey",
      company: "Pandey Caterers",
      service: discovery.name,
      message: "Do you work with catering businesses?",
      status: "new" as const,
      source: "website" as const,
    },
    {
      name: "Shruti Desai",
      company: "Desai Language School",
      service: strategy.name,
      message: "Need a plan to fill weekend batches.",
      status: "contacted" as const,
      source: "website" as const,
    },
    {
      name: "Manish Agarwal",
      company: "Agarwal Traders",
      service: discovery.name,
      message: "Want to move our enquiries off spreadsheets.",
      status: "lost" as const,
      source: "other" as const,
    },
  ];
  const leadCount = prospects.length;
  const leadEmail = (p: (typeof prospects)[number]) =>
    p.email ??
    `${p.name.split(" ")[0].toLowerCase()}@${slugify(p.company).replace(/-/g, "")}.example`;
  await db
    .insert(schema.leads)
    .values(
      prospects.map((p, i) => ({
        id: id(2, i + 1),
        name: p.name,
        email: leadEmail(p),
        phone: `+91910000${String(1000 + i + 1).slice(-4)}`,
        company: p.company,
        serviceRequested: p.service,
        serviceId: service(p.service).id,
        message: p.message,
        status: p.status,
        source: p.source,
        // The hero enquiry was assigned to Ishita by the team.
        assignedTo: i === 0 ? ishita : consultants[i % 2],
        customerId:
          "customer" in p && p.customer !== undefined
            ? id(1, p.customer + 1)
            : null,
        utmSource: p.source === "website" ? "google" : null,
        utmMedium: p.source === "website" ? "organic" : null,
      })),
    )
    .onConflictDoUpdate({
      target: schema.leads.id,
      set: refresh(
        schema.leads,
        "name",
        "email",
        "company",
        "message",
        "status",
        "assignedTo",
        "customerId",
      ),
    });

  // ---------------------------------------------------------------------------
  // 5. Appointments
  // ---------------------------------------------------------------------------
  const today = new Date();
  const day = 86_400_000;
  const appointmentOffsets = [-30, -14, -7, -3, -1, 0, 0, 1, 3, 7, 14];
  const appointmentServices = [discovery, review];
  await db
    .insert(schema.appointments)
    .values(
      appointmentOffsets.map((offset, i) => {
        // Business-timezone wall-clock times, wherever the seed runs.
        const hour = String(10 + (i % 4)).padStart(2, "0");
        const start = parseBusinessDateTime(
          `${addDaysToKey(todayKey(), offset)}T${hour}:00`,
        ) as Date;
        const svc = appointmentServices[i % 2];
        const customerIndex = i % customerCount;
        return {
          id: id(3, i + 1),
          customerId: id(1, customerIndex + 1),
          // The hero lead's discovery call is linked to her enquiry.
          leadId: i === 2 ? id(2, 1) : null,
          staffId: i % 3 === 0 ? owner : consultants[i % 2],
          title: `${svc.name} — ${customerSeed[customerIndex].company}`,
          description: "Booked via the Northstar website.",
          serviceId: svc.id,
          serviceType: svc.name,
          startTime: start,
          endTime: new Date(start.getTime() + svc.durationMinutes * 60_000),
          status:
            offset < 0
              ? ("completed" as const)
              : i % 3
                ? ("scheduled" as const)
                : ("confirmed" as const),
          notes: offset < 0 ? "Follow-up summary shared by email." : null,
          reminderSentAt: null,
          reviewRequestedAt: null,
        };
      }),
    )
    .onConflictDoUpdate({
      target: schema.appointments.id,
      set: refresh(
        schema.appointments,
        "customerId",
        "leadId",
        "title",
        "serviceId",
        "serviceType",
        "startTime",
        "endTime",
        "status",
        "staffId",
        "notes",
        "reminderSentAt",
        "reviewRequestedAt",
      ),
    });

  // Two fresh enquiries from the public site: a booking awaiting confirmation
  // (Appointments → Requests) and a detailed quote request.
  await db
    .insert(schema.leads)
    .values([
      {
        id: id(2, 19),
        name: "Siddharth Patil",
        email: customerSeed[1].email,
        phone: "+91 90000 01002",
        phoneE164: "+919000001002",
        company: customerSeed[1].company,
        serviceId: review.id,
        serviceRequested: review.name,
        message:
          "Would like a review of our new showroom website before we run ads.",
        status: "new" as const,
        source: "website" as const,
        intent: "booking" as const,
        preferredContact: "whatsapp" as const,
        customerId: id(1, 2),
        utmSource: "instagram",
        utmMedium: "social",
      },
      {
        id: id(2, 20),
        name: "Leena Fernandes",
        email: "leena@fernandesevents.example",
        phone: null,
        company: "Fernandes Events",
        serviceId: strategy.id,
        serviceRequested: strategy.name,
        message:
          "We plan corporate events and want a 6-month marketing plan.\n\nLocation: Kalyani Nagar, Pune\n\nBudget: around ₹40,000",
        status: "new" as const,
        source: "website" as const,
        intent: "quote" as const,
        preferredContact: "email" as const,
        utmSource: "google",
        utmMedium: "cpc",
        utmCampaign: "strategy-pune",
      },
    ])
    .onConflictDoUpdate({
      target: schema.leads.id,
      set: refresh(
        schema.leads,
        "name",
        "email",
        "message",
        "status",
        "assignedTo",
        "customerId",
      ),
    });
  // The next weekday at least two days out, so it lands inside opening hours.
  let requestDay = addDaysToKey(todayKey(), 2);
  while ([0, 6].includes(new Date(`${requestDay}T12:00:00Z`).getUTCDay())) {
    requestDay = addDaysToKey(requestDay, 1);
  }
  const requestStart = parseBusinessDateTime(`${requestDay}T11:00`) as Date;
  await db
    .insert(schema.appointments)
    .values({
      id: id(3, 12),
      customerId: id(1, 2),
      leadId: id(2, 19),
      serviceId: review.id,
      serviceType: review.name,
      title: `${review.name} — ${customerSeed[1].company}`,
      description:
        "Would like a review of our new showroom website before we run ads.",
      startTime: requestStart,
      endTime: new Date(
        requestStart.getTime() + review.durationMinutes * 60_000,
      ),
      status: "pending",
      staffId: null,
    })
    .onConflictDoUpdate({
      target: schema.appointments.id,
      set: refresh(
        schema.appointments,
        "startTime",
        "endTime",
        "status",
        "staffId",
      ),
    });

  // ---------------------------------------------------------------------------
  // 6. Quotes & invoices (current)
  // ---------------------------------------------------------------------------
  const money = (n: number) => n.toFixed(2);
  const withTax = (subtotal: number) => {
    const tax = Math.round(subtotal * 0.18);
    return {
      subtotal: money(subtotal),
      tax: money(tax),
      total: money(subtotal + tax),
    };
  };
  const quoteSeed = [
    // 1 — Hero: Kavya accepted the Marketing strategy package.
    {
      customer: 0,
      lead: 1,
      status: "accepted" as const,
      item: strategy.name,
      amount: 25000,
    },
    {
      customer: 1,
      lead: null,
      status: "sent" as const,
      item: review.name,
      amount: 5000,
    },
    {
      customer: 2,
      lead: 10,
      status: "accepted" as const,
      item: strategy.name,
      amount: 30000,
    },
    {
      customer: 3,
      lead: 4,
      status: "rejected" as const,
      item: retainer.name,
      amount: 18000,
    },
    {
      customer: 4,
      lead: null,
      status: "draft" as const,
      item: retainer.name,
      amount: 20000,
    },
  ];
  await db
    .insert(schema.quotes)
    .values(
      quoteSeed.map((q, i) => ({
        id: id(4, i + 1),
        quoteNumber: `NS-Q-${String(i + 1).padStart(3, "0")}`,
        customerId: id(1, q.customer + 1),
        leadId: q.lead === null ? null : id(2, q.lead),
        ...withTax(q.amount),
        status: q.status,
        validUntil: addDaysToKey(todayKey(), 30),
        notes:
          i === 0
            ? "Includes positioning workshop, channel plan, content calendar and 90-day roadmap."
            : null,
        respondedAt:
          q.status === "accepted" || q.status === "rejected"
            ? new Date(today.getTime() - 6 * day)
            : null,
        respondedByName:
          q.status === "accepted" || q.status === "rejected"
            ? customerSeed[q.customer].name
            : null,
        declineReason:
          q.status === "rejected" ? "Going ahead next quarter instead." : null,
      })),
    )
    .onConflictDoUpdate({
      target: schema.quotes.id,
      set: refresh(
        schema.quotes,
        "status",
        "leadId",
        "validUntil",
        "respondedAt",
        "respondedByName",
        "declineReason",
      ),
    });
  await db
    .insert(schema.quoteItems)
    .values(
      quoteSeed.map((q, i) => ({
        id: id(5, i + 1),
        quoteId: id(4, i + 1),
        description: q.item,
        quantity: 1,
        unitPrice: money(q.amount),
        total: money(q.amount),
      })),
    )
    .onConflictDoUpdate({
      target: schema.quoteItems.id,
      set: refresh(schema.quoteItems, "description", "unitPrice", "total"),
    });

  const invoiceSeed = [
    // 1 — Hero: invoice from Kavya's accepted quote, part-paid online, balance open
    //     so visitors can try checkout from the portal / pay link.
    {
      customer: 0,
      quote: 1,
      status: "sent" as const,
      item: strategy.name,
      amount: 25000,
      sentDaysAgo: 5,
      dueInDays: 9,
    },
    // 2 — Kavya's discovery consultation, paid by UPI.
    {
      customer: 0,
      quote: null,
      status: "paid" as const,
      item: discovery.name,
      amount: 1500,
      sentDaysAgo: 12,
      dueInDays: 2,
    },
    {
      customer: 2,
      quote: 3,
      status: "paid" as const,
      item: strategy.name,
      amount: 30000,
      sentDaysAgo: 9,
      dueInDays: 5,
    },
    {
      customer: 5,
      quote: null,
      status: "overdue" as const,
      item: review.name,
      amount: 5000,
      sentDaysAgo: 24,
      dueInDays: -10,
    },
    {
      customer: 1,
      quote: null,
      status: "draft" as const,
      item: review.name,
      amount: 5000,
      sentDaysAgo: null,
      dueInDays: 14,
    },
  ];
  await db
    .insert(schema.invoices)
    .values(
      invoiceSeed.map((inv, i) => ({
        id: id(6, i + 1),
        invoiceNumber: `NS-INV-${String(i + 1).padStart(3, "0")}`,
        customerId: id(1, inv.customer + 1),
        quoteId: inv.quote === null ? null : id(4, inv.quote),
        ...withTax(inv.amount),
        status: inv.status,
        dueDate: addDaysToKey(todayKey(), inv.dueInDays),
        notes: null,
        sentAt:
          inv.sentDaysAgo === null
            ? null
            : new Date(today.getTime() - inv.sentDaysAgo * day),
        paidAt:
          inv.status === "paid" ? new Date(today.getTime() - 3 * day) : null,
        reminderCount: inv.status === "overdue" ? 1 : 0,
        lastReminderAt:
          inv.status === "overdue" ? new Date(today.getTime() - 3 * day) : null,
        voidReason: null,
      })),
    )
    .onConflictDoUpdate({
      target: schema.invoices.id,
      set: refresh(
        schema.invoices,
        "status",
        "dueDate",
        "sentAt",
        "paidAt",
        "reminderCount",
        "lastReminderAt",
        "voidReason",
      ),
    });
  await db
    .insert(schema.invoiceItems)
    .values(
      invoiceSeed.map((inv, i) => ({
        id: id(7, i + 1),
        invoiceId: id(6, i + 1),
        description: inv.item,
        quantity: 1,
        unitPrice: money(inv.amount),
        total: money(inv.amount),
      })),
    )
    .onConflictDoUpdate({
      target: schema.invoiceItems.id,
      set: refresh(schema.invoiceItems, "description", "unitPrice", "total"),
    });

  // Test payments visitors made on demo invoices are removed with each reset.
  const seededPaymentIds = [id(8, 1), id(8, 2), id(8, 3)];
  await db.delete(schema.payments).where(
    and(
      inArray(
        schema.payments.invoiceId,
        invoiceSeed.map((_, i) => id(6, i + 1)),
      ),
      notInArray(schema.payments.id, seededPaymentIds),
    ),
  );
  await db
    .insert(schema.payments)
    .values([
      // Advance on the hero invoice, paid online → "Part paid" with a balance.
      {
        id: id(8, 1),
        invoiceId: id(6, 1),
        amount: "10000.00",
        currency: "INR",
        status: "captured" as const,
        method: "razorpay" as const,
        reference: "pay_DEMO0000000001",
        paidAt: new Date(today.getTime() - 4 * day),
        razorpayResponse: { demo: true },
      },
      {
        id: id(8, 2),
        invoiceId: id(6, 2),
        amount: withTax(1500).total,
        currency: "INR",
        status: "captured" as const,
        method: "upi" as const,
        reference: "UTR 000000000001",
        paidAt: new Date(today.getTime() - 3 * day),
        razorpayResponse: { demo: true },
      },
      {
        id: id(8, 3),
        invoiceId: id(6, 3),
        amount: withTax(30000).total,
        currency: "INR",
        status: "captured" as const,
        method: "bank_transfer" as const,
        reference: "NEFT DEMO000001",
        paidAt: new Date(today.getTime() - 3 * day),
        razorpayResponse: { demo: true },
      },
    ])
    .onConflictDoUpdate({
      target: schema.payments.id,
      set: refresh(
        schema.payments,
        "amount",
        "status",
        "method",
        "reference",
        "paidAt",
      ),
    });

  // ---------------------------------------------------------------------------
  // 7. Inbox: portal thread, two WhatsApp threads and an email enquiry.
  //    Reset on every run, so whatever visitors sent in the demo goes away.
  // ---------------------------------------------------------------------------
  const demoCustomerIds = Array.from({ length: customerCount }, (_, i) =>
    id(1, i + 1),
  );
  const inboxLeadIds = [id(2, 30), id(2, 31)];
  await db.delete(schema.conversations).where(
    or(
      inArray(schema.conversations.customerId, demoCustomerIds),
      inArray(schema.conversations.leadId, [
        ...inboxLeadIds,
        ...Array.from({ length: 20 }, (_, i) => id(2, i + 1)),
      ]),
      inArray(
        schema.conversations.id,
        Array.from({ length: 4 }, (_, i) => id(18, i + 1)),
      ),
    ),
  );
  await db.delete(schema.messages).where(
    inArray(
      schema.messages.id,
      Array.from({ length: 12 }, (_, i) => id(9, i + 1)),
    ),
  );
  await db
    .insert(schema.leads)
    .values([
      {
        id: id(2, 30),
        name: "Rahul Verma",
        email: null,
        phone: "+919000002030",
        phoneE164: "+919000002030",
        company: "Verma Sweets",
        message:
          "Hi, do you help small food brands with marketing? We want more festive orders.",
        status: "new",
        source: "whatsapp",
        preferredContact: "whatsapp",
      },
      {
        id: id(2, 31),
        name: "Anita Desai",
        email: "anita@desaiwellness.example",
        company: "Desai Wellness",
        message:
          "Quote for a brand & website review\n\nWe run two wellness centres in Pune — could you quote for a full review next month?",
        status: "new",
        source: "email",
        preferredContact: "email",
      },
    ])
    .onConflictDoUpdate({
      target: schema.leads.id,
      set: refresh(schema.leads, "status", "assignedTo", "customerId", "email"),
    });

  const minutesAgo = (minutes: number) =>
    new Date(today.getTime() - minutes * 60_000);
  await db.insert(schema.conversations).values([
    {
      id: id(18, 1),
      channel: "portal" as const,
      externalKey: id(1, 1),
      contactName: customerSeed[0].name,
      customerId: id(1, 1),
      assignedTo: ishita,
      unreadCount: 1,
      lastMessageAt: minutesAgo(50),
      lastInboundAt: minutesAgo(50),
      lastMessagePreview: "Perfect, I'll pay the balance this week. Thanks!",
    },
    {
      id: id(18, 2),
      channel: "whatsapp" as const,
      externalKey: "+919000002030",
      contactName: "Rahul Verma",
      leadId: id(2, 30),
      unreadCount: 1,
      lastMessageAt: minutesAgo(120),
      lastInboundAt: minutesAgo(120),
      lastMessagePreview: "Hi, do you help small food brands with marketing?",
    },
    {
      id: id(18, 3),
      channel: "whatsapp" as const,
      externalKey: customerPhone(1),
      contactName: customerSeed[1].name,
      customerId: id(1, 2),
      assignedTo: rohan,
      lastMessageAt: minutesAgo(3 * 24 * 60 - 30),
      lastInboundAt: minutesAgo(3 * 24 * 60),
      lastMessagePreview: "Sure — pick any free slot here:",
    },
    {
      id: id(18, 4),
      channel: "email" as const,
      externalKey: "anita@desaiwellness.example",
      contactName: "Anita Desai",
      leadId: id(2, 31),
      subject: "Quote for a brand & website review",
      unreadCount: 1,
      lastMessageAt: minutesAgo(25),
      lastInboundAt: minutesAgo(25),
      lastMessagePreview: "We run two wellness centres in Pune — could you…",
    },
  ]);
  await db.insert(schema.messages).values([
    {
      id: id(9, 1),
      conversationId: id(18, 1),
      customerId: id(1, 1),
      senderId: kavyaUser,
      direction: "inbound" as const,
      channel: "portal" as const,
      body: "Hi Ishita, thanks for the call! Could you share the strategy package details?",
      status: "received" as const,
      createdAt: minutesAgo(7 * 24 * 60),
    },
    {
      id: id(9, 2),
      conversationId: id(18, 1),
      customerId: id(1, 1),
      senderId: ishita,
      direction: "outbound" as const,
      channel: "portal" as const,
      body: "Of course! Your quote is in the portal. Once accepted we'll send the invoice — a 40% advance gets us started.",
      createdAt: minutesAgo(7 * 24 * 60 - 90),
    },
    {
      id: id(9, 3),
      conversationId: id(18, 1),
      customerId: id(1, 1),
      senderId: kavyaUser,
      direction: "inbound" as const,
      channel: "portal" as const,
      body: "Perfect, I'll pay the balance this week. Thanks!",
      status: "received" as const,
      createdAt: minutesAgo(50),
    },
    {
      id: id(9, 4),
      conversationId: id(18, 2),
      direction: "inbound" as const,
      channel: "whatsapp" as const,
      body: "Hi, do you help small food brands with marketing? We want more festive orders.",
      externalId: "wamid.demo.seed-1",
      status: "received" as const,
      createdAt: minutesAgo(120),
    },
    {
      id: id(9, 5),
      conversationId: id(18, 3),
      customerId: id(1, 2),
      direction: "inbound" as const,
      channel: "whatsapp" as const,
      body: "Hi! Can we move Thursday's review session to next week?",
      externalId: "wamid.demo.seed-2",
      status: "received" as const,
      createdAt: minutesAgo(3 * 24 * 60),
    },
    {
      id: id(9, 6),
      conversationId: id(18, 3),
      customerId: id(1, 2),
      senderId: rohan,
      direction: "outbound" as const,
      channel: "whatsapp" as const,
      body: `Sure — pick any free slot here: ${bookingLink}`,
      status: "read" as const,
      createdAt: minutesAgo(3 * 24 * 60 - 30),
    },
    {
      id: id(9, 7),
      conversationId: id(18, 4),
      direction: "inbound" as const,
      channel: "email" as const,
      subject: "Quote for a brand & website review",
      body: "Hello,\n\nWe run two wellness centres in Pune — could you quote for a full brand & website review next month?\n\nThanks,\nAnita",
      externalId: "<demo-seed-1@northstar.example>",
      status: "received" as const,
      createdAt: minutesAgo(25),
    },
  ]);

  await db
    .insert(schema.files)
    .values([
      {
        id: id(10, 1),
        customerId: id(1, 1),
        uploadedBy: kavyaUser,
        name: "Studio brief",
        url: "/demo/studio-brief.txt",
        mimeType: "text/plain",
        sizeBytes: 160,
      },
      {
        id: id(10, 2),
        customerId: id(1, 2),
        uploadedBy: rohan,
        name: "Website review notes",
        url: "/demo/website-review-notes.txt",
        mimeType: "text/plain",
        sizeBytes: 160,
      },
    ])
    .onConflictDoNothing();
  await db
    .insert(schema.activityLogs)
    .values(
      Array.from({ length: 12 }, (_, i) => ({
        id: id(11, i + 1),
        userId: [owner, ishita, rohan, sneha][i % 4],
        entityType: i % 2 ? "appointment" : "lead",
        entityId: id(i % 2 ? 3 : 2, (i % 2 ? i % 11 : i % leadCount) + 1),
        action: i % 3 ? "updated" : "created",
        metadata: { demo: true },
      })),
    )
    .onConflictDoNothing();

  // ---------------------------------------------------------------------------
  // 8. Six months of history for the dashboard charts & KPIs
  // ---------------------------------------------------------------------------
  const monthsAgo = (n: number, dayOfMonth = 15) =>
    new Date(today.getFullYear(), today.getMonth() - n, dayOfMonth);

  type QuoteStatus = (typeof schema.quoteStatus.enumValues)[number];
  type InvoiceStatus = (typeof schema.invoiceStatus.enumValues)[number];

  const quoteStatusByMonth: Array<[QuoteStatus, QuoteStatus]> = [
    ["accepted", "sent"],
    ["accepted", "draft"],
    ["accepted", "rejected"],
    ["accepted", "expired"],
    ["accepted", "sent"],
    ["accepted", "accepted"],
  ];
  const invoiceStatusByMonth: Array<[InvoiceStatus, InvoiceStatus]> = [
    ["paid", "sent"],
    ["paid", "draft"],
    ["paid", "cancelled"],
    ["paid", "overdue"],
    ["paid", "sent"],
    ["paid", "paid"],
  ];
  const historicalItems = [discovery, review, strategy, retainer];
  const historicalAmounts = [1500, 5000, 25000, 18000];
  const historicalMethods = ["razorpay", "upi", "bank_transfer"] as const;

  type Doc = {
    id: string;
    customerId: string;
    createdAt: Date;
    subtotal: string;
    tax: string;
    total: string;
    notes: string;
  };
  const backdatedQuotes: Array<
    Doc & { quoteNumber: string; status: QuoteStatus; validUntil: string }
  > = [];
  const backdatedInvoices: Array<
    Doc & {
      invoiceNumber: string;
      status: InvoiceStatus;
      dueDate: string;
      sentAt: Date | null;
      paidAt: Date | null;
    }
  > = [];
  const backdatedItems: string[] = [];
  const backdatedPayments: Array<{
    id: string;
    invoiceId: string;
    amount: string;
    currency: string;
    status: "captured";
    method: (typeof historicalMethods)[number];
    createdAt: Date;
    paidAt: Date;
    razorpayResponse: { demo: boolean };
  }> = [];

  for (let m = 0; m < 6; m++) {
    for (let slot = 0; slot < 2; slot++) {
      const n = m * 2 + slot + 1;
      const createdAt = monthsAgo(m, 8 + slot * 9);
      const customerId = id(1, ((m + slot) % customerCount) + 1);
      const itemIndex = (m + slot * 3) % historicalItems.length;
      const amounts = withTax(historicalAmounts[itemIndex] + m * 500);
      const quoteStatus = quoteStatusByMonth[m][slot];
      const invoiceStatus = invoiceStatusByMonth[m][slot];
      const paidAt = new Date(createdAt.getTime() + (2 + ((n * 5) % 11)) * day);
      const dateKey = createdAt.toISOString().slice(0, 10);
      backdatedItems.push(historicalItems[itemIndex].name);

      backdatedQuotes.push({
        id: id(12, n),
        quoteNumber: `NS-Q-H${String(n).padStart(3, "0")}`,
        customerId,
        createdAt,
        ...amounts,
        status: quoteStatus,
        validUntil: addDaysToKey(dateKey, 30),
        notes: "Historical demo quote",
      });
      backdatedInvoices.push({
        id: id(14, n),
        invoiceNumber: `NS-INV-H${String(n).padStart(3, "0")}`,
        customerId,
        createdAt,
        ...amounts,
        status: invoiceStatus,
        dueDate: addDaysToKey(dateKey, 14),
        notes: "Historical demo invoice",
        sentAt: invoiceStatus === "draft" ? null : createdAt,
        // Paid 2–12 days after sending, so "avg. days to pay" has a spread.
        paidAt: invoiceStatus === "paid" ? paidAt : null,
      });
      if (invoiceStatus === "paid") {
        backdatedPayments.push({
          id: id(16, n),
          invoiceId: id(14, n),
          amount: amounts.total,
          currency: "INR",
          status: "captured",
          method: historicalMethods[n % historicalMethods.length],
          createdAt: new Date(createdAt.getTime() + day),
          paidAt,
          razorpayResponse: { demo: true },
        });
      }
    }
  }

  await db
    .insert(schema.quotes)
    .values(backdatedQuotes)
    .onConflictDoUpdate({
      target: schema.quotes.id,
      set: refresh(schema.quotes, "createdAt", "status", "validUntil"),
    });
  await db
    .insert(schema.quoteItems)
    .values(
      backdatedQuotes.map((quote, i) => ({
        id: id(13, i + 1),
        quoteId: quote.id,
        description: backdatedItems[i],
        quantity: 1,
        unitPrice: quote.subtotal,
        total: quote.subtotal,
      })),
    )
    .onConflictDoNothing();
  await db
    .insert(schema.invoices)
    .values(backdatedInvoices)
    .onConflictDoUpdate({
      target: schema.invoices.id,
      set: refresh(
        schema.invoices,
        "createdAt",
        "status",
        "dueDate",
        "sentAt",
        "paidAt",
      ),
    });
  await db
    .insert(schema.invoiceItems)
    .values(
      backdatedInvoices.map((invoice, i) => ({
        id: id(15, i + 1),
        invoiceId: invoice.id,
        description: backdatedItems[i],
        quantity: 1,
        unitPrice: invoice.subtotal,
        total: invoice.subtotal,
      })),
    )
    .onConflictDoNothing();
  await db
    .insert(schema.payments)
    .values(backdatedPayments)
    .onConflictDoUpdate({
      target: schema.payments.id,
      set: refresh(schema.payments, "createdAt", "status", "method", "paidAt"),
    });

  // ---------------------------------------------------------------------------
  // 9. CRM extras: lead values, speed-to-lead, tasks, a note, notifications
  // ---------------------------------------------------------------------------
  const sampleLeadIds = Array.from({ length: leadCount }, (_, i) =>
    id(2, i + 1),
  );
  await db
    .update(schema.leads)
    .set({
      estimatedValue: sql`(5000 + right(${schema.leads.id}::text, 2)::int * 1500)::numeric`,
      firstResponseAt: sql`case when ${schema.leads.status} <> 'new' then ${schema.leads.createdAt} + (right(${schema.leads.id}::text, 2)::int % 5 + 1) * interval '37 minutes' else null end`,
      lostReason: sql`case when ${schema.leads.status} = 'lost' then 'Budget moved to next quarter' else null end`,
    })
    .where(inArray(schema.leads.id, sampleLeadIds));
  await db
    .update(schema.leads)
    .set({ estimatedValue: "25000.00" })
    .where(inArray(schema.leads.id, [id(2, 1), id(2, 30)]));

  const taskIds = Array.from({ length: 5 }, (_, i) => id(19, i + 1));
  await db.delete(schema.tasks).where(inArray(schema.tasks.id, taskIds));
  await db.insert(schema.tasks).values([
    {
      id: taskIds[0],
      title: "Reply to Rahul about the festive campaign",
      dueDate: todayKey(),
      assignedTo: ishita,
      createdBy: owner,
      leadId: id(2, 30),
    },
    {
      id: taskIds[1],
      title: "Send Siddharth the revised review quote",
      dueDate: addDaysToKey(todayKey(), -1),
      assignedTo: rohan,
      createdBy: owner,
      customerId: id(1, 2),
    },
    {
      id: taskIds[2],
      title: "Schedule Kavya's strategy kickoff workshop",
      dueDate: todayKey(),
      assignedTo: ishita,
      createdBy: owner,
      customerId: id(1, 1),
    },
    {
      id: taskIds[3],
      title: "Ask Anita how many locations to include",
      dueDate: addDaysToKey(todayKey(), 2),
      assignedTo: sneha,
      createdBy: owner,
      leadId: id(2, 31),
    },
    {
      id: taskIds[4],
      title: "Chase FitForge overdue invoice",
      dueDate: addDaysToKey(todayKey(), -2),
      completedAt: new Date(today.getTime() - day),
      assignedTo: sneha,
      createdBy: owner,
      customerId: id(1, 6),
    },
  ]);

  await db.delete(schema.notes).where(eq(schema.notes.id, id(20, 1)));
  await db.insert(schema.notes).values({
    id: id(20, 1),
    leadId: id(2, 1),
    authorId: ishita,
    body: "Discovery call done. Wants more wedding & brand-shoot bookings; budget ~₹25k. Sent strategy package quote.",
  });

  const notificationIds = Array.from({ length: 3 }, (_, i) => id(21, i + 1));
  await db
    .delete(schema.notifications)
    .where(inArray(schema.notifications.id, notificationIds));
  await db.insert(schema.notifications).values([
    {
      id: notificationIds[0],
      userId: owner,
      title: "New email enquiry from Anita Desai",
      body: "We run two wellness centres in Pune — could you quote for a review?",
      href: `/inbox/${id(18, 4)}`,
      createdAt: minutesAgo(25),
    },
    {
      id: notificationIds[1],
      userId: owner,
      title: "New WhatsApp enquiry from Rahul Verma",
      body: "Hi, do you help small food brands with marketing?",
      href: `/inbox/${id(18, 2)}`,
      createdAt: minutesAgo(120),
    },
    {
      id: notificationIds[2],
      userId: owner,
      title: "Payment received for NS-INV-001",
      body: "₹10,000.00 advance via Razorpay",
      href: `/invoices/${id(6, 1)}`,
      readAt: new Date(today.getTime() - 3 * day),
      createdAt: new Date(today.getTime() - 4 * day),
    },
  ]);

  // ---------------------------------------------------------------------------
  // 10. Built-in inbox / WhatsApp message templates
  // ---------------------------------------------------------------------------
  const builtInTemplates = [
    {
      key: "booking_link",
      name: "Send booking link",
      body: "Hi {{name}}, you can pick a time that works best for you with {{business_name}} here: {{booking_link}}",
      sortOrder: 1,
    },
    {
      key: "quote_link",
      name: "Send quote link",
      body: "Hi {{name}}, your quote from {{business_name}} is ready to review and accept here: {{quote_link}}",
      sortOrder: 2,
    },
    {
      key: "invoice_link",
      name: "Send invoice payment link",
      body: "Hi {{name}}, here is the invoice and payment link from {{business_name}}: {{pay_link}}",
      sortOrder: 3,
    },
    {
      key: "review_request",
      name: "Ask for a Google review",
      body: "Hi {{name}}, thank you for working with {{business_name}}! If you had a great experience, we'd really appreciate a quick review here: {{review_link}}",
      sortOrder: 4,
    },
  ];
  for (const tpl of builtInTemplates) {
    await db
      .insert(schema.messageTemplates)
      .values(tpl)
      .onConflictDoNothing({ target: schema.messageTemplates.key });
  }

  console.log(
    `Northstar demo seed completed. Log in with owner@demo.com / staff@demo.com / customer@demo.com (password: ${demoPassword}).`,
  );
}

main().catch((error) => {
  console.error("Northstar demo seed failed:", error);
  process.exitCode = 1;
});
