import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/dal";
import { countUnreadConversations } from "@/lib/queries/inbox";

/** Polled by the sidebar for the inbox badge. */
export async function GET() {
  const authz = await authorizeApi("owner", "staff");
  if ("error" in authz) return authz.error;
  const count = await countUnreadConversations(authz.user);
  return NextResponse.json(
    { count },
    { headers: { "Cache-Control": "no-store" } },
  );
}
