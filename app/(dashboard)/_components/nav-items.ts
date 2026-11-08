import {
  ActivityIcon,
  CalendarDaysIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  ListTodoIcon,
  type LucideIcon,
  MessagesSquareIcon,
  ReceiptIcon,
  SettingsIcon,
  SproutIcon,
  UserCogIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  enabled: boolean;
  /** Shown in the mobile bottom bar. */
  mobile?: boolean;
  /** Shorter label for the six-item mobile bar. */
  mobileLabel?: string;
  /** Owner-only pages; everything else is open to staff too. */
  ownerOnly?: boolean;
  /** Shows the unread-conversations count. */
  unreadBadge?: boolean;
};

export const navItems: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboardIcon,
    enabled: true,
    mobile: true,
    mobileLabel: "Home",
  },
  {
    label: "Inbox",
    href: "/inbox",
    icon: MessagesSquareIcon,
    enabled: true,
    mobile: true,
    unreadBadge: true,
  },
  {
    label: "Leads",
    href: "/leads",
    icon: SproutIcon,
    enabled: true,
    mobile: true,
  },
  {
    label: "Tasks",
    href: "/tasks",
    icon: ListTodoIcon,
    enabled: true,
  },
  {
    label: "Customers",
    href: "/customers",
    icon: UsersIcon,
    enabled: true,
    mobile: true,
    mobileLabel: "Clients",
  },
  {
    label: "Appointments",
    href: "/appointments",
    icon: CalendarDaysIcon,
    enabled: true,
    mobile: true,
    mobileLabel: "Bookings",
  },
  { label: "Quotes", href: "/quotes", icon: FileTextIcon, enabled: true },
  {
    label: "Invoices",
    href: "/invoices",
    icon: ReceiptIcon,
    enabled: true,
    mobile: true,
  },
  {
    label: "Payments",
    href: "/payments",
    icon: WalletIcon,
    enabled: true,
    ownerOnly: true,
  },

  {
    label: "Staff",
    href: "/staff",
    icon: UserCogIcon,
    enabled: true,
    ownerOnly: true,
  },
  {
    label: "Activity",
    href: "/activity",
    icon: ActivityIcon,
    enabled: true,
    ownerOnly: true,
  },
  { label: "Settings", href: "/settings", icon: SettingsIcon, enabled: true },
];

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The items a role may open — the server enforces the same rules (lib/permissions.ts). */
export function navItemsFor(role: string | null | undefined) {
  return navItems.filter((item) => !item.ownerOnly || role === "owner");
}
