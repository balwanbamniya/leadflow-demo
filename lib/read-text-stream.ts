/**
 * POSTs JSON to a streaming text route and reports the growing text as it
 * arrives. Non-2xx responses throw with the route's plain-text message, so
 * callers never mistake an error body for generated content.
 */
export async function readTextStream(
  url: string,
  body: unknown,
  onText: (text: string) => void,
) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    const message = await res.text().catch(() => "");
    throw new Error(message || "The AI assistant is unavailable right now.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    onText(text);
  }
  return text;
}
