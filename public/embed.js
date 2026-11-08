/*
 * LeadFlow website widget.
 *
 *   <div data-leadflow="book"></div>          (or "quote")
 *   <script src="https://YOUR-APP/embed.js" async></script>
 *
 * Optional: data-service="consultation" preselects a service by its slug.
 */
(() => {
  const script = document.currentScript;
  const origin = new URL(script.src).origin;

  for (const host of document.querySelectorAll("[data-leadflow]")) {
    if (host.dataset.leadflowMounted) continue;
    host.dataset.leadflowMounted = "true";

    const kind = host.dataset.leadflow === "quote" ? "quote" : "book";
    const src = new URL(`/embed/${kind}`, origin);
    if (host.dataset.service)
      src.searchParams.set("service", host.dataset.service);

    const frame = document.createElement("iframe");
    frame.src = src.toString();
    frame.title = kind === "quote" ? "Request a quote" : "Book online";
    frame.loading = "lazy";
    frame.style.cssText =
      "width:100%;min-height:480px;border:0;color-scheme:normal;";
    host.appendChild(frame);

    window.addEventListener("message", (event) => {
      if (event.origin !== origin || event.source !== frame.contentWindow)
        return;
      if (event.data?.type === "leadflow:resize") {
        frame.style.height = `${event.data.height}px`;
      }
    });
  }
})();
