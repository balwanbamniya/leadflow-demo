"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { tasks, user } from "@/db/schema";
import type { ActionState, FormState } from "@/lib/action-state";
import { requireStaff } from "@/lib/dal";
import { formatDate } from "@/lib/format";
import { notifyUsers } from "@/lib/notifications";
import {
  findScopedAppointment,
  findScopedCustomer,
  findScopedLead,
  isOwner,
  scoped,
  taskScope,
} from "@/lib/permissions";
import { addDaysToKey, todayKey } from "@/lib/time";

const TASKS_TAG = "tasks";

const optionalId = z
  .union([z.literal(""), z.uuid()])
  .optional()
  .transform((value) => value || null);

const taskSchema = z.object({
  title: z.string().trim().min(1, "What needs doing?").max(200),
  notes: z
    .string()
    .trim()
    .max(2000)
    .transform((value) => value || null),
  dueDate: z.iso.date("Pick a due date"),
  assignedTo: z.string().trim().optional(),
  leadId: optionalId,
  customerId: optionalId,
  appointmentId: optionalId,
});

/** Linked records must be ones the creator can see; the assignee must be active staff. */
async function checkLinks(
  viewer: Awaited<ReturnType<typeof requireStaff>>,
  links: {
    leadId: string | null;
    customerId: string | null;
    appointmentId: string | null;
  },
) {
  if (links.leadId && !(await findScopedLead(viewer, links.leadId))) {
    return "Lead not found";
  }
  if (
    links.customerId &&
    !(await findScopedCustomer(viewer, links.customerId))
  ) {
    return "Customer not found";
  }
  if (
    links.appointmentId &&
    !(await findScopedAppointment(viewer, links.appointmentId))
  ) {
    return "Appointment not found";
  }
  return null;
}

/** Staff assign to themselves; owners to anyone active. */
async function resolveAssignee(
  viewer: Awaited<ReturnType<typeof requireStaff>>,
  requested: string | undefined,
) {
  if (!requested || requested === viewer.id || !isOwner(viewer)) {
    return viewer.id;
  }
  const member = await db.query.user.findFirst({
    where: and(
      eq(user.id, requested),
      inArray(user.role, ["owner", "staff"]),
      isNull(user.deactivatedAt),
    ),
    columns: { id: true },
  });
  return member?.id ?? null;
}

function hrefFor(task: {
  leadId: string | null;
  customerId: string | null;
  appointmentId: string | null;
}) {
  if (task.leadId) return `/leads/${task.leadId}`;
  if (task.customerId) return `/customers/${task.customerId}`;
  if (task.appointmentId) return `/appointments/${task.appointmentId}`;
  return "/tasks";
}

export async function createTask(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const viewer = await requireStaff();
  const parsed = taskSchema.safeParse({
    title: formData.get("title"),
    notes: String(formData.get("notes") ?? ""),
    dueDate: formData.get("dueDate"),
    assignedTo: String(formData.get("assignedTo") ?? ""),
    leadId: String(formData.get("leadId") ?? ""),
    customerId: String(formData.get("customerId") ?? ""),
    appointmentId: String(formData.get("appointmentId") ?? ""),
  });
  if (!parsed.success) {
    return {
      errors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }
  const linkError = await checkLinks(viewer, parsed.data);
  if (linkError) return { error: linkError };
  const assignedTo = await resolveAssignee(viewer, parsed.data.assignedTo);
  if (!assignedTo) return { errors: { assignedTo: ["Pick a team member"] } };

  const { assignedTo: _requested, ...values } = parsed.data;
  const [task] = await db
    .insert(tasks)
    .values({ ...values, assignedTo, createdBy: viewer.id })
    .returning();

  if (assignedTo !== viewer.id) {
    await notifyUsers([assignedTo], {
      title: `${viewer.name} gave you a task: ${task.title}`,
      body: `Due ${formatDate(task.dueDate)}`,
      href: hrefFor(task),
    });
  }
  updateTag(TASKS_TAG);
  return { ok: true };
}

/** One-click "Follow up tomorrow / in 3 days" on a lead or customer. */
export async function quickFollowUp(
  target: { leadId?: string; customerId?: string; name: string },
  days: number,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const viewer = await requireStaff();
  const links = {
    leadId: target.leadId ?? null,
    customerId: target.customerId ?? null,
    appointmentId: null,
  };
  const linkError = await checkLinks(viewer, links);
  if (linkError) return { error: linkError };
  const span = Math.min(Math.max(Math.round(days), 0), 60);
  await db.insert(tasks).values({
    ...links,
    title: `Follow up with ${target.name}`.slice(0, 200),
    dueDate: addDaysToKey(todayKey(), span),
    assignedTo: viewer.id,
    createdBy: viewer.id,
  });
  updateTag(TASKS_TAG);
  return { ok: true };
}

export async function setTaskDone(
  taskId: string,
  done: boolean,
): Promise<ActionState> {
  const viewer = await requireStaff();
  const parsed = z.uuid().safeParse(taskId);
  if (!parsed.success) return { error: "Task not found." };
  const [updated] = await db
    .update(tasks)
    .set({ completedAt: done ? new Date() : null })
    .where(scoped(eq(tasks.id, parsed.data), taskScope(viewer)))
    .returning({ id: tasks.id });
  if (!updated) return { error: "Task not found." };
  updateTag(TASKS_TAG);
  return { ok: true };
}

export async function deleteTask(
  taskId: string,
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const viewer = await requireStaff();
  const parsed = z.uuid().safeParse(taskId);
  if (!parsed.success) return { error: "Task not found." };
  const [deleted] = await db
    .delete(tasks)
    .where(scoped(eq(tasks.id, parsed.data), taskScope(viewer)))
    .returning({ id: tasks.id });
  if (!deleted) return { error: "Task not found." };
  updateTag(TASKS_TAG);
  return { ok: true };
}
