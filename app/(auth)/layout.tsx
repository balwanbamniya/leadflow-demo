import Link from "next/link";
import type { ReactNode } from "react";
import { Monogram } from "@/components/brand/monogram";
import { IrisBloom } from "@/components/ornament/botanical";
import { Halo } from "@/components/ornament/halo";
import { VineRule } from "@/components/ornament/vine-rule";
import { ThemeToggle } from "@/components/theme-toggle";

const panelClass =
  "relative isolate flex flex-col justify-between gap-8 overflow-hidden px-6 py-8 bg-sidebar text-sidebar-foreground sm:px-10 lg:sticky lg:top-0 lg:col-span-5 lg:h-screen lg:self-start lg:py-12";

const archWindowClass =
  "relative hidden h-[19rem] w-full max-w-[16rem] self-center overflow-hidden arch rounded-b-sm ring-1 ring-sidebar-primary/40 lg:block";

/** Asymmetric 5/7 split: a Prussian poster panel beside the form. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-12">
      <aside className={panelClass}>
        <VineRule
          orientation="vertical"
          className="absolute inset-y-0 right-0 hidden text-sidebar-primary/30 lg:block"
        />
        <Link href="/" aria-label="LeadFlow home" className="w-fit">
          <Monogram />
        </Link>

        <div className={archWindowClass}>
          <Halo className="absolute top-6 left-1/2 size-56 -translate-x-1/2 text-sidebar-primary/50" />
          <IrisBloom className="absolute bottom-0 left-1/2 h-[90%] w-auto -translate-x-1/2 text-sidebar-primary [--card:var(--sidebar)]" />
        </div>

        <p
          className="hidden font-display text-7xl leading-[0.88] font-black tracking-[-0.045em] lg:block xl:text-8xl"
          aria-hidden="true"
        >
          Lead
          <br />
          <span className="font-nouveau font-normal italic text-sidebar-primary">
            Flow
          </span>
        </p>
      </aside>

      <main className="relative flex flex-col px-4 py-10 sm:px-10 lg:col-span-7 lg:py-12">
        <ThemeToggle className="absolute top-4 right-4" />
        <div className="m-auto w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
