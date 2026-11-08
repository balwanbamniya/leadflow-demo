import { asc } from "drizzle-orm";
import { deleteMessageTemplate } from "@/actions/inbox";
import { MutationForm } from "@/components/mutation-form";
import { RecordList } from "@/components/record-row";
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { messageTemplates } from "@/db/schema";
import { previewText } from "@/lib/channels/parse";
import { cn } from "@/lib/utils";
import { TemplateDialog } from "./template-dialog";

const rowClass =
  "space-y-2 border-b border-hairline py-4 first:pt-0 last:border-0";

/** Canned replies; the built-in ones (with a key) also power "Send on WhatsApp". */
export async function TemplatesPanel() {
  const templates = await db.query.messageTemplates.findMany({
    orderBy: asc(messageTemplates.sortOrder),
  });

  return (
    <div className="space-y-4">
      <RecordList
        isEmpty={templates.length === 0}
        emptyText="No canned replies yet."
      >
        {templates.map((template) => (
          <li key={template.id} className={rowClass}>
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={cn(
                  "font-medium",
                  template.isActive
                    ? "text-foreground"
                    : "text-muted-foreground",
                )}
              >
                {template.name}
              </p>
              {template.whatsappTemplateName ? (
                <Badge variant="success">Meta template</Badge>
              ) : (
                <Badge variant="neutral">24-hour window only</Badge>
              )}
              {template.key && <Badge variant="ice">Built-in</Badge>}
              {!template.isActive && <Badge variant="warning">Off</Badge>}
            </div>
            <p className="text-sm text-muted-foreground">
              {previewText(template.body, 160)}
            </p>
            <div className="flex flex-wrap gap-2">
              <TemplateDialog template={template} />
              <MutationForm
                action={deleteMessageTemplate.bind(null, template.id)}
                label={
                  template.key
                    ? template.isActive
                      ? "Turn off"
                      : "Turn on"
                    : "Delete"
                }
                successMessage={
                  template.key ? "Reply updated" : "Reply deleted"
                }
                variant="ghost"
              />
            </div>
          </li>
        ))}
      </RecordList>
      <TemplateDialog />
    </div>
  );
}
