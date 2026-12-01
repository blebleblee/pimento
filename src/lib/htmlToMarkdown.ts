/**
 * Converts rich HTML clipboard data (from Gemini, ChatGPT, Claude, Jira, Slack)
 * into clean Markdown so that headers, bolding, italics, code blocks, and lists
 * are accurately preserved instead of flattened into plain text.
 */
export function htmlToMarkdown(html: string): string {
  if (!html || typeof html !== "string") return "";

  // If running in browser with DOMParser
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    try {
      const template = document.createElement("template");
      template.innerHTML = html;
      const md = Array.from(template.content.childNodes).map(walkDomNode).join("");
      return cleanupMarkdown(md);
    } catch (e) {
      console.warn("HTML conversion failed, falling back to regex parser", e);
    }
  }

  // Fallback regex converter for SSR / Node environments
  return fallbackHtmlToMarkdown(html);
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
      return trimmed ? ` **${trimmed}** ` : "";
    }
    case "em":
    case "i": {
      const trimmed = childText.trim();
      return trimmed ? ` *${trimmed}* ` : "";
    }
    case "pre":
      return `\n\n\`\`\`\n${childText.replace(/\n$/, "")}\n\`\`\`\n\n`;
    case "code": {
      // If nested inside <pre>, don't add inline backticks
      if (el.parentElement?.tagName.toLowerCase() === "pre") {
        return childText;
      }
      const trimmed = childText.trim();
      return trimmed ? ` \`${trimmed}\` ` : "";
    }
    case "table": {
      const rows = Array.from((el as HTMLTableElement).rows).map((row) =>
        Array.from(row.cells).map((cell) =>
          walkDomNode(cell).trim().replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ")
        )
      );
      const columns = Math.max(0, ...rows.map((row) => row.length));
      if (!columns) return "";
      const [header, ...body] = rows;
      const formatRow = (row: string[]) =>
        `| ${Array.from({ length: columns }, (_, index) => row[index] ?? "").join(" | ")} |`;
      return `\n\n${[header, Array(columns).fill("---"), ...body].map(formatRow).join("\n")}\n\n`;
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
      const href = el.getAttribute("href");
      const trimmed = childText.trim();
      return href ? `[${trimmed || href}](${href})` : trimmed;
    }
    default:
      return childText;
  }
}

function fallbackHtmlToMarkdown(html: string): string {
  let md = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  // Replace headers
  md = md.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n\n# $1\n\n");
  md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n\n## $1\n\n");
  md = md.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n\n### $1\n\n");
  md = md.replace(/<h[4-6][^>]*>([\s\S]*?)<\/h[4-6]>/gi, "\n\n#### $1\n\n");

  // Code blocks & inline code
  md = md.replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, "\n\n```\n$1\n```\n\n");
  md = md.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, "\n\n```\n$1\n```\n\n");
  md = md.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, " `$1` ");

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
    .map((part, index) => index % 2 ? part : part
      .replace(/[ \t]+\n/g, "\n")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n"))
    .join("")
    .trim();
}
