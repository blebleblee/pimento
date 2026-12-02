import assert from "node:assert/strict";

export async function checkHttp(origin, password) {
  let cookie;
  async function request(path, status, method = "GET", data, extraHeaders = {}) {
    const headers = { ...extraHeaders };
    if (cookie) headers.cookie = cookie;
    if (data !== undefined) headers["content-type"] = "application/json";
    const res = await fetch(origin + path, { method, headers, body: data === undefined ? undefined : JSON.stringify(data), redirect: "manual" });
    assert.equal(res.status, status, `${method} ${path}`);
    if (path.startsWith("/api/")) assert.equal(res.headers.get("cache-control"), "no-store");
    return res;
  }
  const redirect = await request("/", 307);
  assert.equal(new URL(redirect.headers.get("location"), origin).pathname, "/login");
  await request("/api/records", 401);
  await request("/api/terms", 401);
  await request("/api/obfuscate", 401, "POST", { text: "example" });
  await request("/api/auth/login", 403, "POST", { password }, { "sec-fetch-site": "cross-site" });
  await request("/api/auth/login", 400, "POST", []);
  await request("/api/auth/login", 413, "POST", { password: "a".repeat(9000) });
  const login = await request("/api/auth/login", 200, "POST", { password, rememberMe: false });
  const setCookie = login.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Secure/i);
  cookie = setCookie.split(";")[0];
  await request("/", 200);
  const legacy = await (await request("/api/records?id=legacy-record", 200)).json();
  assert.equal(legacy.record.originalText, "host 192.0.2.7");
  const restoredLegacy = await (await request("/api/deobfuscate", 200, "POST", {
    text: "host [IP_1]",
    recordId: "legacy-record",
  })).json();
  assert.equal(restoredLegacy.originalText, legacy.record.originalText);
  const legacyTerm = await (await request("/api/obfuscate", 200, "POST", {
    text: "Legacy Project",
    saveRecord: false,
  })).json();
  assert.equal(legacyTerm.result.obfuscatedText, "[LEGACY_PROJECT]");
  await request("/api/records?id=legacy-record", 200, "DELETE");
  await request("/api/terms?id=legacy-term", 200, "DELETE");

  await request("/api/records?offset=-1", 400);
  await request("/api/auth/login", 403, "POST", { password }, { "sec-fetch-site": "same-site" });
  await request("/api/records?limit=-1", 400);
  await request("/api/terms", 400, "POST", { term: "Example", replacement: false });
  const savedTerm = await (await request("/api/terms", 200, "POST", { term: "Example", replacement: "[ORG]" })).json();
  const newerTerm = await (await request("/api/terms", 200, "POST", { term: "EXAMPLE", replacement: "[NEWER]" })).json();
  const terms = await (await request("/api/terms?view=scrub", 200)).json();
  assert.deepEqual(terms.terms.map(term => term.replacement), ["[ORG]", "[NEWER]"]);
  await request("/api/obfuscate", 400, "POST", { text: "Example", config: null });
  const original = 'Example with password="short pass" from 2001:db8::1';
  const saved = await (await request("/api/obfuscate", 200, "POST", { text: original, saveRecord: true })).json();
  assert.equal(saved.result.obfuscatedText, '[ORG] with password="[SECRET_1]" from [IP_1]');
  const summary = await (await request("/api/records?view=summary&limit=1&offset=0", 200)).json();
  assert.equal(summary.totalCount, 1);
  assert.deepEqual(Object.keys(summary.records[0]).sort(), ["createdAt", "id", "stats", "title"]);
  assert.equal(summary.records[0].id, saved.recordId);
  const nextPage = await (await request("/api/records?view=summary&limit=1&offset=1", 200)).json();
  assert.deepEqual(nextPage.records, []);
  assert.equal(nextPage.totalCount, 1);
  const dictionary = await (await request("/api/records?view=mapping&id=" + saved.recordId, 200)).json();
  assert.deepEqual(Object.keys(dictionary.record), ["mapping"]);
  const detail = await (await request("/api/records?id=" + saved.recordId, 200)).json();
  assert.equal(detail.record.originalText, original);
  await request("/api/records?view=mapping&id=missing", 404);
  const restored = await (await request("/api/deobfuscate", 200, "POST", { text: saved.result.obfuscatedText, recordId: saved.recordId })).json();
  assert.equal(restored.originalText, original);
  await request("/api/deobfuscate", 400, "POST", { text: "Example", mapping: [] });
  await request("/api/deobfuscate", 413, "POST", { text: "[X]".repeat(12), mapping: { "[X]": "a".repeat(1024 * 1024) } });
  await request("/api/deobfuscate", 404, "POST", { text: "Example", recordId: "absent" });
  assert.equal((await (await request("/api/records?countOnly=true", 200)).json()).totalCount, 1);
  await request("/api/records?all=true", 403, "DELETE", undefined, { "sec-fetch-site": "cross-site" });
  assert.equal((await (await request("/api/records?all=true", 200, "DELETE")).json()).deleted, 1);
  assert.equal((await (await request("/api/records?countOnly=true", 200)).json()).totalCount, 0);
  await request("/api/terms?id=" + savedTerm.term.id, 200, "DELETE");
  await request("/api/terms?id=" + newerTerm.term.id, 200, "DELETE");
  assert.match((await request("/api/auth/logout", 200, "POST")).headers.get("set-cookie"), /Max-Age=0/);
  cookie = undefined;
  await request("/api/auth/logout", 200, "POST");
  console.log("HTTP and legacy SQLite upgrade checks passed");
}
