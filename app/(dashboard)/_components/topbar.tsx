import { MonogramMark } from "@/components/brand/monogram";
import { GlobalSearch } from "@/components/global-search";
import { NotificationsBell } from "@/components/notifications-bell";
import { ThemeToggle } from "@/components/theme-toggle";
import { type MenuUser, UserMenu } from "@/components/user-menu";

export function Topbar({ user }: { user: MenuUser }) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-hairline bg-background/85 px-4 backdrop-blur-md sm:px-8 print:hidden">
      <MonogramMark
        title="LeadFlow"
        className="h-9 w-7 text-foreground sm:hidden"
      />
      <GlobalSearch />
      <div className="flex items-center gap-1 sm:gap-2">
        <ThemeToggle />
        <NotificationsBell />
        <span
          className="mx-1 hidden h-6 w-px bg-border sm:block"
          aria-hidden="true"
        />
        <UserMenu user={user} settingsHref="/settings" />
      </div>
    </header>
  );
}
