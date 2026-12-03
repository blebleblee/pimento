export interface ParsedTerm {
  term: string;
  replacement?: string;
  category?: string;
}

/**
 * Parses a bulk input string (either JSON array or CSV/line-by-line) into custom terms.
 */
export function parseBulkTerms(input: string): ParsedTerm[] {
  const trimmed = input.trim();
  if (!trimmed) return [];

  // 1. Try parsing as JSON
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      const results: ParsedTerm[] = [];

      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const record = item as Record<string, unknown>;
        const term = typeof record.term === "string" ? record.term.trim() : "";
        if (!term) continue;

        const replacement =
          typeof record.replacement === "string" && record.replacement.trim()
            ? record.replacement.trim()
            : undefined;

        const category =
          typeof record.category === "string" && record.category.trim()
            ? record.category.trim()
            : "CUSTOM";

        results.push({ term, replacement, category });
      }

      if (results.length > 0) return results;
    } catch {
      // Fall through to CSV / line-by-line parsing
    }
  }

  // 2. Parse as CSV or line-by-line format:
  // "term,replacement,category" or "term"
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const results: ParsedTerm[] = [];

  for (const line of lines) {
    if (line.startsWith("#") || line.startsWith("//")) continue;
    if (/^term\s*,\s*replacement/i.test(line)) continue;

    // Parse CSV line with quote awareness and optional whitespace around delimiters
    const parts: string[] = [];
    const fieldRegex = /(?:^|,)[ \t]*(?:"((?:[^"]|"")*)"|([^,]*))/g;
    let match: RegExpExecArray | null;
    while ((match = fieldRegex.exec(line)) !== null) {
      const rawValue = match[1] !== undefined ? match[1].replace(/""/g, '"') : match[2];
      parts.push(rawValue.trim().replace(/^["']|["']$/g, ""));
    }

    const term = parts[0]?.trim();
    if (!term) continue;

    const replacement = parts[1]?.trim() || undefined;
    const category = parts[2]?.trim() || "CUSTOM";

    results.push({ term, replacement, category });
  }

  return results;
}

/**
 * Serializes terms into a formatted JSON string for export.
 */
export function exportTermsToJson(
  terms: Array<{ term: string; replacement?: string | null; category?: string }>
): string {
  const clean = terms.map((t) => ({
    term: t.term,
    replacement: t.replacement ?? null,
    category: t.category ?? "CUSTOM",
  }));
  return JSON.stringify(clean, null, 2);
}
