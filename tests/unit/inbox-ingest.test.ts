import { beforeEach, describe, expect, it, vi } from "vitest";
import { conversations, leads, messages } from "@/db/schema";
import { type Condition, flattenConditions } from "../helpers/fake-db";

type LeadRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  phoneE164: string | null;
  status: string;
  assignedTo: string | null;
};

type ConversationRow = {
  id: string;
  channel: "whatsapp" | "email" | "portal";
  externalKey: string;
  contactName: string | null;
  customerId: string | null;
  leadId: string | null;
  assignedTo: string | null;
  subject: string | null;
  status: "open" | "closed";
  replyToken: string;
  unreadCount: number;
  optedOutAt: Date | null;
};

type MessageRow = {
  id: string;
  conversationId: string;
  externalId: string | null;
  direction: "inbound" | "outbound";
  status: string;
  error: string | null;
  body: string;
};

const store = {
  leads: new Map<string, LeadRow>(),
  conversations: new Map<string, ConversationRow>(),
  messages: new Map<string, MessageRow>(),
};

const mocks = {
  findCustomerByContact: vi.fn<(...args: unknown[]) => Promise<unknown>>(
    async () => null,
  ),
  notifyTeam: vi.fn(async () => undefined),
  logActivity: vi.fn(async () => undefined),
  fetchReceivedEmail: vi.fn(),
  fetchReceivedAttachments: vi.fn(async () => []),
  fetchWhatsAppMedia: vi.fn(async () => null),
};

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  const { drizzleOpStubs } = await import("../helpers/fake-db");
  return { ...actual, ...drizzleOpStubs() };
});

vi.mock("@/lib/contacts", () => ({
  findCustomerByContact: (...args: unknown[]) =>
    mocks.findCustomerByContact(...args),
}));

vi.mock("@/lib/notify", () => ({
  notifyTeam: (...args: unknown[]) => mocks.notifyTeam(...(args as [])),
}));

vi.mock("@/lib/audit", () => ({
  logActivity: (...args: unknown[]) => mocks.logActivity(...(args as [])),
}));

vi.mock("@/lib/channels/email", () => ({
  fetchReceivedEmail: (...args: unknown[]) => mocks.fetchReceivedEmail(...args),
  fetchReceivedAttachments: (...args: unknown[]) =>
    mocks.fetchReceivedAttachments(...(args as [])),
}));

vi.mock("@/lib/channels/whatsapp", () => ({
  fetchWhatsAppMedia: (...args: unknown[]) =>
    mocks.fetchWhatsAppMedia(...(args as [])),
}));

let seq = 0;
const nextId = (prefix: string) => `${prefix}-${++seq}`;

vi.mock("@/db", () => ({
  db: {
    insert: (table: unknown) => ({
      values: (row: Record<string, unknown>) => {
        if (table === leads) {
          const lead: LeadRow = {
            id: nextId("lead"),
            name: String(row.name),
            email: (row.email as string | null) ?? null,
            phone: (row.phone as string | null) ?? null,
            phoneE164: (row.phoneE164 as string | null) ?? null,
            status: String(row.status ?? "new"),
            assignedTo: null,
          };
          store.leads.set(lead.id, lead);
          return {
            returning: async () => [lead],
          };
        }
        if (table === conversations) {
          return {
            onConflictDoNothing: async () => {
              const exists = [...store.conversations.values()].some(
                (c) =>
                  c.channel === row.channel &&
                  c.externalKey === row.externalKey,
              );
              if (!exists) {
                const conv: ConversationRow = {
                  id: nextId("conv"),
                  channel: row.channel as ConversationRow["channel"],
                  externalKey: String(row.externalKey),
                  contactName: (row.contactName as string | null) ?? null,
                  customerId: (row.customerId as string | null) ?? null,
                  leadId: (row.leadId as string | null) ?? null,
                  assignedTo: (row.assignedTo as string | null) ?? null,
                  subject: (row.subject as string | null) ?? null,
                  status: "open",
                  replyToken: nextId("rtok"),
                  unreadCount: 0,
                  optedOutAt: null,
                };
                store.conversations.set(conv.id, conv);
              }
            },
          };
        }
        if (table === messages) {
          return {
            onConflictDoNothing: () => ({
              returning: async () => {
                if (
                  row.externalId &&
                  [...store.messages.values()].some(
                    (m) => m.externalId === row.externalId,
                  )
                ) {
                  return [];
                }
                const msg: MessageRow = {
                  id: nextId("msg"),
                  conversationId: String(row.conversationId),
                  externalId: (row.externalId as string | null) ?? null,
                  direction:
                    (row.direction as "inbound" | "outbound") ?? "inbound",
                  status: String(row.status ?? "received"),
                  error: null,
                  body: String(row.body ?? ""),
                };
                store.messages.set(msg.id, msg);
                return [{ id: msg.id }];
              },
            }),
          };
        }
        return { returning: async () => [] };
      },
    }),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: async (where: Condition) => {
          const conds = flattenConditions(where);
          if (table === conversations) {
            const id = conds.find(
              (c) => c.op === "eq" && c.col === conversations.id,
            )?.val;
            const conv = id ? store.conversations.get(String(id)) : undefined;
            if (conv) {
              conv.unreadCount += 1;
              conv.status = "open";
              if ("optedOutAt" in values) {
                conv.optedOutAt = (values.optedOutAt as Date | null) ?? null;
              }
            }
          } else if (table === messages) {
            const id = conds.find(
              (c) => c.op === "eq" && c.col === messages.id,
            )?.val;
            const msg = id ? store.messages.get(String(id)) : undefined;
            if (msg) {
              if (typeof values.status === "string") msg.status = values.status;
              if ("error" in values) {
                msg.error = (values.error as string | null) ?? null;
              }
            }
          }
        },
      }),
    }),
    query: {
      messages: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          for (const msg of store.messages.values()) {
            const matches = conds.every((c) => {
              if (c.op === "eq" && c.col === messages.externalId) {
                return msg.externalId === c.val;
              }
              if (c.op === "eq" && c.col === messages.direction) {
                return msg.direction === c.val;
              }
              return true;
            });
            if (matches) return msg;
          }
          return null;
        },
      },
      conversations: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          for (const conv of store.conversations.values()) {
            const matches = conds.every((c) => {
              if (c.op === "eq" && c.col === conversations.replyToken) {
                return conv.replyToken === c.val;
              }
              if (c.op === "eq" && c.col === conversations.channel) {
                return conv.channel === c.val;
              }
              if (c.op === "eq" && c.col === conversations.externalKey) {
                return conv.externalKey === c.val;
              }
              return true;
            });
            if (matches) return conv;
          }
          return null;
        },
      },
      leads: {
        findFirst: async ({ where }: { where: Condition }) => {
          const conds = flattenConditions(where);
          for (const lead of store.leads.values()) {
            const matches = conds.every((c) => {
              if (c.op === "eq" && c.col === leads.phoneE164) {
                return lead.phoneE164 === c.val;
              }
              if (c.op === "inArray" && c.col === leads.status) {
                return (c.vals ?? []).includes(lead.status);
              }
              return true;
            });
            if (matches) return lead;
          }
          return null;
        },
      },
    },
  },
}));

import { ingestInbound } from "@/lib/inbox/ingest";
import {
  processInboundEmail,
  processWhatsAppPayload,
} from "@/lib/inbox/process";

describe("inbox ingest & channel processing", () => {
  beforeEach(() => {
    seq = 0;
    store.leads.clear();
    store.conversations.clear();
    store.messages.clear();
    mocks.findCustomerByContact.mockReset();
    mocks.findCustomerByContact.mockResolvedValue(null);
    mocks.notifyTeam.mockClear();
    mocks.logActivity.mockClear();
    mocks.fetchReceivedEmail.mockReset();
    mocks.fetchReceivedAttachments.mockClear();
    mocks.fetchWhatsAppMedia.mockClear();
  });

  it("creates a lead, conversation, and message on first WhatsApp enquiry and deduplicates retries", async () => {
    const first = await ingestInbound({
      channel: "whatsapp",
      externalKey: "+919876543210",
      contactName: "Asha Rao",
      body: "Need a deep cleaning quote",
      externalId: "wamid.100",
    });

    expect(first).toEqual({
      duplicate: false,
      conversationId: "conv-2",
      isNew: true,
      leadCreated: true,
    });
    expect(store.leads.size).toBe(1);
    expect(mocks.notifyTeam).toHaveBeenCalledTimes(1);

    // Duplicate delivery with same externalId is ignored
    const duplicate = await ingestInbound({
      channel: "whatsapp",
      externalKey: "+919876543210",
      contactName: "Asha Rao",
      body: "Need a deep cleaning quote",
      externalId: "wamid.100",
    });
    expect(duplicate).toEqual({ duplicate: true });
    expect(store.messages.size).toBe(1);
  });

  it("handles STOP/START opt-out keywords on WhatsApp and links existing customers", async () => {
    mocks.findCustomerByContact.mockResolvedValueOnce({
      id: "cust-9",
      managedBy: "staff-1",
    });

    const stopRes = await ingestInbound({
      channel: "whatsapp",
      externalKey: "+919999900000",
      contactName: "Vikram",
      body: "STOP",
      externalId: "wamid.stop",
    });
    expect(stopRes.duplicate).toBe(false);
    const conv = store.conversations.get("conv-1");
    expect(conv?.customerId).toBe("cust-9");
    expect(conv?.optedOutAt).toBeInstanceOf(Date);

    // Follow-up START clears optedOutAt without creating a new conversation
    await ingestInbound({
      channel: "whatsapp",
      externalKey: "+919999900000",
      contactName: "Vikram",
      body: "START",
      externalId: "wamid.start",
    });
    expect(conv?.optedOutAt).toBeNull();
  });

  it("processes WhatsApp status upgrades and inbound email threading via replyToken", async () => {
    // Seed an outbound message to test delivery status upgrades
    store.messages.set("msg-out", {
      id: "msg-out",
      conversationId: "conv-existing",
      externalId: "wamid.out.1",
      direction: "outbound",
      status: "sent",
      error: null,
      body: "Hello!",
    });

    const waResult = await processWhatsAppPayload({
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [
                  { id: "wamid.out.1", status: "delivered" },
                  // Out-of-order downgrade back to "sent" must be ignored
                  { id: "wamid.out.1", status: "sent" },
                ],
                contacts: [
                  { wa_id: "919811122233", profile: { name: "Neha" } },
                ],
                messages: [
                  {
                    id: "wamid.in.1",
                    from: "919811122233",
                    type: "text",
                    text: { body: "Hi team" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    expect(waResult.statuses).toBe(2);
    expect(waResult.messages).toBe(1);
    expect(store.messages.get("msg-out")?.status).toBe("delivered");

    // Seed a conversation with replyToken to test inbound email threading
    store.conversations.set("conv-email", {
      id: "conv-email",
      channel: "email",
      externalKey: "client@example.com",
      contactName: "Client",
      customerId: "cust-1",
      leadId: null,
      assignedTo: null,
      subject: "Quote Q-0001",
      status: "closed",
      replyToken: "ab12cd34ef56ab12cd34ef56",
      unreadCount: 0,
      optedOutAt: null,
    });

    mocks.fetchReceivedEmail.mockResolvedValueOnce({
      body: "Looks good, let's proceed!",
      headers: {},
      messageId: "<reply1@example.com>",
      attachmentCount: 0,
    });

    const emailResult = await processInboundEmail({
      type: "email.received",
      created_at: "2026-11-04T00:00:00Z",
      data: {
        email_id: "em_99",
        from: "Client <client@example.com>",
        to: ["reply+ab12cd34ef56ab12cd34ef56@inbox.acme.test"],
        subject: "Re: Quote Q-0001",
        message_id: "<reply1@example.com>",
      },
    });

    expect(emailResult).toEqual({
      duplicate: false,
      conversationId: "conv-email",
      isNew: false,
      leadCreated: false,
    });
    expect(store.conversations.get("conv-email")?.status).toBe("open");
  });
});
