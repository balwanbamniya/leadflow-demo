import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { services } from "@/db/schema";
import { getAvailability } from "@/lib/booking/availability";

/** Bookable days and start times for one service, for the public booking stepper. */
export async function GET(request: Request) {
  const serviceId = z
    .uuid()
    .safeParse(new URL(request.url).searchParams.get("serviceId"));
  if (!serviceId.success) {
    return NextResponse.json({ error: "Pick a service" }, { status: 400 });
  }

  const service = await db.query.services.findFirst({
    where: and(
      eq(services.id, serviceId.data),
      eq(services.isActive, true),
      eq(services.isBookable, true),
    ),
  });
  if (!service) {
    return NextResponse.json({ error: "Service not found" }, { status: 404 });
  }

  return NextResponse.json(
    { days: await getAvailability(service.durationMinutes) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
