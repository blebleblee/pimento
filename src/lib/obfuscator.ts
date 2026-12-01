export interface ObfuscationRuleConfig {
  maskIps?: boolean;
  maskEmails?: boolean;
  maskHostnames?: boolean;
  maskUsers?: boolean;
  maskSecrets?: boolean;
  maskDbUrls?: boolean;
  maskUuids?: boolean;
  maskMacs?: boolean;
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
      const regex = new RegExp(`\\b${escaped}\\b`, "gi");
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

    // HTTP(S) with embedded basic-auth user:pass@host
    const httpAuthRegex = /\bhttps?:\/\/[a-zA-Z0-9_\-.~%]+:[a-zA-Z0-9_\-.~%!@#$%^&*+=]+@[a-zA-Z0-9.\-]+(?::\d+)?(?:[^\s"'`<>]*)?/gi;
    while ((m = httpAuthRegex.exec(text)) !== null) {
      candidates.push({
        type: "SECRET_URL",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }
  }

  // 3. Private Keys and Certificates
  if (maskSecrets) {
    const pemRegex = /-----BEGIN [A-Z0-9_-]+ KEY-----[A-Za-z0-9+/=\s\r\n]+?-----END [A-Z0-9_-]+ KEY-----/g;
    let m: RegExpExecArray | null;
    while ((m = pemRegex.exec(text)) !== null) {
      candidates.push({
        type: "PRIVATE_KEY",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }

    // JWT Tokens
    const jwtRegex = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;
    while ((m = jwtRegex.exec(text)) !== null) {
      candidates.push({
        type: "SECRET",
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }

    // Secret assignments
    const secretAssignmentRegex = /(?:api[_-]?key|client[_-]?secret|auth[_-]?token|bearer|password|passwd|secret)\s*[:=]\s*["']?([A-Za-z0-9_\-.~!@#$%^&*+/=]{8,})["']?/gi;
    while ((m = secretAssignmentRegex.exec(text)) !== null) {
      if (m[1]) {
        const val = m[1];
        const valStart = m.index + m[0].indexOf(val);
        candidates.push({
          type: "SECRET",
          start: valStart,
          end: valStart + val.length,
          value: val,
        });
      }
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
  }

  // 4. UUIDs / GUIDs
  if (maskUuids) {
    const uuidRegex = /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}\b/g;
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
    const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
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

  // 6. IPv4 and IPv6 Addresses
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

    // IPv6
    const ipv6Regex = /\b(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}\b|\b(?:[0-9a-fA-F]{1,4}:){1,7}:|\b::(?:[0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4}\b/g;
    while ((m = ipv6Regex.exec(text)) !== null) {
      if (m[0].length >= 3 && m[0].includes(":")) {
        candidates.push({
          type: "IP",
          start: m.index,
          end: m.index + m[0].length,
          value: m[0],
        });
      }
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
      if (m[1] && m[1] !== "node" && m[1] !== "runner") {
        const val = m[1];
        const valStart = m.index + m[0].indexOf(val);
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
        const valStart = m.index + m[0].indexOf(val);
        candidates.push({
          type: "USER",
          start: valStart,
          end: valStart + val.length,
          value: val,
        });
      }
    }

    const userLogRegex = /\b(?:user(?:name)?|login)\s*[:=]\s*["']?([a-zA-Z0-9._-]+)["']?/gi;
    while ((m = userLogRegex.exec(text)) !== null) {
      if (m[1]) {
        const val = m[1];
        const valStart = m.index + m[0].indexOf(val);
        candidates.push({
          type: "USER",
          start: valStart,
          end: valStart + val.length,
          value: val,
        });
      }
    }
  }

  // 9. Hostnames & FQDNs
  if (maskHostnames) {
    const hostRegex = /\b(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+(?:internal|corp|local|lan|net|com|org|io|cloud|priv|cluster\.local)\b/gi;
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

  // Filter overlapping candidates (greedy approach: keep non-overlapping earlier / longer)
  const resolvedCandidates: CandidateMatch[] = [];
  let lastEnd = 0;
  for (const cand of candidates) {
    if (cand.start >= lastEnd) {
      resolvedCandidates.push(cand);
      lastEnd = cand.end;
    }
  }

  // Assign consistent pseudonym tokens
  const typeCounters: Record<string, number> = {};
  const valueToToken = new Map<string, string>();
  const mapping: Record<string, string> = {};
  const reverseMapping: Record<string, string> = {};
  const stats: Record<string, number> = {};

  const matches: EntityMatch[] = [];

  for (const cand of resolvedCandidates) {
    const normalizedKey = `${cand.type}:${cand.value.toLowerCase()}`;
    let token = valueToToken.get(normalizedKey);

    if (!token) {
      if (cand.preferredReplacement) {
        token = cand.preferredReplacement;
      } else {
        const count = (typeCounters[cand.type] || 0) + 1;
        typeCounters[cand.type] = count;
        token = `[${cand.type}_${count}]`;
      }
      valueToToken.set(normalizedKey, token);
      mapping[token] = cand.value;
      reverseMapping[cand.value] = token;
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

/**
 * Reverse De-obfuscation
 * Given obfuscated text and a token-to-original mapping dictionary,
 * restore the original values.
 */
export function deobfuscateText(
  obfuscatedText: string,
  mapping: Record<string, string>
): string {
  if (!obfuscatedText || !mapping || Object.keys(mapping).length === 0) {
    return obfuscatedText;
  }

  let result = obfuscatedText;
  const tokens = Object.keys(mapping).sort((a, b) => b.length - a.length);

  for (const token of tokens) {
    const original = mapping[token];
    if (original !== undefined) {
      result = result.split(token).join(original);
    }
  }

  return result;
}
