"use client";

import { MoreHorizontalIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateLeadStatus } from "@/actions/leads";
import { LeadCard } from "@/components/lead-card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { formatMoney } from "@/lib/format";
import { leadStatusLabels } from "@/lib/status-maps";
import { cn } from "@/lib/utils";

export type BoardLead = {
  id: string;
  name: string;
  email: string | null;
  phone?: string | null;
  company: string | null;
  status: string;
  estimatedValue?: string | null;
};

const moveTriggerClass =
  "absolute top-3 right-2 rounded-sm p-1 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const columnClass =
  "flex min-h-[220px] flex-col gap-3 p-3 pt-0 rounded-md border border-transparent transition-colors";

const columnValue = (columnLeads: BoardLead[]) =>
  columnLeads.reduce((sum, lead) => sum + Number(lead.estimatedValue ?? 0), 0);

const columns: { status: string; label: string }[] = [
  { status: "new", label: "New" },
  { status: "contacted", label: "Contacted" },
  { status: "quote_sent", label: "Quote Sent" },
  { status: "won", label: "Won" },
  { status: "lost", label: "Lost" },
];

export function LeadsBoard({
  leads,
  currency,
}: {
  leads: BoardLead[];
  currency: string;
}) {
  const router = useRouter();
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleDrop(status: string, event: React.DragEvent) {
    event.preventDefault();
    setDragOverColumn(null);
    const leadId = event.dataTransfer.getData("text/lead-id");
    const currentStatus = event.dataTransfer.getData("text/lead-status");
    if (!leadId || currentStatus === status) return;
    move(leadId, status);
  }

  /** Shared by drag-and-drop and the "Move to…" menu (touch and keyboard users). */
  function move(leadId: string, status: string) {
    startTransition(async () => {
      const result = await updateLeadStatus(leadId, status);
      if (!result.ok) {
        toast.add({ title: result.error ?? "Lead not moved", type: "error" });
        return;
      }
      toast.add({
        title: "Lead moved",
        description: `Status changed to ${leadStatusLabels[status] ?? status}.`,
        type: "success",
      });
      router.refresh();
    });
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {columns.map((column, index) => {
        const columnLeads = leads.filter(
          (lead) => lead.status === column.status,
        );
        return (
          <section
            key={column.status}
            aria-label={`${column.label} leads`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOverColumn(column.status);
            }}
            onDragLeave={() =>
              setDragOverColumn((current) =>
                current === column.status ? null : current,
              )
            }
            onDrop={(event) => handleDrop(column.status, event)}
            className={cn(
              columnClass,
              dragOverColumn === column.status
                ? "border-ring/60 bg-accent"
                : "bg-muted/50",
              isPending && "opacity-70",
            )}
          >
            <div className="-mx-3 flex items-baseline justify-between gap-2 px-3 pt-3 pb-2 border-b border-foreground/75">
              <h3 className="flex items-baseline gap-2 eyebrow text-foreground">
                <span className="font-nouveau text-sm font-normal tracking-normal normal-case italic text-ornament">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {column.label}
              </h3>
              <span className="text-right font-display text-sm font-bold tabular text-muted-foreground">
                {columnLeads.length}
                {columnValue(columnLeads) > 0 && (
                  <span className="block text-[0.6875rem] font-medium">
                    {formatMoney(columnValue(columnLeads), currency)}
                  </span>
                )}
              </span>
            </div>
            {columnLeads.map((lead) => (
              <div key={lead.id} className="relative">
                <LeadCard
                  href={`/leads/${lead.id}`}
                  name={lead.name}
                  subtitle={
                    lead.company || lead.email || lead.phone || undefined
                  }
                  status={
                    lead.estimatedValue ? (
                      <span className="text-xs font-semibold tabular text-muted-foreground">
                        {formatMoney(lead.estimatedValue, currency)}
                      </span>
                    ) : undefined
                  }
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/lead-id", lead.id);
                    event.dataTransfer.setData("text/lead-status", lead.status);
                  }}
                  className="cursor-grab pr-9 active:cursor-grabbing"
                />
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className={moveTriggerClass}
                    aria-label={`Move ${lead.name} to another stage`}
                  >
                    <MoreHorizontalIcon className="size-4" aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>Move to…</DropdownMenuLabel>
                      {columns
                        .filter((target) => target.status !== lead.status)
                        .map((target) => (
                          <DropdownMenuItem
                            key={target.status}
                            onClick={() => move(lead.id, target.status)}
                          >
                            {target.label}
                          </DropdownMenuItem>
                        ))}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
            {columnLeads.length === 0 && (
              <p className="py-6 text-center font-nouveau text-sm italic text-muted-foreground">
                Drop a lead here
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
