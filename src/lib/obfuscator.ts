import { allocateFormatPreservingToken } from "./fpe.ts";

export type ObfuscationFormatMode = "tokens" | "format-preserving";

export interface ObfuscationRuleConfig {
  maskIps?: boolean;
  maskEmails?: boolean;
  maskHostnames?: boolean;
  maskUsers?: boolean;
  maskSecrets?: boolean;
  maskDbUrls?: boolean;
  maskUuids?: boolean;
  maskMacs?: boolean;
  maskFinancial?: boolean;
  formatMode?: ObfuscationFormatMode;
  hardRedactSecrets?: boolean;
  useCustomTerms?: boolean;
  customTerms?: Array<{ term: string; replacement?: string | null }>;
}

export interface EntityMatch {
  type: string;
  original: string;
  token: string;
  start: number;
  end: number;
}

export interface ObfuscationResult {
  originalText: string;
  obfuscatedText: string;
  mapping: Record<string, string>; // { "[IP_1]": "192.168.1.1" }
  reverseMapping: Record<string, string>; // { "192.168.1.1": "[IP_1]" }
  matches: EntityMatch[];
  stats: Record<string, number>;
}

const IGNORED_HOSTNAMES = new Set([
  "localhost",
  "github.com",
  "gitlab.com",
  "google.com",
  "microsoft.com",
  "apple.com",
  "docker.com",
  "ubuntu.com",
  "debian.org",
  "redhat.com",
  "w3.org",
  "json-schema.org",
  "npmjs.com",
  "npmjs.org",
  "example.com",
  "example.org",
  "schema.org",
  "oracle.com",
  "apache.org",
  "kubernetes.io",
]);

interface CandidateMatch {
  type: string;
  start: number;
  end: number;
  value: string;
  preferredReplacement?: string;
}

export function obfuscateText(
  text: string,
  config: ObfuscationRuleConfig = {}
): ObfuscationResult {
  const {
    maskIps = true,
    maskEmails = true,
    maskHostnames = true,
    maskUsers = true,
    maskSecrets = true,
    maskDbUrls = true,
    maskUuids = true,
    maskMacs = true,
    maskFinancial = true,
    formatMode = "tokens",
    hardRedactSecrets = false,
    useCustomTerms = true,
    customTerms = [],
  } = config;

  if (!text) {
    return {
      originalText: "",
      obfuscatedText: "",
      mapping: {},
      reverseMapping: {},
      matches: [],
      stats: {},
    };
  }

  const candidates: CandidateMatch[] = [];

  // 1. Custom Terms (highest precedence)
  if (useCustomTerms && customTerms.length > 0) {
    for (const item of customTerms) {
      if (!item.term || !item.term.trim()) continue;
      const term = item.term.trim();
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "giu");
      let m: RegExpExecArray | null;
      while ((m = regex.exec(text)) !== null) {
        candidates.push({
          type: "CUSTOM",
          start: m.index,
          end: m.index + m[0].length,
          value: m[0],
          preferredReplacement: item.replacement || undefined,
        });
      }
    }
  }

  // 2. Database Connection Strings & URLs with embedded passwords
  if (maskDbUrls) {
    const dbUrlRegex = /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp|mssql|oracle|sqlite):\/\/[^\s"'`<>]+/gi;
    let m: RegExpExecArray | null;
    while ((m = dbUrlRegex.exec(text)) !== null) {
      candidates.push({
        type: "DB_URL",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }

    // Match user info only inside the authority, before the first path delimiter.
    const httpAuthRegex = /\bhttps?:\/\/[^\s:@/?#"'`<>]+:[^\s@/?#"'`<>]*@[^\s"'`<>]+/gi;
    while ((m = httpAuthRegex.exec(text)) !== null) {
      candidates.push({
        type: "SECRET_URL",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }
  }

  // 3. Private keys and credentials
  if (maskSecrets) {
    const pemMarker = /-----(BEGIN|END) ([A-Z0-9_ -]*PRIVATE KEY)-----/g;
    const pemStarts = new Map<string, number>();
    let m: RegExpExecArray | null;
    while ((m = pemMarker.exec(text)) !== null) {
      const [, marker, label] = m;
      if (marker === "BEGIN") {
        if (!pemStarts.has(label)) pemStarts.set(label, m.index);
      } else {
        const start = pemStarts.get(label);
        if (start === undefined) continue;
        const end = m.index + m[0].length;
        candidates.push({ type: "PRIVATE_KEY", start, end, value: text.slice(start, end) });
        pemStarts.delete(label);
      }
    }

    // A pasted log may end before the closing marker.
    const firstUnclosed: number | undefined = pemStarts.values().next().value;
    if (firstUnclosed !== undefined) {
      candidates.push({ type: "PRIVATE_KEY", start: firstUnclosed, end: text.length, value: text.slice(firstUnclosed) });
    }

    // Compact signed JWTs and five-part encrypted tokens.
    const jwtRegex = /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{5,}\.(?:[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*)/g;
    while ((m = jwtRegex.exec(text)) !== null) {
      candidates.push({
        type: "SECRET",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }

    // Quoted values can include spaces, punctuation and escaped quotes.
    const secretAssignmentRegex = /\b(?:(?:api[_-]?key|client[_-]?secret|(?:auth|access|refresh)[_-]?token|password|passwd|secret)["']?[^\S\r\n]*[:=][^\S\r\n]*|bearer(?:[^\S\r\n]*[:=][^\S\r\n]*|[^\S\r\n]+))(?:"((?:[^"\\\r\n]|\\[^\r\n])*)"|'((?:[^'\\\r\n]|\\[^\r\n])*)'|([^\s"',;<>]+))/gi;
    while ((m = secretAssignmentRegex.exec(text)) !== null) {
      const value = m[1] ?? m[2] ?? m[3];
      if (!value) continue;
      const end = m.index + m[0].length - (m[3] === undefined ? 1 : 0);
      candidates.push({ type: "SECRET", start: end - value.length, end, value });
    }

    // Header values can contain several credentials separated by spaces or semicolons.
    const credentialHeaderRegex = /(?:^[ \t]*|["'])(?:authorization|proxy-authorization|cookie|set-cookie|x-api-key)(?:["'][ \t]*:[ \t]*"((?:[^"\\\r\n]|\\[^\r\n])*)"|[ \t]*:[ \t]*([^\r\n]+))/gim;
    while ((m = credentialHeaderRegex.exec(text)) !== null) {
      const value = m[1] ?? m[2];
      if (!value) continue;
      const end = m.index + m[0].length - (m[1] === undefined ? 0 : 1);
      candidates.push({ type: "SECRET", start: end - value.length, end, value });
    }

    // HAR stores header names and values as sibling fields.
    const harCredentialRegex = /(\{\s*"name"\s*:\s*"(?:authorization|proxy-authorization|cookie|set-cookie|x-api-key)"\s*,\s*"value"\s*:\s*")((?:[^"\\\r\n]|\\[^\r\n])*)"\s*\}|(\{\s*"value"\s*:\s*")((?:[^"\\\r\n]|\\[^\r\n])*)"\s*,\s*"name"\s*:\s*"(?:authorization|proxy-authorization|cookie|set-cookie|x-api-key)"\s*\}/gi;
    while ((m = harCredentialRegex.exec(text)) !== null) {
      const prefix = m[1] ?? m[3];
      const value = m[2] ?? m[4];
      if (!value) continue;
      const start = m.index + prefix.length;
      candidates.push({ type: "SECRET", start, end: start + value.length, value });
    }

    // AWS Access Key ID
    const awsKeyRegex = /\b(AKIA|ABIA|ACCA|ASIA)[A-Z0-9]{16}\b/g;
    while ((m = awsKeyRegex.exec(text)) !== null) {
      candidates.push({
        type: "SECRET",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }

    // Modern Vendor API Keys (GitHub, OpenAI, GCP, Slack, Stripe)
    const vendorKeyRegex = /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{82}|sk-(?:proj-)?[A-Za-z0-9_-]{32,}|xox[baprs]-[0-9]{10,}-[0-9]{10,}-[A-Za-z0-9]{24,}|AIza[0-9A-Za-z_-]{35}|[rs]k_(?:test|live)_[0-9a-zA-Z]{24,})\b/g;
    while ((m = vendorKeyRegex.exec(text)) !== null) {
      candidates.push({
        type: "SECRET",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }
  }

  // 4. UUIDs / GUIDs
  if (maskUuids) {
    const uuidRegex = /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}\b/g;
    let m: RegExpExecArray | null;
    while ((m = uuidRegex.exec(text)) !== null) {
      candidates.push({
        type: "UUID",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }
  }

  // 5. Email Addresses
  if (maskEmails) {
    const emailRegex = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,63}\b/g;
    let m: RegExpExecArray | null;
    while ((m = emailRegex.exec(text)) !== null) {
      candidates.push({
        type: "EMAIL",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }
  }

  // 6. Financial Information (PAN / Credit Cards & SSN)
  if (maskFinancial) {
    // US Social Security Numbers
    const ssnRegex = /\b(?!000|666|9\d{2})\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g;
    let m: RegExpExecArray | null;
    while ((m = ssnRegex.exec(text)) !== null) {
      candidates.push({ type: "SSN", start: m.index, end: m.index + m[0].length, value: m[0] });
    }

    // Payment Card Numbers (PAN) using Luhn check
    // Look for 13 to 19 digits, possibly separated by space or dash. Use negative lookarounds.
    const panRegex = /(?<![\d-])((?:\d[ -]*){13,19})(?![\d-])/g;
    while ((m = panRegex.exec(text)) !== null) {
      const matchText = m[1];
      const digits = matchText.replace(/[^0-9]/g, "");
      if (digits.length >= 13 && digits.length <= 19) {
        let sum = 0;
        let isAlternate = false;
        // Correct Luhn implementation from right to left
        for (let i = digits.length - 1; i >= 0; i--) {
          let d = parseInt(digits[i], 10);
          if (isAlternate) {
            d *= 2;
            if (d > 9) d -= 9;
          }
          sum += d;
          isAlternate = !isAlternate;
        }
        if (sum % 10 === 0) {
          const trimmedMatch = matchText.replace(/^[ -]+|[ -]+$/g, "");
          const start = m.index + m[0].indexOf(trimmedMatch);
          const end = start + trimmedMatch.length;
          candidates.push({ type: "PAN", start, end, value: trimmedMatch });
        }
      }
    }
  }

  // 7. IPv4 and IPv6 Addresses
  if (maskIps) {
    // IPv4 with optional port
    const ipv4Regex = /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(?::[0-9]{1,5})?\b/g;
    let m: RegExpExecArray | null;
    while ((m = ipv4Regex.exec(text)) !== null) {
      candidates.push({
        type: "IP",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }

    // Match a whole address before validating its group count.
    const ipv6Regex = /(?<![\w:])(?:[0-9a-f]{0,4}:){2,}[0-9a-f]{0,4}(?:\d?\.\d{1,3}\.\d{1,3}\.\d{1,3})?(?![\w:])/gi;
    const zone = /%[a-z0-9_~-]+/iy;
    const port = /:\d{1,5}(?!\d)/y;
    while ((m = ipv6Regex.exec(text)) !== null) {
      const value = m[0];
      if (value.includes(":::") || /^:[^:]|[^:]:$/.test(value)) continue;
      const groups = value.replace(/(?:\d{1,3}\.){3}\d{1,3}$/, "0:0").split("::");
      const count = groups.flatMap((part) => part.split(":").filter(Boolean)).length;
      if (groups.length === 2 ? count >= 8 : groups.length !== 1 || count !== 8) continue;
      let start = m.index;
      let end = m.index + value.length;
      zone.lastIndex = end;
      end += zone.exec(text)?.[0].length ?? 0;
      if (text[start - 1] === "[" && text[end] === "]") {
        start--;
        end++;
        port.lastIndex = end;
        end += port.exec(text)?.[0].length ?? 0;
      }
      candidates.push({ type: "IP", start, end, value: text.slice(start, end) });
    }
  }

  // 7. MAC Addresses
  if (maskMacs) {
    const macRegex = /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g;
    let m: RegExpExecArray | null;
    while ((m = macRegex.exec(text)) !== null) {
      candidates.push({
        type: "MAC",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }
  }

  // 8. Usernames from paths and common log formats
  if (maskUsers) {
    const pathUserRegex = /(?:\/home\/|\/Users\/)([a-zA-Z0-9._-]+)(?=\/|$)/g;
    let m: RegExpExecArray | null;
    while ((m = pathUserRegex.exec(text)) !== null) {
      if (m[1]) {
        const val = m[1];
        const valStart = m.index + m[0].lastIndexOf(val);
        candidates.push({
          type: "USER",
          start: valStart,
          end: valStart + val.length,
          value: val,
        });
      }
    }

    const winUserRegex = /(?:[A-Za-z]:\\Users\\)([a-zA-Z0-9._-]+)(?=\\|\/|$)/g;
    while ((m = winUserRegex.exec(text)) !== null) {
      if (m[1]) {
        const val = m[1];
        const valStart = m.index + m[0].lastIndexOf(val);
        candidates.push({
          type: "USER",
          start: valStart,
          end: valStart + val.length,
          value: val,
        });
      }
    }

    const userLogRegex = /\b(?:user(?:name)?|login)["']?[^\S\r\n]*[:=][^\S\r\n]*(?:"((?:[^"\\\r\n]|\\[^\r\n])*)"|'((?:[^'\\\r\n]|\\[^\r\n])*)'|([\p{L}\p{N}._@\\-]+))/giu;
    while ((m = userLogRegex.exec(text)) !== null) {
      let value = m[1] ?? m[2] ?? m[3];
      if (!value) continue;
      if (m[3] !== undefined) {
        value = value.replace(/[.,:;]+$/, "");
      }
      if (!value) continue;
      const end = m.index + m[0].length - (m[3] === undefined ? 1 : (m[3].length - value.length));
      candidates.push({ type: "USER", start: end - value.length, end, value });
    }

    // Match @username mentions, avoiding email domains
    const mentionRegex = /(?:^|[\s(,>])@([A-Za-z0-9_-]+)\b/g;
    while ((m = mentionRegex.exec(text)) !== null) {
      // m[1] contains just the username, without the '@'
      if (m[1]) {
        const start = m.index + m[0].lastIndexOf(m[1]);
        candidates.push({
          type: "USER",
          start,
          end: start + m[1].length,
          value: m[1],
        });
      }
    }
  }

  // 9. Hostnames & FQDNs
  if (maskHostnames) {
    const hostRegex = /(?<![A-Za-z0-9.-])(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+(?:internal|corp|local|lan|net|com|org|io|cloud|priv|cluster\.local)\b/gi;
    let m: RegExpExecArray | null;
    while ((m = hostRegex.exec(text)) !== null) {
      const hostname = m[0].toLowerCase();
      if (!IGNORED_HOSTNAMES.has(hostname) && !hostname.endsWith(".example.com")) {
        candidates.push({
          type: "HOST",
          start: m.index,
          end: m.index + m[0].length,
          value: m[0],
        });
      }
    }
  }

  // Sort candidates by start ascending, then length descending
  candidates.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return b.end - b.start - (a.end - a.start);
  });

  // Cover partial overlaps so neither match can leave sensitive text exposed.
  const resolvedCandidates: CandidateMatch[] = [];
  for (const candidate of candidates) {
    const previous = resolvedCandidates.at(-1);
    if (!previous || candidate.start >= previous.end) {
      resolvedCandidates.push(candidate);
    } else if (candidate.end > previous.end) {
      previous.end = candidate.end;
      previous.value = text.slice(previous.start, previous.end);
      previous.preferredReplacement = undefined;
    }
  }

  const result = assignTokens(text, resolvedCandidates, true, formatMode, hardRedactSecrets);
  const expectedDeobfuscated = hardRedactSecrets
    ? result.matches.reduceRight(
        (acc, m) =>
          !result.mapping[m.token]
            ? acc.slice(0, m.start) + m.token + acc.slice(m.end)
            : acc,
        text
      )
    : text;

  if (
    result.matches.some((match, index) => match.token === resolvedCandidates[index].preferredReplacement) &&
    deobfuscateText(result.obfuscatedText, result.mapping) !== expectedDeobfuscated
  ) {
    // An override can be formed by adjacent replacements and ordinary text.
    return assignTokens(text, resolvedCandidates, false, formatMode, hardRedactSecrets);
  }
  return result;
}

function assignTokens(
  text: string,
  candidates: CandidateMatch[],
  useOverrides: boolean,
  formatMode: ObfuscationFormatMode = "tokens",
  hardRedactSecrets = false
): ObfuscationResult {
  const typeCounters: Record<string, number> = {};
  const valueToToken = new Map<string, string>();
  const mapping: Record<string, string> = Object.create(null);
  const reverseMapping: Record<string, string> = Object.create(null);
  const stats: Record<string, number> = {};
  const originalTokens = new Set(text.match(/\[[A-Z_]+_\d+\]/g));
  const preferredTokens = new Set(useOverrides ? candidates.map((match) => match.preferredReplacement) : []);

  const matches: EntityMatch[] = [];

  for (const cand of candidates) {
    const normalizedKey = `${cand.type}:${cand.value}`;
    let token = valueToToken.get(normalizedKey);

    if (!token) {
      let isReversible = true;

      const isSecretType =
        cand.type === "SECRET" ||
        cand.type === "PRIVATE_KEY" ||
        cand.type === "SECRET_URL" ||
        cand.type === "DB_URL" ||
        cand.type === "PAN" ||
        cand.type === "SSN";

      if (hardRedactSecrets && isSecretType) {
        const allocated = allocateFormatPreservingToken(cand.type, 1, cand.value, true);
        token = allocated.token;
        isReversible = false;
      } else if (
        useOverrides &&
        cand.preferredReplacement &&
        !Object.hasOwn(mapping, cand.preferredReplacement) &&
        !text.includes(cand.preferredReplacement)
      ) {
        token = cand.preferredReplacement;
      } else if (formatMode === "format-preserving") {
        const count = (typeCounters[cand.type] || 0) + 1;
        typeCounters[cand.type] = count;
        const allocated = allocateFormatPreservingToken(cand.type, count, cand.value, hardRedactSecrets);
        token = allocated.token;
        isReversible = allocated.reversible;
      } else {
        let count = typeCounters[cand.type] || 0;
        do {
          token = `[${cand.type}_${++count}]`;
        } while (originalTokens.has(token) || preferredTokens.has(token));
        typeCounters[cand.type] = count;
      }

      valueToToken.set(normalizedKey, token);
      if (isReversible) {
        mapping[token] = cand.value;
        reverseMapping[cand.value] = token;
      }
    }

    stats[cand.type] = (stats[cand.type] || 0) + 1;

    matches.push({
      type: cand.type,
      original: cand.value,
      token,
      start: cand.start,
      end: cand.end,
    });
  }

  // Construct obfuscated text
  let resultText = "";
  let currentIdx = 0;

  for (const match of matches) {
    resultText += text.slice(currentIdx, match.start);
    resultText += match.token;
    currentIdx = match.end;
  }
  resultText += text.slice(currentIdx);

  return {
    originalText: text,
    obfuscatedText: resultText,
    mapping,
    reverseMapping,
    matches,
    stats,
  };
}

export function isTokenMapping(value: unknown): value is Record<string, string> {
  return typeof value === "object" && value !== null && !Array.isArray(value) &&
    Object.entries(value).every(([token, entry]) => token !== "" && typeof entry === "string");
}

/**
 * Reverse De-obfuscation
 * Given obfuscated text and a token-to-original mapping dictionary,
 * restore the original values.
 */
export function deobfuscateText(
  obfuscatedText: string,
  mapping: Record<string, string>,
  maxOutputLength = Infinity,
): string {
  if (!obfuscatedText || !mapping) return obfuscatedText;

  interface TokenNode {
    children?: Map<string, TokenNode>;
    replacement?: string;
  }

  const root: TokenNode = {};
  for (const [token, replacement] of Object.entries(mapping)) {
    if (!token) continue;
    let node = root;
    for (let index = 0; index < token.length; index++) {
      const char = token[index];
      const children = node.children ??= new Map();
      let child = children.get(char);
      if (!child) {
        child = {};
        children.set(char, child);
      }
      node = child;
    }
    node.replacement = replacement;
  }

  if (!root.children) {
    if (obfuscatedText.length > maxOutputLength) throw new RangeError("Restored text is too large");
    return obfuscatedText;
  }
  const parts: string[] = [];
  let outputLength = 0;
  let unchangedStart = 0;
  let index = 0;
  while (index < obfuscatedText.length) {
    let node = root.children.get(obfuscatedText[index]);
    let cursor = index + 1;
    let matchEnd = index;
    let replacement: string | undefined;
    while (node) {
      if (node.replacement !== undefined) {
        matchEnd = cursor;
        replacement = node.replacement;
      }
      node = node.children?.get(obfuscatedText[cursor++]);
    }
    if (replacement === undefined) {
      index++;
    } else {
      outputLength += index - unchangedStart + replacement.length;
      if (outputLength > maxOutputLength) throw new RangeError("Restored text is too large");
      parts.push(obfuscatedText.slice(unchangedStart, index), replacement);
      index = matchEnd;
      unchangedStart = matchEnd;
    }
  }

  if (outputLength + obfuscatedText.length - unchangedStart > maxOutputLength) {
    throw new RangeError("Restored text is too large");
  }
  parts.push(obfuscatedText.slice(unchangedStart));
  return parts.join("");
}
