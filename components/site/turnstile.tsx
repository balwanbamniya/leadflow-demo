"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (element: HTMLElement, options: { sitekey: string }) => string;
      remove: (widgetId: string) => void;
    };
  }
}

const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/**
 * Cloudflare's bot check. Renders nothing until keys are configured; once
 * they are, the widget adds a `cf-turnstile-response` field to the form.
 */
export function Turnstile() {
  const ref = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!siteKey || !loaded || !ref.current || !window.turnstile) return;
    const widgetId = window.turnstile.render(ref.current, { sitekey: siteKey });
    return () => window.turnstile?.remove(widgetId);
  }, [loaded]);

  if (!siteKey) return null;
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setLoaded(true)}
      />
      <div ref={ref} />
    </>
  );
}
