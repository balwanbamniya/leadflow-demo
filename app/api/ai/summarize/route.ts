import { streamText } from "ai";
import { z } from "zod";
import {
  AI_MAX_OUTPUT_TOKENS,
  aiModel,
  buildSummarizePrompt,
  guardAi,
} from "@/lib/ai";
import { authorizeApi } from "@/lib/dal";
import { features } from "@/lib/env";
import { findScopedLead } from "@/lib/permissions";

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
  const parsedId = z.uuid().safeParse(body.leadId);
  if (!parsedId.success) {
    return new Response("A valid leadId is required", { status: 400 });
  }
  const leadId = parsedId.data;

  const lead = await findScopedLead(authz.user, leadId);
  if (!lead) {
    return new Response("Lead not found", { status: 404 });
  }

  const text = [lead.serviceRequested, lead.message]
    .filter(Boolean)
    .join("\n\n");
  if (!text.trim()) {
    return new Response("No content to summarize", { status: 400 });
  }

  const { system, messages } = buildSummarizePrompt({ text });

  const result = streamText({
    model: aiModel(),
    system,
    messages,
    maxOutputTokens: AI_MAX_OUTPUT_TOKENS,
    abortSignal: request.signal,
  });

  return result.toTextStreamResponse();
}
