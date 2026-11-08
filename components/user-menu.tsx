"use client";

import { LogOutIcon, SettingsIcon } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/actions/sign-out";
import { ExecutiveAvatar } from "@/components/brand/executive-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const triggerClass =
  "flex items-center gap-3 rounded-md p-1 pr-2 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/35 aria-expanded:bg-accent";

export type MenuUser = {
  name: string;
  email: string;
  role?: string | null;
  image?: string | null;
};

/** Avatar in the shell; opens identity, settings and sign out. */
export function UserMenu({
  user,
  settingsHref,
}: {
  user: MenuUser;
  settingsHref?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={triggerClass} aria-label="Account menu">
        <ExecutiveAvatar name={user.name} image={user.image} />
        <span className="hidden min-w-0 leading-tight md:block">
          <span className="block truncate text-sm font-medium text-foreground">
            {user.name}
          </span>
          {user.role && (
            <span className="block font-nouveau text-xs italic text-muted-foreground capitalize">
              {user.role}
            </span>
          )}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-3 py-2">
            <ExecutiveAvatar name={user.name} image={user.image} size="md" />
            <span className="min-w-0">
              <span className="block truncate font-display text-sm font-semibold text-foreground">
                {user.name}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {user.email}
              </span>
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {settingsHref && (
          <DropdownMenuItem render={<Link href={settingsHref} />}>
            <SettingsIcon aria-hidden="true" />
            Settings
          </DropdownMenuItem>
        )}
        <form action={signOut}>
          <DropdownMenuItem
            closeOnClick={false}
            nativeButton
            render={<button type="submit" className="w-full" />}
          >
            <LogOutIcon aria-hidden="true" />
            Sign out
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
