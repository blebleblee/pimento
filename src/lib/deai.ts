export interface DeAiOptions {
  stripMarkdown?: boolean;
  stripAiChatter?: boolean;
  humanizeTone?: boolean;
  stripAiTypography?: boolean;
  normalizeSpacing?: boolean;
}

// Common AI conversational preambles
const AI_PREAMBLES = [
  /^(?:certainly|sure thing|sure|absolutely|of course)[,!.]?\s*(?:here(?:'s| is| are)|below is|i(?:'ve| have) (?:put together|analyzed|prepared))[^\n]*\n+/gi,
  /^(?:here(?:'s| is| are)|below is|i'd be happy to help with that)[^\n]*:\s*\n+/gi,
  /^(?:as requested|great question|thanks for reaching out)[,!.]?\s*(?:here(?:'s| is| are)|below is)?[^\n]*\n+/gi,
  /^(?:based on the (?:logs|information|details|error) provided)[,!.]?\s*(?:here(?:'s| is| are)|i can see that)?[^\n]*\n+/gi,
];

// Common AI closing fluff / postambles
const AI_POSTAMBLES = [
  /\n+(?:hope this helps|i hope this helps|let me know if you (?:have any (?:other )?questions|need (?:any )?(?:further|more) (?:help|assistance)|would like me to))[^\n.]*\.?\s*$/gi,
  /\n+(?:feel free to reach out|don't hesitate to reach out|feel free to ask)[^\n.]*\.?\s*$/gi,
  /\n+(?:cheers|best regards|warm regards|sincerely),?\s*(?:\[?[a-zA-Z\s]+\]?)?\s*$/gi,
];

// Robotic phrases to simplify into natural human language
const HUMAN_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bit is worth noting that\b/gi, "note that"],
  [/\bit's important to keep in mind that\b/gi, "remember that"],
  [/\bit is crucial that\b/gi, "make sure"],
  [/\bin order to\b/gi, "to"],
  [/\bfurthermore,\s*/gi, "also, "],
  [/\bmoreover,\s*/gi, "also, "],
  [/\badditionally,\s*/gi, "also, "],
  [/\bin summary,?\s*/gi, ""],
  [/\bin conclusion,?\s*/gi, ""],
  [/\bto summarize,?\s*/gi, ""],
  [/\butilize\b/gi, "use"],
  [/\bleverage\b/gi, "use"],
  [/\bdelve into\b/gi, "look into"],
  [/\btestament to\b/gi, "sign of"],
  [/\ba myriad of\b/gi, "many"],
];

const SCRUBBER_TOKEN = /^(?:\[[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\]|<REDACTED(?:_[A-Z0-9]+)+>)$/;

export function cleanAiResponse(text: string, options: DeAiOptions = {}): string {
  if (!text) return "";

  const {
    stripMarkdown = true,
    stripAiChatter = true,
    humanizeTone = true,
    stripAiTypography = true,
    normalizeSpacing = true,
  } = options;

  // Protect code, URLs and scrubber tokens ([SECRET_1], [LEGACY_PROJECT], <REDACTED_SECRET>)
  // from transformations intended for prose, so tokens survive for de-obfuscation.
  const protectedText: string[] = [];
  const protectedIndexes = new Map<string, number>();
  let result = text.replace(
    /^ {0,3}((`|~)\2{2,})(?!\2)[^\r\n]*\r?\n([\s\S]*?)(?:^ {0,3}\1\2*[ \t]*(?=\r?$)|(?![\s\S]))|(?<!`)(`+)(?!`)([^\r\n]*?)(?<!`)\4(?!`)|\bhttps?:\/\/(?:\[[^\]\s]+\][^\s()[\]<>"']*|[^\s()[\]<>"']+)|\[[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\]|<REDACTED(?:_[A-Z0-9]+)+>|\u0000/gim,
    (match, _fence, _fenceChar, block: string | undefined, _ticks, inline: string | undefined) => {
      // The pattern is case-insensitive for code fences; tokens must match exactly.
      if ((match[0] === "[" || match[0] === "<") && !SCRUBBER_TOKEN.test(match)) return match;
      const value = stripMarkdown ? (block ?? (inline ? inline.trim() : inline) ?? match) : match;
      let index = protectedIndexes.get(value);
      if (index === undefined) {
        index = protectedText.push(value) - 1;
        protectedIndexes.set(value, index);
      }
      return `\u0000${index}\u0000`;
    },
  ).trim();

  // 1. Strip AI conversational fluff at start and end
  if (stripAiChatter) {
    for (const preamble of AI_PREAMBLES) {
      result = result.replace(preamble, "");
    }
    for (const postamble of AI_POSTAMBLES) {
      result = result.replace(postamble, "");
    }
    result = result.trim();
  }

  // 2. Strip telltale AI typography (em-dashes, smart quotes, ellipsis, zero-width chars)
  if (stripAiTypography) {
    // Strip zero-width & invisible unicode characters (often present in copied web AI text)
    result = result.replace(/[\u200B-\u200D\uFEFF\u200E\u200F\u2060]/g, "");

    // Convert non-breaking spaces and thin spaces to standard space
    result = result.replace(/[\u00A0\u202F\u2009\u2008\u2007\u2006\u2005\u2004\u2003\u2002]/g, " ");

    // Remove or normalize em-dashes (—) and en-dashes (–)
    // Telltale AI colon-emdash combos: "Header: — content" -> "Header: content"
    result = result.replace(/:[ \t]*[—–][ \t]*/g, ": ");

    // Em-dash between words "word — word" -> "word - word"
    result = result.replace(/[ \t]*[—–][ \t]*/g, " - ");

    // Any remaining standalone em-dash
    result = result.replace(/[—–]/g, "-");

    // Replace curly/smart quotes with standard straight quotes
    result = result.replace(/[“”]/g, '"');
    result = result.replace(/[‘’]/g, "'");

    // Replace horizontal ellipsis with standard dots
    result = result.replace(/…/g, "...");

    // Replace artificial unicode bullets with clean email dash
    result = result.replace(/^[\t ]*[•⁃‣◦▪▫]\s*/gm, "- ");
  }

  // 3. Humanize overly robotic words
  if (humanizeTone) {
    for (const [pattern, replacement] of HUMAN_REPLACEMENTS) {
      result = result.replace(pattern, replacement);
    }
  }

  // 4. Strip Markdown formatting
  if (stripMarkdown) {
    const formatHeading = (heading: string) => {
      const clean = heading.replace(/\*\*/g, "").trim();
      const words = clean.split(/\s+/);
      const isTitleCased = words.length > 0 && words.every((w) => {
        const firstLetter = w.match(/[a-zA-Z]/);
        return !firstLetter || firstLetter[0] === firstLetter[0].toUpperCase();
      });
      let finalHeading = clean;
      if (isTitleCased) {
        finalHeading = words
          .map((w) => {
            if (w.includes("\u0000")) return w;
            const letters = w.replace(/[^a-zA-Z]/g, "");
            // Preserve technical acronyms (2+ letters, all uppercase like AWS, IAM, API, SQL)
            if (letters.length >= 2 && letters === letters.toUpperCase()) {
              return w;
            }
            return w.toLowerCase();
          })
          .join(" ");
      }
      return finalHeading.endsWith(":") ? finalHeading : `${finalHeading}:`;
    };

    // Remove markdown headers: # Title, ## Title -> Title
    result = result.replace(/^#{1,6}[ \t]+(.+)$/gm, (_match, heading: string) => formatHeading(heading));

    // Standalone bold headers on their own line: **Title** or **Title:** -> Title:
    result = result.replace(/^[\t ]*\*\*([^*]+)\*\*[:\s]*$/gm, (_match, heading: string) => formatHeading(heading));

    // Remove bold and italics: **text** -> text, *text* -> text, __text__ -> text, _text_ -> text
    result = result.replace(/\*\*(.+?)\*\*/g, "$1");
    result = result.replace(/__(.+?)__/g, "$1");
    result = result.replace(/(?<!\*)\*(?!\*)([^\n*]+)\*(?!\*)/g, "$1");
    // Underscore emphasis cannot start or end inside a word (my_var, snake_case_name).
    result = result.replace(/(?<![\p{L}\p{N}_])_(?![_\s])([^\n_]+?)(?<!\s)_(?![\p{L}\p{N}_])/gu, "$1");

    // Convert markdown bullet points (* or + or -) to clean email dashes
    result = result.replace(/^[\t ]*[*+-]\s+/gm, "- ");

    // Remove blockquote markers > text -> text
    result = result.replace(/^[\t ]*>\s?/gm, "");

    // Strip HTML anchor elements: <a ...>text</a> -> text, and remove empty anchors
    result = result.replace(/<a\b[^>]*\/>/gi, "");
    result = result.replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, (_m, inner) => {
      const trimmed = inner.trim();
      return trimmed.startsWith("#") ? "" : trimmed;
    });

    // Convert autolinks <https://...> or <\u0000...\u0000> -> https://...
    result = result.replace(/<(\u0000\d+\u0000)>/g, "$1");
    result = result.replace(/<(https?:\/\/[^>]+)>/g, "$1");

    // Convert links [title](url)
    // - Anchors (#...): return title (omit if title is anchor-like or empty)
    // - Same title and url (e.g. [README.md](README.md)): return url
    // - External web URLs (http/https): return title (url)
    // - Relative internal files (e.g. [Doc Title](Test01.md)): return title
    result = result.replace(/\[([^\]]*)\]\(([^)]*)\)/g, (_m, title, url) => {
      const cleanTitle = title.trim();
      const cleanUrl = url.trim();
      if (!cleanTitle || cleanTitle.startsWith("#")) return "";
      if (cleanUrl.startsWith("#")) return cleanTitle;
      if (cleanTitle === cleanUrl) return cleanUrl;
      if (/^https?:\/\//i.test(cleanUrl) || cleanUrl.startsWith("\u0000")) {
        return `${cleanTitle} (${cleanUrl})`;
      }
      return cleanTitle;
    });

    // Strip standalone markdown anchor targets like {#anchor-name} or (#anchor-name)
    result = result.replace(/\{#[^}]+\}/g, "");
    result = result.replace(/(?<!\])\(#[^)]+\)/g, "");

    // Remove markdown horizontal rules
    result = result.replace(/^[-*_]{3,}\s*$/gm, "");

    // Format markdown tables into clean, readable text tables:
    // 1. Replace <br> inside table rows with a slash separator
    result = result.replace(/^([\t ]*\|.+)$/gm, (_match, line) => {
      return line.replace(/<br\s*\/?>/gi, " / ");
    });

    // 2. Remove separator rows (| :--- | :--- |)
    result = result.replace(/^[\t ]*\|?[\s:\-|]+\|?[\t ]*$/gm, "");

    // 3. Format each table row cleanly: trim outer pipes, trim each cell, join with " | "
    result = result.replace(/^[\t ]*\|(.+)\|[\t ]*$/gm, (_m, rowContent) => {
      const cells = rowContent.split("|").map((c: string) => c.trim());
      return cells.join(" | ");
    });

    // Convert remaining HTML breaks to newlines
    result = result.replace(/<br\s*\/?>/gi, "\n");
  }

  // 5. Normalize spacing & excessive blank lines
  if (normalizeSpacing) {
    // Replace ampersand between words ("cats & dogs", "cats&dogs") with 'and'.
    // Only literal '&' between words or when surrounded by whitespace, so R&D, AT&T, &amp; and query strings (a=1&b=2) stay intact.
    result = result.replace(/\b([a-zA-Z]{2,})&([a-zA-Z]{2,})\b/g, "$1 and $2");
    result = result.replace(/(?<=\S)[ \t]+&[ \t]+(?=\S)/g, " and ");
    result = result.replace(/\n{3,}/g, "\n\n");
    result = result
      .split("\n")
      .map((line) => {
        if (!stripMarkdown && line.trim().startsWith("|")) {
          return line.trimEnd();
        }
        return line.replace(/([^\s])[ \t]{2,}/g, "$1 ").trimEnd();
      })
      .join("\n")
      .trim();
  }

  return result.replace(/\u0000(\d+)\u0000/g, (_match, index) => protectedText[Number(index)]);
}
