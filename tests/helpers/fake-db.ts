export type Condition = {
  op: string;
  col?: unknown;
  val?: unknown;
  vals?: unknown[];
  conds?: Condition[];
  text?: string;
};

export function flattenConditions(cond: Condition | undefined): Condition[] {
  if (!cond) return [];
  if (cond.op === "and" && cond.conds) {
    return cond.conds.flatMap(flattenConditions);
  }
  return [cond];
}

export function drizzleOpStubs() {
  return {
    eq: (col: unknown, val: unknown): Condition => ({ op: "eq", col, val }),
    ne: (col: unknown, val: unknown): Condition => ({ op: "ne", col, val }),
    inArray: (col: unknown, vals: unknown[]): Condition => ({
      op: "inArray",
      col,
      vals,
    }),
    notInArray: (col: unknown, vals: unknown[]): Condition => ({
      op: "notInArray",
      col,
      vals,
    }),
    and: (...conds: (Condition | undefined)[]): Condition => ({
      op: "and",
      conds: conds.filter((c): c is Condition => Boolean(c)),
    }),
    or: (...conds: (Condition | undefined)[]): Condition => ({
      op: "or",
      conds: conds.filter((c): c is Condition => Boolean(c)),
    }),
    lt: (col: unknown, val: unknown): Condition => ({ op: "lt", col, val }),
    gt: (col: unknown, val: unknown): Condition => ({ op: "gt", col, val }),
    gte: (col: unknown, val: unknown): Condition => ({ op: "gte", col, val }),
    isNull: (col: unknown): Condition => ({ op: "isNull", col }),
    isNotNull: (col: unknown): Condition => ({ op: "isNotNull", col }),
    desc: (col: unknown): Condition => ({ op: "desc", col }),
    sql: Object.assign(
      (strings: TemplateStringsArray, ...values: unknown[]) => {
        const expr = {
          op: "sql",
          text: strings.join("?"),
          values,
          mapWith: () => expr,
        };
        return expr;
      },
      {
        raw: (rawText: string) => ({ op: "sql_raw", text: rawText }),
      },
    ),
  };
}

export type InvoiceState = {
  id: string;
  invoiceNumber: string;
  total: string;
  status: "draft" | "sent" | "paid" | "overdue" | "cancelled";
  dueDate: string | null;
  paidAt: Date | null;
  customer: { name: string } | null;
};

export type PaymentState = {
  id: string;
  invoiceId: string;
  amount: string;
  currency: string;
  status: "created" | "captured" | "failed" | "refunded" | "cancelled";
  method: "razorpay" | "bank_transfer" | "upi" | "cash" | "other";
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  razorpayResponse?: unknown;
  paidAt: Date | null;
  signatureVerifiedAt: Date | null;
};

export type WebhookEventState = {
  id: string;
  provider: string;
  eventId: string;
  eventType: string;
  payload: Record<string, unknown> | null;
  claimedAt: Date | null;
  attempts: number;
  processedAt: Date | null;
  error: string | null;
};

export function createPaymentStore() {
  return {
    invoices: new Map<string, InvoiceState>(),
    payments: new Map<string, PaymentState>(),
    webhookEvents: new Map<string, WebhookEventState>(),
  };
}
