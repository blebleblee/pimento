import test from "node:test";
import assert from "node:assert/strict";
import {
  allocateRfc5737Ipv4,
  allocateRfc3849Ipv6,
  allocateLocalMac,
  allocateClusterHostname,
  allocateOperatorUsername,
  allocateDocumentationEmail,
  allocateDocumentationUuid,
  allocateLuhnPan,
  allocateFormatPreservingToken,
} from "../src/lib/fpe.ts";

test("allocates IPv4 into RFC 5737 documentation ranges preserving ports and brackets", () => {
  assert.equal(allocateRfc5737Ipv4(1, "10.0.0.1"), "192.0.2.1");
  assert.equal(allocateRfc5737Ipv4(254, "10.0.0.254"), "192.0.2.254");
  assert.equal(allocateRfc5737Ipv4(255, "10.1.0.1"), "198.51.100.1");
  assert.equal(allocateRfc5737Ipv4(509, "10.2.0.1"), "203.0.113.1");
  assert.equal(allocateRfc5737Ipv4(2, "10.0.0.2:8080"), "192.0.2.2:8080");
  assert.equal(allocateRfc5737Ipv4(3, "[10.0.0.3]:443"), "[192.0.2.3]:443");
});

test("allocates IPv6 into RFC 3849 2001:db8:: prefix preserving zone identifiers and ports", () => {
  assert.equal(allocateRfc3849Ipv6(1, "fe80::1"), "2001:db8::1");
  assert.equal(allocateRfc3849Ipv6(16, "[fe80::10]:8080"), "[2001:db8::10]:8080");
  assert.equal(allocateRfc3849Ipv6(2, "fe80::1%en0"), "2001:db8::2%en0");
  assert.equal(allocateRfc3849Ipv6(3, "[fe80::1%eth0]:8080"), "[2001:db8::3%eth0]:8080");
});

test("allocates IEEE 802 Locally Administered unicast MACs preserving delimiters", () => {
  assert.equal(allocateLocalMac(1, "00:1A:2B:3C:4D:5E"), "02:00:00:00:00:01");
  assert.equal(allocateLocalMac(258, "00-1A-2B-3C-4D-5E"), "02-00-00-00-01-02");
});

test("allocates cluster.internal enterprise hostnames based on role", () => {
  assert.equal(allocateClusterHostname(1, "app07edge01.corp.example.net"), "edge-01.cluster.internal");
  assert.equal(allocateClusterHostname(2, "db-prod-01.internal"), "db-02.cluster.internal");
  assert.equal(allocateClusterHostname(3, "worker-node-10"), "node-03.cluster.internal");
});

test("allocates operator usernames preserving mentions", () => {
  assert.equal(allocateOperatorUsername(1, "johndoe"), "operator-01");
  assert.equal(allocateOperatorUsername(2, "@janedoe"), "@operator-02");
});

test("allocates documentation emails and UUIDs", () => {
  assert.equal(allocateDocumentationEmail(1), "operator-01@example.com");
  assert.equal(allocateDocumentationUuid(1), "00000000-0000-4000-8000-000000000001");
});

test("handles true secrets scrubbing with irreversible tokens", () => {
  const secret = allocateFormatPreservingToken("SECRET", 1, "myPassword123", true);
  assert.equal(secret.token, "<REDACTED_SECRET>");
  assert.equal(secret.reversible, false);

  const key = allocateFormatPreservingToken("PRIVATE_KEY", 1, "-----BEGIN RSA PRIVATE KEY-----\nMIIE...", true);
  assert.ok(key.token.includes("<REDACTED_PRIVATE_KEY>"));
  assert.equal(key.reversible, false);

  const card = allocateFormatPreservingToken("PAN", 1, "4532015112830366", true);
  assert.equal(card.token, "<REDACTED_CARD>");
  assert.equal(card.reversible, false);

  const reversibleSecret = allocateFormatPreservingToken("SECRET", 1, "myPassword123", false);
  assert.equal(reversibleSecret.token, "[SECRET_1]");
  assert.equal(reversibleSecret.reversible, true);
});

test("allocates format-preserving 16-digit PANs that are mathematically valid Luhn numbers", () => {
  for (let i = 1; i <= 10; i++) {
    const card = allocateLuhnPan(i);
    const digits = card.replace(/-/g, "");
    assert.equal(digits.length, 16);

    let sum = 0;
    let isAlternate = false;
    for (let j = digits.length - 1; j >= 0; j--) {
      let d = parseInt(digits[j], 10);
      if (isAlternate) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      sum += d;
      isAlternate = !isAlternate;
    }
    assert.equal(sum % 10, 0, `Card ${card} failed Luhn validation`);
  }
});
