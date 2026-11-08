"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

const POLL_MS = 30_000;

// One poller shared by the sidebar and the mobile bar, however many mount.
let count = 0;
let timer: number | undefined;
const listeners = new Set<() => void>();

function load() {
  if (document.visibilityState !== "visible") return;
  fetch("/api/inbox/unread")
    .then((response) => (response.ok ? response.json() : null))
    .then((body: { count: number } | null) => {
      if (!body || body.count === count) return;
      count = body.count;
      for (const listener of listeners) listener();
    })
    .catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    load();
    timer = window.setInterval(load, POLL_MS);
    document.addEventListener("visibilitychange", load);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    }
  };
}

const noopSubscribe = () => () => {};

/** Unread conversations for the nav badge — polled while the tab is visible, and refreshed on navigation. */
export function useUnreadCount(enabled: boolean) {
  const pathname = usePathname();
  const value = useSyncExternalStore(
    enabled ? subscribe : noopSubscribe,
    () => count,
    () => 0,
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-fetch on navigation so reading a thread clears the badge
  useEffect(() => {
    if (enabled) load();
  }, [enabled, pathname]);

  return enabled ? value : 0;
}
