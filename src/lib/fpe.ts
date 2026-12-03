/**
 * Format-Preserving Bidirectional Pseudonymization (FPE) and True Secrets Scrubbing
 *
 * Implements deterministic format-preserving allocation:
 * - IPv4: RFC 5737 documentation blocks (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24)
 * - IPv6: RFC 3849 documentation prefix (2001:db8::/32)
 * - MAC: IEEE 802 Locally Administered unicast addresses (02:00:00:00:XX:YY)
 * - Domains / Hostnames: Clean *.cluster.internal synthetic hostnames
 * - Usernames: operator-01, operator-02, etc.
 * - Emails: operator-01@example.com (RFC 2606 reserved domains)
 * - UUIDs: Deterministic RFC 4122 v4 UUIDs
 * - True Secrets Scrubbing: Permanent <REDACTED_*> masks omitted from dictionary
 */

export interface FpeAllocationResult {
  token: string;
  reversible: boolean;
}

/**
 * Reallocates an IPv4 address deterministically into RFC 5737 documentation blocks.
 * Preserves optional port and surrounding brackets if present.
 */
export function allocateRfc5737Ipv4(index: number, originalValue: string): string {
  const match = originalValue.match(/^(\[)?([^:\]]+)(\])?(?::(\d+))?$/);
  const port = match?.[4] ? `:${match[4]}` : "";
  const openBracket = match?.[1] || "";
  const closeBracket = match?.[3] || "";

  let ip = "";
  if (index <= 254) {
    ip = `192.0.2.${index}`;
  } else if (index <= 508) {
    ip = `198.51.100.${index - 254}`;
  } else {
    const net3Offset = ((index - 509) % 254) + 1;
    ip = `203.0.113.${net3Offset}`;
  }

  return `${openBracket}${ip}${closeBracket}${port}`;
}

/**
 * Reallocates an IPv6 address deterministically into RFC 3849 documentation prefix (2001:db8::/32).
 * Preserves optional zone identifiers, brackets, and ports.
 */
export function allocateRfc3849Ipv6(index: number, originalValue: string): string {
  const hasBrackets = originalValue.startsWith("[");
  const portMatch = originalValue.match(/\]:(\d+)$/);
  const port = portMatch ? `]:${portMatch[1]}` : hasBrackets ? "]" : "";
  const prefix = hasBrackets ? "[" : "";

  const zoneMatch = originalValue.match(/%[a-zA-Z0-9_~-]+/);
  const zone = zoneMatch ? zoneMatch[0] : "";

  const hexSuffix = index.toString(16);
  const baseIp = `2001:db8::${hexSuffix}${zone}`;

  return `${prefix}${baseIp}${port}`;
}

/**
 * Allocates a valid IEEE 802 Locally Administered unicast MAC address (02:00:00:00:XX:YY).
 * Preserves original delimiter style (colons vs hyphens).
 */
export function allocateLocalMac(index: number, originalValue: string): string {
  const useHyphen = originalValue.includes("-");
  const delimiter = useHyphen ? "-" : ":";

  const highByte = Math.floor(index / 256) % 256;
  const lowByte = index % 256;

  const hexHigh = highByte.toString(16).padStart(2, "0").toUpperCase();
  const hexLow = lowByte.toString(16).padStart(2, "0").toUpperCase();

  return ["02", "00", "00", "00", hexHigh, hexLow].join(delimiter);
}

/**
 * Allocates an enterprise hostname mapping to *.cluster.internal.
 */
export function allocateClusterHostname(index: number, originalValue: string): string {
  const padIndex = String(index).padStart(2, "0");
  const lower = originalValue.toLowerCase();

  let role = "node";
  if (/edge|gateway|ingress|router/i.test(lower)) role = "edge";
  else if (/db|database|postgres|mysql|redis|mongo/i.test(lower)) role = "db";
  else if (/api|app|web|svc|service/i.test(lower)) role = "svc";

  return `${role}-${padIndex}.cluster.internal`;
}

/**
 * Allocates an operator username (e.g. operator-01).
 */
export function allocateOperatorUsername(index: number, originalValue: string): string {
  const padIndex = String(index).padStart(2, "0");
  const isMention = originalValue.startsWith("@");
  const base = `operator-${padIndex}`;
  return isMention ? `@${base}` : base;
}

/**
 * Allocates an RFC 2606 reserved documentation email.
 */
export function allocateDocumentationEmail(index: number): string {
  const padIndex = String(index).padStart(2, "0");
  return `operator-${padIndex}@example.com`;
}

/**
 * Allocates an RFC 4122 v4 UUID in documentation namespace.
 */
export function allocateDocumentationUuid(index: number): string {
  const hex = String(index).padStart(12, "0");
  return `00000000-0000-4000-8000-${hex}`;
}

/**
 * Allocates a valid 16-digit test PAN with a mathematically correct Luhn check digit.
 * Uses an 11-digit sequential offset to provide 100 billion unique, collision-free numbers.
 */
export function allocateLuhnPan(index: number): string {
  const offset = String(index % 100_000_000_000).padStart(11, "0");
  const base = `4000${offset}`;
  let sum = 0;
  for (let i = 0; i < base.length; i++) {
    let digit = parseInt(base[base.length - 1 - i], 10);
    if (i % 2 === 0) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  const full = `${base}${checkDigit}`;
  return `${full.slice(0, 4)}-${full.slice(4, 8)}-${full.slice(8, 12)}-${full.slice(12, 16)}`;
}

/**
 * Main allocation dispatcher for format-preserving tokens or hard-redacted secrets.
 */
export function allocateFormatPreservingToken(
  type: string,
  index: number,
  originalValue: string,
  hardRedactSecrets = false
): FpeAllocationResult {
  // 1. True Secrets Scrubbing
  if (
    hardRedactSecrets &&
    (type === "SECRET" ||
      type === "PRIVATE_KEY" ||
      type === "SECRET_URL" ||
      type === "DB_URL" ||
      type === "PAN" ||
      type === "SSN")
  ) {
    if (type === "PRIVATE_KEY") {
      return {
        token: "-----BEGIN RSA PRIVATE KEY-----\n<REDACTED_PRIVATE_KEY>\n-----END RSA PRIVATE KEY-----",
        reversible: false,
      };
    }
    if (type === "PAN") return { token: "<REDACTED_CARD>", reversible: false };
    if (type === "SSN") return { token: "<REDACTED_SSN>", reversible: false };
    if (type === "SECRET_URL" || type === "DB_URL") {
      // Redact embedded authority credentials
      const sanitized = originalValue.replace(
        /((?:[a-zA-Z0-9+.-]+):\/\/[^\s:@/?#"'`<>]+:)[^\s@/?#"'`<>]*(@)/,
        "$1<REDACTED>$2"
      );
      return { token: sanitized, reversible: false };
    }
    return { token: "<REDACTED_SECRET>", reversible: false };
  }

  // 2. Format-Preserving Allocation
  switch (type) {
    case "IP": {
      const isIpv6 = originalValue.includes(":") && !/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(originalValue);
      const token = isIpv6
        ? allocateRfc3849Ipv6(index, originalValue)
        : allocateRfc5737Ipv4(index, originalValue);
      return { token, reversible: true };
    }

    case "MAC":
      return { token: allocateLocalMac(index, originalValue), reversible: true };

    case "HOST":
      return { token: allocateClusterHostname(index, originalValue), reversible: true };

    case "USER":
      return { token: allocateOperatorUsername(index, originalValue), reversible: true };

    case "EMAIL":
      return { token: allocateDocumentationEmail(index), reversible: true };

    case "UUID":
      return { token: allocateDocumentationUuid(index), reversible: true };

    case "PAN":
      return {
        token: allocateLuhnPan(index),
        reversible: true,
      };

    case "SSN":
      return {
        token: `000-00-${String(index % 10000).padStart(4, "0")}`,
        reversible: true,
      };

    case "PRIVATE_KEY":
      return {
        token: hardRedactSecrets
          ? "<REDACTED_PRIVATE_KEY>"
          : `[PRIVATE_KEY_${index}]`,
        reversible: !hardRedactSecrets,
      };

    case "SECRET":
    case "SECRET_URL":
    case "DB_URL":
    default:
      return {
        token: hardRedactSecrets ? "<REDACTED_SECRET>" : `[${type}_${index}]`,
        reversible: !hardRedactSecrets,
      };
  }
}
