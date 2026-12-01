const DEFAULT_MAX_BYTES = 4 * 1024 * 1024;

export async function readJsonObject(request: Request, maxBytes = DEFAULT_MAX_BYTES) {
  const reader = request.body?.getReader();
  if (!reader) {
    return { error: Response.json({ error: "JSON object required" }, { status: 400 }) } as const;
  }

  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let bytes = 0;
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => undefined);
        return { error: Response.json({ error: "Request body is too large" }, { status: 413 }) } as const;
      }
      text += decoder.decode(value, { stream: true });
    }

    const body: unknown = JSON.parse(text + decoder.decode());
    if (isObject(body)) return { body } as const;
  } catch {
    // Invalid JSON, invalid UTF-8, or an incomplete stream.
  } finally {
    reader.releaseLock();
  }
  return { error: Response.json({ error: "JSON object required" }, { status: 400 }) } as const;
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
