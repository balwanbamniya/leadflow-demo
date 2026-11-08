import { streamText } from "ai";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { messages } from "@/db/schema";
import {
  AI_MAX_OUTPUT_TOKENS,
  aiModel,
  buildSuggestReplyPrompt,
  guardAi,
} from "@/lib/ai";
import { getBusinessSettings } from "@/lib/business";
import { authorizeApi } from "@/lib/dal";
import { features } from "@/lib/env";
import { findScopedConversation } from "@/lib/permissions";

/** A suggested reply for an inbox thread, streamed into the composer for staff to edit. */
export async function POST(request: Request) {
  const authz = await authorizeApi("owner", "staff");
  if (authz.error) return authz.error;

  if (!features.ai) {
    return new Response("AI features aren't configured on this deployment.", {
      status: 503,
    });
  }

  if (!(await guardAi(authz.user.id))) {
    return new Response(
      "Too many AI requests — please wait a moment and try again.",
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsedId = z.uuid().safeParse(body.conversationId);
  if (!parsedId.success) {
    return new Response("A valid conversationId is required", { status: 400 });
  }
  const conversation = await findScopedConversation(authz.user, parsedId.data);
  if (!conversation) {
    return new Response("Conversation not found", { status: 404 });
  }

  const recent = await db
    .select({ direction: messages.direction, body: messages.body })
    .from(messages)
    .where(eq(messages.conversationId, conversation.id))
    .orderBy(desc(messages.createdAt))
    .limit(12);
  if (recent.length === 0) {
    return new Response("There's nothing to reply to yet", { status: 400 });
  }

  const business = await getBusinessSettings();
  const transcript = recent
    .reverse()
    .map(
      (message) =>
        `${message.direction === "inbound" ? "Customer" : business.name}: ${message.body}`,
    )
    .join("\n");

  const { system, messages: promptMessages } = buildSuggestReplyPrompt({
    businessName: business.name,
    channel: conversation.channel,
    transcript,
  });

  const result = streamText({
    model: aiModel(),
    system,
    messages: promptMessages,
    maxOutputTokens: AI_MAX_OUTPUT_TOKENS,
    abortSignal: request.signal,
  });
  return result.toTextStreamResponse();
}
