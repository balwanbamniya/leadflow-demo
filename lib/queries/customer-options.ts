import "server-only";
import { isNull } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { type Actor, customerScope, scoped } from "@/lib/permissions";

/** Customer picker options: active customers this actor may work with. */
export function getCustomerOptions(actor: Actor) {
  return db
    .select({ id: customers.id, name: customers.name })
    .from(customers)
    .where(scoped(isNull(customers.archivedAt), customerScope(actor)))
    .orderBy(customers.name);
}
