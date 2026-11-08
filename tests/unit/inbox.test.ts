import { describe, expect, it } from "vitest";
import {
  extractReplyToken,
  htmlToText,
  isStatusUpgrade,
  isWithinWhatsAppWindow,
  optKeyword,
  parseEmailAddress,
  parseWhatsAppWebhook,
  renderTemplate,
  stripQuotedReply,
  templateVariableNames,
} from "@/lib/channels/parse";

const metaPayload = {
  object: "whatsapp_business_account",
  entry: [
    {
      id: "WABA",
      changes: [
        {
          field: "messages",
          value: {
            messaging_product: "whatsapp",
            contacts: [{ wa_id: "919820011223", profile: { name: "Rahul" } }],
            messages: [
              {
                from: "919820011223",
                id: "wamid.1",
                timestamp: "1767225600",
                type: "text",
                text: { body: "Hi there" },
              },
              {
                from: "919820011223",
                id: "wamid.2",
                type: "image",
                image: {
                  id: "media-1",
                  mime_type: "image/jpeg",
                  caption: "Kitchen",
                },
              },
              {
                from: "919820011223",
                id: "wamid.3",
                type: "location",
                location: { latitude: 12.97, longitude: 77.59, name: "Home" },
              },
              {
                from: "919820011223",
                id: "wamid.4",
                type: "interactive",
                interactive: { button_reply: { title: "Book a slot" } },
              },
            ],
            statuses: [
              { id: "wamid.out", status: "read" },
              {
                id: "wamid.out2",
                status: "failed",
                errors: [{ code: 131047, title: "Re-engagement message" }],
              },
              { id: "wamid.out3", status: "deleted" },
            ],
          },
        },
      ],
    },
  ],
};

describe("parseWhatsAppWebhook", () => {
  const parsed = parseWhatsAppWebhook(metaPayload);

  it("reads text, media, location and button replies with the sender's name", () => {
    expect(parsed.messages).toHaveLength(4);
    expect(parsed.messages[0]).toMatchObject({
      externalId: "wamid.1",
      from: "+919820011223",
      name: "Rahul",
      text: "Hi there",
    });
    expect(parsed.messages[0].sentAt.toISOString()).toBe(
      "2026-01-01T00:00:00.000Z",
    );
    expect(parsed.messages[1]).toMatchObject({
      text: "Kitchen",
      media: { id: "media-1", mimeType: "image/jpeg" },
    });
    expect(parsed.messages[2].text).toContain(
      "https://maps.google.com/?q=12.97,77.59",
    );
    expect(parsed.messages[3].text).toBe("Book a slot");
  });

  it("keeps known delivery statuses with their error", () => {
    expect(parsed.statuses).toEqual([
      { externalId: "wamid.out", status: "read", error: undefined },
      {
        externalId: "wamid.out2",
        status: "failed",
        error: "131047 Re-engagement message",
      },
    ]);
  });

  it("tolerates junk", () => {
    expect(parseWhatsAppWebhook(null)).toEqual({ messages: [], statuses: [] });
    expect(parseWhatsAppWebhook({ entry: [{}] }).messages).toEqual([]);
  });
});

describe("delivery status", () => {
  it("only moves forward, and failed never overrides read", () => {
    expect(isStatusUpgrade("sent", "delivered")).toBe(true);
    expect(isStatusUpgrade("read", "delivered")).toBe(false);
    expect(isStatusUpgrade("sent", "failed")).toBe(true);
    expect(isStatusUpgrade("read", "failed")).toBe(false);
  });
});

describe("whatsapp window and keywords", () => {
  const now = new Date("2026-10-24T12:00:00Z");
  it("allows free text for 24 hours after the last inbound message", () => {
    expect(isWithinWhatsAppWindow(new Date("2026-10-23T12:30:00Z"), now)).toBe(
      true,
    );
    expect(isWithinWhatsAppWindow(new Date("2026-10-23T11:59:00Z"), now)).toBe(
      false,
    );
    expect(isWithinWhatsAppWindow(null, now)).toBe(false);
  });
  it("recognises STOP and START", () => {
    expect(optKeyword(" STOP ")).toBe("stop");
    expect(optKeyword("start")).toBe("start");
    expect(optKeyword("stop by tomorrow?")).toBeNull();
  });
});

describe("email parsing", () => {
  it("splits display name and address", () => {
    expect(parseEmailAddress('"Asha Rao" <Asha@Example.com>')).toEqual({
      name: "Asha Rao",
      email: "asha@example.com",
    });
    expect(parseEmailAddress("bob@example.com")).toEqual({
      name: null,
      email: "bob@example.com",
    });
  });

  it("finds the thread token in a reply+ recipient", () => {
    expect(
      extractReplyToken([
        "hello@inbox.acme.in",
        "Acme <reply+0123456789abcdef0123456789abcdef@inbox.acme.in>",
      ]),
    ).toBe("0123456789abcdef0123456789abcdef");
    expect(extractReplyToken(["hello@inbox.acme.in"])).toBeNull();
  });

  it("drops quoted history and signatures from replies", () => {
    const reply = [
      "Sounds good, Thursday works.",
      "",
      "--",
      "Asha",
      "",
      "On Mon, 20 Oct 2026 at 10:00, Acme <hello@acme.in> wrote:",
      "> Shall we book Thursday?",
    ].join("\n");
    expect(stripQuotedReply(reply)).toBe("Sounds good, Thursday works.");
    expect(
      stripQuotedReply(
        "Yes please\n\nOn Mon, 20 Oct 2026, Acme\n<hello@acme.in> wrote:\n> hi",
      ),
    ).toBe("Yes please");
  });

  it("turns HTML into readable text", () => {
    expect(htmlToText("<p>Hi&nbsp;there</p><p>Line&amp;two<br>three</p>")).toBe(
      "Hi there\nLine&two\nthree",
    );
  });
});

describe("templates", () => {
  it("fills known placeholders and leaves unknown ones visible", () => {
    expect(
      renderTemplate(
        "Hi {{name}} from {{business_name}}, book: {{ booking_link }} {{pay_link}}",
        {
          name: "Asha",
          business_name: "Northstar Client Services",
          booking_link: "https://x/book",
        },
      ),
    ).toBe(
      "Hi Asha from Northstar Client Services, book: https://x/book {{pay_link}}",
    );
  });
  it("lists placeholders in order for Meta's {{1}}, {{2}}…", () => {
    expect(
      templateVariableNames("{{name}} → {{business_name}} → {{quote_link}}"),
    ).toEqual(["name", "business_name", "quote_link"]);
  });
});
