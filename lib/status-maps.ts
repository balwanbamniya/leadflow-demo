import type { BadgeVariant } from "@/components/ui/badge";

/*
 * Status → label and chip tone. Tones follow one rule across the app:
 * ice/info for in-flight, cobalt for the step that needs action, verdigris
 * for done, ochre for lapsed, madder for failed, neutral for inert.
 */

export const leadStatusLabels: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  quote_sent: "Quote Sent",
  won: "Won",
  lost: "Lost",
};

export const leadStatusVariants: Record<string, BadgeVariant> = {
  new: "ice",
  contacted: "info",
  quote_sent: "cobalt",
  won: "success",
  lost: "destructive",
};

export const quoteStatusLabels: Record<string, string> = {
  draft: "Draft",
  sent: "Sent",
  accepted: "Accepted",
  rejected: "Rejected",
  expired: "Expired",
};

export const quoteStatusVariants: Record<string, BadgeVariant> = {
  draft: "neutral",
  sent: "info",
  accepted: "success",
  rejected: "destructive",
  expired: "warning",
};

export const invoiceStatusLabels: Record<string, string> = {
  draft: "Draft",
  sent: "Sent",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Void",
};

export const invoiceStatusVariants: Record<string, BadgeVariant> = {
  draft: "neutral",
  sent: "info",
  paid: "success",
  overdue: "destructive",
  cancelled: "neutral",
};

export const appointmentStatusLabels: Record<string, string> = {
  scheduled: "Scheduled",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  pending: "Requested",
  no_show: "No-show",
};

export const appointmentStatusVariants: Record<string, BadgeVariant> = {
  scheduled: "ice",
  confirmed: "info",
  completed: "success",
  cancelled: "destructive",
  pending: "cobalt",
  no_show: "warning",
};

/** Word engraved on a document's authentication stamp. */
export const invoiceStampWords: Record<string, string> = {
  draft: "Draft",
  sent: "Issued",
  overdue: "Issued",
  paid: "Paid",
  cancelled: "Void",
};

export const quoteStampWords: Record<string, string> = {
  draft: "Draft",
  sent: "Quoted",
  accepted: "Accepted",
  rejected: "Declined",
  expired: "Lapsed",
};

export const leadSourceLabels: Record<string, string> = {
  website: "Website",
  whatsapp: "WhatsApp",
  email: "Email",
  phone: "Phone",
  referral: "Referral",
  direct: "Walk-in / direct",
  other: "Other",
};

export const intentLabels: Record<string, string> = {
  enquiry: "General enquiry",
  quote: "A quote",
  booking: "A booking",
};

export const channelLabels: Record<string, string> = {
  email: "Email",
  whatsapp: "WhatsApp",
  phone: "Phone call",
};

export const paymentMethodLabels: Record<string, string> = {
  razorpay: "Online (Razorpay)",
  upi: "UPI",
  bank_transfer: "Bank transfer",
  card: "Card",
  cash: "Cash",
  cheque: "Cheque",
  other: "Other",
};

export const paymentStatusLabels: Record<string, string> = {
  created: "Started",
  captured: "Received",
  failed: "Failed",
  refunded: "Refunded",
  cancelled: "Cancelled",
};

export const paymentStatusVariants: Record<string, BadgeVariant> = {
  created: "neutral",
  captured: "success",
  failed: "destructive",
  refunded: "warning",
  cancelled: "neutral",
};

export const conversationChannelLabels: Record<string, string> = {
  whatsapp: "WhatsApp",
  email: "Email",
  portal: "Portal",
};

export const conversationStatusLabels: Record<string, string> = {
  open: "Open",
  snoozed: "Snoozed",
  closed: "Closed",
};

export const conversationStatusVariants: Record<string, BadgeVariant> = {
  open: "info",
  snoozed: "warning",
  closed: "neutral",
};
