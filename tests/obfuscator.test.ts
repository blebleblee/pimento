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

test("obfuscates modern vendor API keys and service tokens", () => {
  const input = "GitHub ghp_123456789012345678901234567890123456 and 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 Slack xo" + "xb-123456789012-1234567890123-123456789012345678901234 OpenAI sk-proj-12345678901234567890123456789012 Stripe rk_" + "live_1234567890abcdefghijklmn GCP AIzaSyB-1234567890abcdefghijklmnopqrstu";
  const result = obfuscateText(input);

  assert.equal(result.obfuscatedText, "GitHub [SECRET_1] and [SECRET_2] Slack [SECRET_3] OpenAI [SECRET_4] Stripe [SECRET_5] GCP [SECRET_6]");
  assert.equal(deobfuscateText(result.obfuscatedText, result.mapping), input);
});

test("obfuscates financial information: SSNs and PANs with Luhn check", () => {
  // 123-45-6789 is a valid format SSN. 4532015112830366 is Luhn valid.
  const input = "User SSN is 123-45-6789 and credit card is 4532015112830366. Fake card 4532015112830365 is skipped.";
  const result = obfuscateText(input);

  assert.equal(result.obfuscatedText, "User SSN is [SSN_1] and credit card is [PAN_1]. Fake card 4532015112830365 is skipped.");
  assert.equal(deobfuscateText(result.obfuscatedText, result.mapping), input);
});

test("obfuscates @username mentions while avoiding emails", () => {
  const input = "Message from @johndoe: notify @jane_doe and admin@example.com but not @twitter";
  const result = obfuscateText(input);

  assert.equal(result.obfuscatedText, "Message from @[USER_1]: notify @[USER_2] and [EMAIL_1] but not @[USER_3]");
  assert.equal(deobfuscateText(result.obfuscatedText, result.mapping), input);
});

test("covers entire credentials even when a custom term overlaps", () => {
  const input = '{"password":"prefix ACME suffix", "api_key":"x"} Authorization: Bearer short';
  const result = obfuscateText(input, { customTerms: [{ term: "ACME" }] });

  assert.equal(result.obfuscatedText, '{"password":"[SECRET_1]", "api_key":"[SECRET_2]"} Authorization: Bearer [SECRET_3]');
  assert.equal(deobfuscateText(result.obfuscatedText, result.mapping), input);

  const partial = obfuscateText("ACME admin@example.com", { customTerms: [{ term: "ACME admin" }] });
  assert.equal(partial.obfuscatedText, "[CUSTOM_1]");
  assert.equal(deobfuscateText(partial.obfuscatedText, partial.mapping), "ACME admin@example.com");
});

test("restores compressed addresses, case-sensitive values and colliding custom replacements", () => {
  const input = "[IP_1] 2001:db8::1 ::1 ::ffff:192.0.2.1 password=abc password=Abc (ACME) OTHER";
  const result = obfuscateText(input, {
    customTerms: [
      { term: "(ACME)", replacement: "[SECRET_1]" },
      { term: "OTHER", replacement: "[SECRET_1]" },
    ],
  });

  assert.equal(result.obfuscatedText, "[IP_1] [IP_2] [IP_3] [IP_4] password=[SECRET_2] password=[SECRET_3] [SECRET_1] [CUSTOM_1]");
  assert.equal(deobfuscateText(result.obfuscatedText, result.mapping), input);
});

test("restores tokens in one pass and treats special object keys as text", () => {
  const mapping = JSON.parse('{"[LONG_TOKEN]":"[Y]","[Y]":"actual","__proto__":"literal","":"ignored"}');
  assert.equal(deobfuscateText("[LONG_TOKEN] [Y] __proto__", mapping), "[Y] actual literal");
});

test("masks HTTP credentials, structured tokens and quoted usernames without losing delimiters", () => {
  const input = [
    "Authorization: Basic dGVzdDp0ZXN0",
    "Cookie: sid=abc; theme=dark",
    '{"Set-Cookie":"sid=xyz; Secure","refresh_token":"a-b","username":"Jane Doe"}',
    "https://service:pass:word@[2001:db8::1]/path",
  ].join("\n");
  const result = obfuscateText(input);

  assert.equal(result.obfuscatedText, [
    "Authorization: [SECRET_1]",
    "Cookie: [SECRET_2]",
    '{"Set-Cookie":"[SECRET_3]","refresh_token":"[SECRET_4]","username":"[USER_1]"}',
    "[SECRET_URL_1]",
  ].join("\n"));
  assert.equal(deobfuscateText(result.obfuscatedText, result.mapping), input);
});

test("redacts a private key with encrypted PEM headers and preserves adjacent output", () => {
  const input = "-----BEGIN RSA PRIVATE KEY-----\nProc-Type: 4,ENCRYPTED\nDEK-Info: AES-256-CBC,0123\n\nZmFrZQ==\n-----END RSA PRIVATE KEY-----\nnext line";
  const result = obfuscateText(input);
  assert.equal(result.obfuscatedText, "[PRIVATE_KEY_1]\nnext line");
  assert.equal(deobfuscateText(result.obfuscatedText, result.mapping), input);
});

test("masks HAR credential headers regardless of property order", () => {
  const input = '{"headers":[{"name":"X-API-Key","value":"abc"},{"value":"user=Jane; sid=123","name":"Cookie"},{"name":"Accept","value":"text/plain"}]}';
  const result = obfuscateText(input);
  assert.equal(result.obfuscatedText, '{"headers":[{"name":"X-API-Key","value":"[SECRET_1]"},{"value":"[SECRET_2]","name":"Cookie"},{"name":"Accept","value":"text/plain"}]}');
  assert.equal(deobfuscateText(result.obfuscatedText, result.mapping), input);
});

test("uses unambiguous tokens when custom replacements combine into another token", () => {
  const input = "Alpha-Beta Gamma";
  const result = obfuscateText(input, {
    customTerms: [
      { term: "Alpha", replacement: "x" },
      { term: "Beta", replacement: "y" },
      { term: "Gamma", replacement: "x-y" },
    ],
  });
  assert.equal(result.obfuscatedText, "[CUSTOM_1]-[CUSTOM_2] [CUSTOM_3]");
  assert.equal(deobfuscateText(result.obfuscatedText, result.mapping), input);
});

test("restores large dictionaries with longest literal matches and empty values", () => {
  const mapping = Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`[VALUE_${i}]`, `value ${i}`]));
  Object.assign(mapping, { "[VALUE_20]suffix": "", "☀️": "sun", "☀": "short" });
  assert.equal(deobfuscateText("[VALUE_20]suffix[VALUE_19999] ☀️", mapping), "value 19999 sun");
});

test("enforces a restoration budget before expanding repeated tokens", () => {
  const mapping = { "[X]": "123456789" };
  assert.equal(deobfuscateText("a[X]b", mapping, 11), "a123456789b");
  assert.throws(() => deobfuscateText("[X][X]", mapping, 10), RangeError);
  assert.throws(() => deobfuscateText("[X]tail", mapping, 10), RangeError);
});

test("masks small JWT payloads, current UUID versions and private keys truncated at EOF", () => {
  const token = "eyJhbGciOiJIUzI1NiJ9.e30.test-_";
  const uuid = "019301c3-14ca-7ce1-81b0-a634707a45aa";
  const key = "-----BEGIN OPENSSH PRIVATE KEY-----\nZmFrZQ==";
  const input = token + "\n" + uuid + "\n" + key;
  const result = obfuscateText(input);
  assert.equal(result.obfuscatedText, "[SECRET_1]\n[UUID_1]\n[PRIVATE_KEY_1]");
  assert.equal(deobfuscateText(result.obfuscatedText, result.mapping), input);
});

test("masks complete encrypted tokens and IPv6 endpoints including zone and port", () => {
  const input = "eyJhbGciOiJkaXIifQ..iv.ciphertext.tag-_ connected to [fe80::1%en0]:8080 and [::1]:443";
  const result = obfuscateText(input);
  assert.equal(result.obfuscatedText, "[SECRET_1] connected to [IP_1] and [IP_2]");
  assert.equal(deobfuscateText(result.obfuscatedText, result.mapping), input);
});

test("supports format-preserving bidirectional pseudonymization (FPE mode)", () => {
  const input = "Connection from 10.20.30.40 to app07edge01.corp.example.net (00:1A:2B:3C:4D:5E) by user=johndoe.";
  const result = obfuscateText(input, { formatMode: "format-preserving" });

  // Format is preserved: valid RFC 5737 IP, valid cluster hostname, valid local MAC, operator username
  assert.equal(
    result.obfuscatedText,
    "Connection from 192.0.2.1 to edge-01.cluster.internal (02:00:00:00:00:01) by user=operator-01."
  );

  // Verifies bidirectional restoration
  const restored = deobfuscateText(result.obfuscatedText, result.mapping);
  assert.equal(restored, input);
});

test("permanently redacts secrets when hardRedactSecrets is enabled", () => {
  const input = "password=SuperSecretPassword123 Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.e30.test-_";
  const result = obfuscateText(input, { hardRedactSecrets: true });

  assert.equal(result.obfuscatedText, "password=<REDACTED_SECRET> Authorization: Bearer <REDACTED_SECRET>");

  // True data minimization: secrets are NOT included in dictionary
  assert.equal(Object.keys(result.mapping).length, 0);

  // Cannot be restored
  const restored = deobfuscateText(result.obfuscatedText, result.mapping);
  assert.equal(restored, result.obfuscatedText);
});

test("preserves custom term replacement overrides even when hardRedactSecrets is enabled", () => {
  const input = "Customer AcmeCorp logged in with password=SecretKey123";
  const result = obfuscateText(input, {
    hardRedactSecrets: true,
    customTerms: [{ term: "AcmeCorp", replacement: "[CLIENT_ACME]" }],
  });

  // Custom term override is NOT dropped, while password is hard-redacted
  assert.equal(result.obfuscatedText, "Customer [CLIENT_ACME] logged in with password=<REDACTED_SECRET>");
  assert.equal(result.mapping["[CLIENT_ACME]"], "AcmeCorp");
  assert.equal(Object.keys(result.mapping).length, 1);
});
