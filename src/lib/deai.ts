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

export function cleanAiResponse(text: string, options: DeAiOptions = {}): string {
  if (!text) return "";

  const {
    stripMarkdown = true,
    stripAiChatter = true,
    humanizeTone = true,
    stripAiTypography = true,
    normalizeSpacing = true,
  } = options;

  // Protect code and URLs from transformations intended for prose.
  const protectedText: string[] = [];
  const protectedIndexes = new Map<string, number>();
  let result = text.replace(
    /^ {0,3}((`|~)\2{2,})(?!\2)[^\r\n]*\r?\n([\s\S]*?)(?:^ {0,3}\1\2*[ \t]*(?=\r?$)|(?![\s\S]))|(?<!`)(`+)(?!`)([^\r\n]*?)(?<!`)\4(?!`)|\bhttps?:\/\/(?:\[[^\]\s]+\][^\s()[\]<>"']*|[^\s()[\]<>"']+)|\u0000/gim,
    (match, _fence, _fenceChar, block: string | undefined, _ticks, inline: string | undefined) => {
      const value = stripMarkdown ? (block ?? inline ?? match) : match;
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
    // Remove markdown headers: # Title, ## Title -> Title
    result = result.replace(/^#{1,6}[ \t]+(.+)$/gm, (_match, heading: string) =>
      heading.endsWith(":") ? heading : `${heading}:`);

    // Remove bold and italics: **text** -> text, *text* -> text, __text__ -> text
    result = result.replace(/\*\*(.+?)\*\*/g, "$1");
    result = result.replace(/__(.+?)__/g, "$1");
    result = result.replace(/(?<!\*)\*(?!\*)([^\n*]+)\*(?!\*)/g, "$1");

    // Convert markdown bullet points (* or +) to clean email dashes
    result = result.replace(/^[\t ]*[*+]\s+/gm, "- ");

    // Remove blockquote markers > text -> text
    result = result.replace(/^[\t ]*>\s?/gm, "");

    // Convert links [title](url) -> title (url) or just title if title === url
    result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, title, url) => {
      if (title.trim() === url.trim()) return url;
      return `${title} (${url})`;
    });

    // Remove markdown horizontal rules
    result = result.replace(/^[-*_]{3,}\s*$/gm, "");

  }

  // 5. Normalize spacing & excessive blank lines
  if (normalizeSpacing) {
    result = result.replace(/\n{3,}/g, "\n\n");
    result = result
      .split("\n")
      .map((line) => line.trimEnd())
      .join("\n")
      .trim();
  }

  return result.replace(/\u0000(\d+)\u0000/g, (_match, index) => protectedText[Number(index)]);
}
