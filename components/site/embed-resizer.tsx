"use client";

import { useEffect } from "react";

/** Tells the host page (public/embed.js) how tall the widget is, so the iframe never scrolls. */
export function EmbedResizer() {
  useEffect(() => {
    if (window.parent === window) return;
    const post = () =>
      window.parent.postMessage(
        {
          type: "leadflow:resize",
          height: document.documentElement.scrollHeight,
        },
        "*",
      );
    const observer = new ResizeObserver(post);
    observer.observe(document.body);
    post();
    return () => observer.disconnect();
  }, []);
  return null;
}
