"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { assignLead } from "@/actions/leads";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { toast } from "@/components/ui/toast";

export function AssignSelect({
  leadId,
  assignedTo,
  staff,
}: {
  leadId: string;
  assignedTo: string | null;
  staff: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <NativeSelect
      aria-label="Assigned staff member"
      defaultValue={assignedTo ?? ""}
      disabled={isPending}
      onChange={(event) => {
        const select = event.currentTarget;
        const userId = select.value;
        startTransition(async () => {
          const result = await assignLead(leadId, userId);
          if (!result.ok) {
            select.value = assignedTo ?? "";
            toast.add({
              title: result.error ?? "Lead not assigned",
              type: "error",
            });
            return;
          }
          toast.add({
            title: userId ? "Lead assigned" : "Lead unassigned",
            type: "success",
          });
          router.refresh();
        });
      }}
      className="w-full"
    >
      <NativeSelectOption value="">Unassigned</NativeSelectOption>
      {staff.map((member) => (
        <NativeSelectOption key={member.id} value={member.id}>
          {member.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
