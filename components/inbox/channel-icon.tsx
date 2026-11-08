import {
  MailIcon,
  MessageCircleIcon,
  MonitorSmartphoneIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const icons = {
  whatsapp: MessageCircleIcon,
  email: MailIcon,
  portal: MonitorSmartphoneIcon,
} as const;

const tones = {
  whatsapp: "text-success",
  email: "text-info",
  portal: "text-muted-foreground",
} as const;

/** Small channel glyph; WhatsApp green, email blue, portal muted. */
export function ChannelIcon({
  channel,
  className,
}: {
  channel: string;
  className?: string;
}) {
  const key = (channel in icons ? channel : "portal") as keyof typeof icons;
  const Icon = icons[key];
  return (
    <Icon
      aria-hidden="true"
      className={cn("size-4 shrink-0", tones[key], className)}
    />
  );
}
