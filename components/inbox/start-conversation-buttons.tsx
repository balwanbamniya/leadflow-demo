import { startConversation } from "@/actions/inbox";
import { Button } from "@/components/ui/button";
import { ChannelIcon } from "./channel-icon";

type Channel = "whatsapp" | "email" | "portal";

const labels: Record<Channel, string> = {
  whatsapp: "WhatsApp",
  email: "Email",
  portal: "Portal message",
};

/** "Message on …" buttons for each channel this contact can be reached on. */
export function StartConversationButtons({
  customerId,
  leadId,
  channels,
}: {
  customerId?: string;
  leadId?: string;
  channels: Channel[];
}) {
  if (channels.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {channels.map((channel) => (
        <form key={channel} action={startConversation}>
          <input type="hidden" name="channel" value={channel} />
          {customerId && (
            <input type="hidden" name="customerId" value={customerId} />
          )}
          {leadId && <input type="hidden" name="leadId" value={leadId} />}
          <Button type="submit" variant="outline" size="sm">
            <ChannelIcon channel={channel} />
            {labels[channel]}
          </Button>
        </form>
      ))}
    </div>
  );
}
