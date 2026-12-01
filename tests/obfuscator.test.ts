import test from "node:test";
import assert from "node:assert/strict";
import { obfuscateText, deobfuscateText } from "../src/lib/obfuscator.ts";

test("obfuscates IPv4 addresses consistently", () => {
  const input = "Connecting to 192.168.1.50:8080 then forwarding to 192.168.1.50:8080 and 10.0.0.1";
  const result = obfuscateText(input);

  assert.ok(result.obfuscatedText.includes("[IP_1]"));
  assert.ok(result.obfuscatedText.includes("[IP_2]"));
  assert.equal(
    result.obfuscatedText,
    "Connecting to [IP_1] then forwarding to [IP_1] and [IP_2]"
  );

  assert.equal(result.mapping["[IP_1]"], "192.168.1.50:8080");
  assert.equal(result.mapping["[IP_2]"], "10.0.0.1");

  const restored = deobfuscateText(result.obfuscatedText, result.mapping);
  assert.equal(restored, input);
});

test("obfuscates IPv6 and MAC addresses", () => {
  const input = "Interface eth0 with MAC 00:1A:2B:3C:4D:5E and IPv6 2001:0db8:85a3:0000:0000:8a2e:0370:7334 is active";
  const result = obfuscateText(input);

  assert.ok(result.obfuscatedText.includes("[MAC_1]"));
  assert.ok(result.obfuscatedText.includes("[IP_1]"));
  assert.equal(result.mapping["[MAC_1]"], "00:1A:2B:3C:4D:5E");
  assert.equal(result.mapping["[IP_1]"], "2001:0db8:85a3:0000:0000:8a2e:0370:7334");

  const restored = deobfuscateText(result.obfuscatedText, result.mapping);
  assert.equal(restored, input);
});

test("obfuscates database URLs and credentials", () => {
  const input = "Connect failed to postgres://admin:secretPass123@prod-db.internal:5432/production_db";
  const result = obfuscateText(input);

  assert.ok(result.obfuscatedText.includes("[DB_URL_1]"));
  assert.equal(
    result.obfuscatedText,
    "Connect failed to [DB_URL_1]"
  );

  const restored = deobfuscateText(result.obfuscatedText, result.mapping);
  assert.equal(restored, input);
});

test("obfuscates UUIDs consistently", () => {
  const input = "Transaction 550e8400-e29b-41d4-a716-446655440000 completed successfully";
  const result = obfuscateText(input);

  assert.ok(result.obfuscatedText.includes("[UUID_1]"));
  assert.equal(
    result.obfuscatedText,
    "Transaction [UUID_1] completed successfully"
  );

  const restored = deobfuscateText(result.obfuscatedText, result.mapping);
  assert.equal(restored, input);
});

test("obfuscates emails and hostnames", () => {
  const input = "Alert from admin@internal-corp.net regarding srv-prod-01.internal";
  const result = obfuscateText(input);

  assert.ok(result.obfuscatedText.includes("[EMAIL_1]"));
  assert.ok(result.obfuscatedText.includes("[HOST_1]"));
  assert.equal(
    result.obfuscatedText,
    "Alert from [EMAIL_1] regarding [HOST_1]"
  );

  const restored = deobfuscateText(result.obfuscatedText, result.mapping);
  assert.equal(restored, input);
});

test("obfuscates user paths and secrets", () => {
  const input = "File loaded at /home/johndoe/secrets.txt with api_key: 'superSecretToken123456'";
  const result = obfuscateText(input);

  assert.ok(result.obfuscatedText.includes("/home/[USER_1]/secrets.txt"));
  assert.ok(result.obfuscatedText.includes("[SECRET_1]"));

  const restored = deobfuscateText(result.obfuscatedText, result.mapping);
  assert.equal(restored, input);
});

test("supports custom terms and custom replacement overrides", () => {
  const input = "Report for ACME Corp regarding CustomerAlpha server status.";
  const result = obfuscateText(input, {
    customTerms: [
      { term: "ACME Corp", replacement: "[CLIENT_NAME]" },
      { term: "CustomerAlpha" },
    ],
  });

  assert.ok(result.obfuscatedText.includes("[CLIENT_NAME]"));
  assert.ok(result.obfuscatedText.includes("[CUSTOM_1]"));
  assert.equal(
    result.obfuscatedText,
    "Report for [CLIENT_NAME] regarding [CUSTOM_1] server status."
  );

  const restored = deobfuscateText(result.obfuscatedText, result.mapping);
  assert.equal(restored, input);
});

test("handles more than 10 tokens without replacement collision during de-obfuscation", () => {
  const ips = Array.from({ length: 12 }, (_, i) => `10.0.0.${i + 1}`);
  const input = ips.join(" -> ");
  const result = obfuscateText(input);

  assert.ok(result.obfuscatedText.includes("[IP_10]"));
  assert.ok(result.obfuscatedText.includes("[IP_1]"));

  const restored = deobfuscateText(result.obfuscatedText, result.mapping);
  assert.equal(restored, input);
});

test("handles empty and plain strings gracefully", () => {
  assert.equal(obfuscateText("").obfuscatedText, "");
  const plain = "Just normal harmless log message without sensitive data.";
  assert.equal(obfuscateText(plain).obfuscatedText, plain);
});
