"use client";

import {
  FileTextIcon,
  ReceiptIcon,
  SearchIcon,
  SproutIcon,
  UsersIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type SearchResult = {
  id: string;
  kind: "lead" | "customer" | "quote" | "invoice";
  title: string;
  subtitle: string;
  href: string;
};

const kindIcon = {
  lead: SproutIcon,
  customer: UsersIcon,
  quote: FileTextIcon,
  invoice: ReceiptIcon,
} as const;

const kindLabel = {
  lead: "Lead",
  customer: "Customer",
  quote: "Quote",
  invoice: "Invoice",
} as const;

const triggerClass =
  "hidden h-9 w-full max-w-xs items-center gap-2 px-3 text-sm text-muted-foreground rounded-md border border-border bg-card/60 transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex";
const kbdClass =
  "ml-auto rounded-sm border border-border px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground";

/** ⌘K / Ctrl+K: jump to any lead, customer, quote or invoice by name, email, phone or number. */
export function GlobalSearch() {
  const router = useRouter();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, {
        signal: controller.signal,
      })
        .then((response) => (response.ok ? response.json() : { results: [] }))
        .then((body: { results: SearchResult[] }) => {
          setResults(body.results);
          setActive(0);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 200);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  function go(result: SearchResult | undefined) {
    if (!result) return;
    setOpen(false);
    setQuery("");
    router.push(result.href);
  }

  return (
    <>
      <button
        type="button"
        className={triggerClass}
        onClick={() => setOpen(true)}
        aria-label="Search (Ctrl+K)"
      >
        <SearchIcon className="size-4" aria-hidden="true" />
        Search leads, customers, invoices…
        <kbd className={kbdClass}>Ctrl K</kbd>
      </button>
      <button
        type="button"
        className="rounded-sm p-2 text-muted-foreground hover:text-foreground sm:hidden"
        onClick={() => setOpen(true)}
        aria-label="Search"
      >
        <SearchIcon className="size-5" aria-hidden="true" />
      </button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery("");
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="top-[12%] translate-y-0 gap-0 p-0 pt-6 sm:max-w-xl"
        >
          <DialogTitle className="sr-only">Search</DialogTitle>
          <div className="flex items-center gap-2 border-b border-hairline px-4">
            <SearchIcon
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              autoFocus
              role="combobox"
              aria-expanded={results.length > 0}
              aria-controls={listId}
              aria-activedescendant={
                results[active] ? `${listId}-${active}` : undefined
              }
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setActive((index) => Math.min(index + 1, results.length - 1));
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActive((index) => Math.max(index - 1, 0));
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  go(results[active]);
                }
              }}
              placeholder="Name, email, phone, invoice or quote number…"
              aria-label="Search"
              className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div
            id={listId}
            role="listbox"
            aria-label="Results"
            className="max-h-[60vh] overflow-y-auto p-2"
          >
            {results.map((result, index) => {
              const Icon = kindIcon[result.kind];
              return (
                <div
                  key={`${result.kind}-${result.id}`}
                  id={`${listId}-${index}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === active}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    go(result);
                  }}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2",
                    index === active && "bg-accent",
                  )}
                >
                  <Icon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {result.title}
                    </span>
                    {result.subtitle && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {result.subtitle}
                      </span>
                    )}
                  </span>
                  <span className="eyebrow text-muted-foreground">
                    {kindLabel[result.kind]}
                  </span>
                </div>
              );
            })}
            {query.trim().length >= 2 && !loading && results.length === 0 && (
              <p className="px-3 py-8 text-center font-nouveau text-sm italic text-muted-foreground">
                Nothing matches “{query.trim()}”.
              </p>
            )}
            {query.trim().length < 2 && (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                Type at least two characters. ↑ ↓ to move, Enter to open.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
