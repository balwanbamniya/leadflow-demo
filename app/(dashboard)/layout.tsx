import type { ReactNode } from "react";
import { getCurrentUser, requireRole } from "@/lib/dal";
import { BottomNav } from "./_components/bottom-nav";
import { Sidebar } from "./_components/sidebar";
import { Topbar } from "./_components/topbar";

const mainClass =
  "mx-auto w-full max-w-[1400px] flex-1 px-4 pt-8 pb-24 sm:px-8 sm:pb-12 lg:px-12 print:p-0";

export default async function DashboardShellLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireRole("owner", "staff");
  const user = await getCurrentUser();

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar role={user.role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={{
            name: user.name,
            email: user.email,
            role: user.role,
            image: user.image,
          }}
        />
        <main className={mainClass}>{children}</main>
      </div>
      <BottomNav role={user.role} />
    </div>
  );
}
