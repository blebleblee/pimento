/**
 * Converts rich HTML clipboard data (from Gemini, ChatGPT, Claude, Jira, Slack, Gitea, GitHub)
 * into clean Markdown so that headers, bolding, italics, code blocks, tables, and lists
 * are accurately preserved instead of flattened into plain text.
 */
export function htmlToMarkdown(html: string): string {
  if (!html || typeof html !== "string") return "";

  // If running in browser with DOMParser
  if (typeof window !== "undefined" && typeof DOMParser !== "undefined") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, "text/html");
      const md = walkDomNode(doc.body).trim();
      return cleanupMarkdown(md);
    } catch (e) {
      console.warn("DOMParser failed, falling back to regex parser", e);
    }
  }

  // Fallback regex converter for SSR / Node environments
  return fallbackHtmlToMarkdown(html);
}

function convertTableElementToMarkdown(table: Element): string {
  const rows = Array.from(table.querySelectorAll("tr"));
  if (rows.length === 0) return "";

  const mdRows: string[] = [];
  let headerGenerated = false;

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    const cells = Array.from(row.querySelectorAll("th, td"));
    if (cells.length === 0) continue;

    const cellContents = cells.map((cell) => {
      let cellMd = walkDomNode(cell).trim();
      cellMd = cellMd.replace(/\n+/g, "<br>").replace(/\|/g, "\\|");
      return cellMd;
    });

    mdRows.push(`| ${cellContents.join(" | ")} |`);

    const isHeaderRow =
      row.parentElement?.tagName.toLowerCase() === "thead" ||
      row.querySelector("th") !== null ||
      (!headerGenerated && rIdx === 0);

    if (isHeaderRow && !headerGenerated) {
      const separators = cells.map((cell) => {
        const align = cell.getAttribute("align") || (cell as HTMLElement).style?.textAlign;
        if (align === "center") return ":---:";
        if (align === "right") return "---:";
        return ":---";
      });
      mdRows.push(`| ${separators.join(" | ")} |`);
      headerGenerated = true;
    }
  }

  return `\n\n${mdRows.join("\n")}\n\n`;
}

function walkDomNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || "";
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return "";
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === "script" || tag === "style" || tag === "meta") return "";

  if (tag === "table") {
    return convertTableElementToMarkdown(el);
  }
  if (tag === "thead" || tag === "tbody" || tag === "tfoot") {
    return "";
  }

  const childText = Array.from(el.childNodes).map(walkDomNode).join("");

  switch (tag) {
    case "h1":
      return `\n\n# ${childText.trim()}\n\n`;
    case "h2":
      return `\n\n## ${childText.trim()}\n\n`;
    case "h3":
      return `\n\n### ${childText.trim()}\n\n`;
    case "h4":
    case "h5":
    case "h6":
      return `\n\n#### ${childText.trim()}\n\n`;
    case "strong":
    case "b": {
      const trimmed = childText.trim();
      return trimmed ? `**${trimmed}**` : "";
    }
    case "em":
    case "i": {
      const trimmed = childText.trim();
      return trimmed ? `*${trimmed}*` : "";
    }
    case "pre":
      return `\n\n\`\`\`\n${childText.replace(/\n$/, "")}\n\`\`\`\n\n`;
    case "code": {
      if (el.parentElement?.tagName.toLowerCase() === "pre") {
        return childText;
      }
      const trimmed = childText.trim();
      return trimmed ? `\`${trimmed}\`` : "";
    }
    case "li":
      return `\n* ${childText.trim()}`;
    case "ul":
    case "ol":
      return `\n${childText.trim()}\n\n`;
    case "p":
      return `\n\n${childText.trim()}\n\n`;
    case "blockquote":
      return `\n\n> ${childText.trim()}\n\n`;
    case "br":
      return "\n";
    case "hr":
      return "\n\n---\n\n";
    case "a": {
      const href = el.getAttribute("href") || "";
      const trimmed = childText.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        return "";
      }
      if (trimmed === href) {
        return href;
      }
      if (href.startsWith("#")) {
        return trimmed;
      }
      return `[${trimmed}](${href})`;
    }
    case "tr":
    case "th":
    case "td":
      return childText;
    default:
      return childText;
  }
}

function parseHtmlTables(html: string): string {
  return html.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_m, tableInner) => {
    const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    const mdRows: string[] = [];
    let rowMatch;
    let hasHeader = false;

    while ((rowMatch = rowRegex.exec(tableInner)) !== null) {
      const rowContent = rowMatch[1];
      const cellRegex = /<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi;
      const cells: string[] = [];
      let cellMatch;
      let isTh = false;

      while ((cellMatch = cellRegex.exec(rowContent)) !== null) {
        if (cellMatch[0].startsWith("<th")) isTh = true;
        const text = cellMatch[1]
          .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, "**$1**")
          .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, "**$1**")
          .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
          .replace(/<br\s*\/?>/gi, "<br>")
          .replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, "[$2]($1)")
          .replace(/<[^>]+>/g, "")
          .replace(/&#34;/g, "\"")
          .replace(/&#39;/g, "'")
          .replace(/&amp;/g, "&")
          .trim()
          .replace(/\n+/g, " ")
          .replace(/\|/g, "\\|");
        cells.push(text);
      }

      if (cells.length > 0) {
        mdRows.push(`| ${cells.join(" | ")} |`);
        if ((isTh || !hasHeader) && mdRows.length === 1) {
          mdRows.push(`| ${cells.map(() => ":---").join(" | ")} |`);
          hasHeader = true;
        }
      }
    }

    return mdRows.length > 0 ? `\n\n${mdRows.join("\n")}\n\n` : "";
  });
}

function fallbackHtmlToMarkdown(html: string): string {
  let md = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");

  // Process tables first before other tags get stripped
  md = parseHtmlTables(md);

  // Replace headers
  md = md.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n\n# $1\n\n");
  md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n\n## $1\n\n");
  md = md.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n\n### $1\n\n");
  md = md.replace(/<h[4-6][^>]*>([\s\S]*?)<\/h[4-6]>/gi, "\n\n#### $1\n\n");

  // Anchors & Links
  md = md.replace(/<a[^>]*href="#[^"]*"[^>]*>([\s\S]*?)<\/a>/gi, "$1");
  md = md.replace(/<a\b[^>]*\/>/gi, "");
  md = md.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href, text) => {
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith("#")) return "";
    return `[${trimmed}](${href})`;
  });

  // Code blocks & inline code
  md = md.replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, "\n\n```\n$1\n```\n\n");
  md = md.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, "\n\n```\n$1\n```\n\n");
  md = md.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`");

  // Bold & italics
  md = md.replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, "**$1**");
  md = md.replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, "*$1*");
  md = md.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`");

  // Lists
  md = md.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n* $1");
  md = md.replace(/<\/(?:ul|ol)>/gi, "\n\n");

  // Paragraphs & line breaks
  md = md.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, "\n\n$1\n\n");
  md = md.replace(/<br\s*\/?>/gi, "\n");
  md = md.replace(/<hr\s*\/?>/gi, "\n\n---\n\n");

  // Strip remaining tags
  md = md.replace(/<[^>]+>/g, "");

  return cleanupMarkdown(md);
}

function cleanupMarkdown(md: string): string {
  return md
    .split(/(^```[^\n]*\n[\s\S]*?^```(?=\n|$))/gm)
    .map((part, index) =>
      index % 2
        ? part
        : part
            .split("\n")
            .map((l) =>
              l.trim().startsWith("|")
                ? l.trim()
                : l.replace(/([^\s])[ \t]{2,}/g, "$1 ").trimEnd()
            )
            .join("\n")
            .replace(/\n{3,}/g, "\n\n")
    )
    .join("")
    .trim();
}
