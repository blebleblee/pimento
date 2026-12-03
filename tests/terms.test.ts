import test from "node:test";
import assert from "node:assert/strict";
import { parseBulkTerms, exportTermsToJson } from "../src/lib/termsHelper.ts";

test("parses bulk terms from valid JSON array", () => {
  const json = JSON.stringify([
    { term: "Acme Corp", replacement: "[CLIENT_1]", category: "CLIENT" },
    { term: "Project Omega", replacement: "[PROJECT_SECRET]" },
  ]);

  const parsed = parseBulkTerms(json);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], {
    term: "Acme Corp",
    replacement: "[CLIENT_1]",
    category: "CLIENT",
  });
  assert.deepEqual(parsed[1], {
    term: "Project Omega",
    replacement: "[PROJECT_SECRET]",
    category: "CUSTOM",
  });
});

test("parses bulk terms from CSV and line-by-line inputs", () => {
  const csv = `
    # Header comment
    term, replacement, category
    "Alpha Beta", "[ALPHA]", CLIENT
    "Acme, Inc.", "[CLIENT_1]", CLIENT
    Gamma Delta
    Epsilon Zeta, [EPSILON]
  `;

  const parsed = parseBulkTerms(csv);
  assert.equal(parsed.length, 4);
  assert.deepEqual(parsed[0], {
    term: "Alpha Beta",
    replacement: "[ALPHA]",
    category: "CLIENT",
  });
  assert.deepEqual(parsed[1], {
    term: "Acme, Inc.",
    replacement: "[CLIENT_1]",
    category: "CLIENT",
  });
  assert.deepEqual(parsed[2], {
    term: "Gamma Delta",
    replacement: undefined,
    category: "CUSTOM",
  });
  assert.deepEqual(parsed[3], {
    term: "Epsilon Zeta",
    replacement: "[EPSILON]",
    category: "CUSTOM",
  });
});

test("returns empty list for empty or whitespace inputs", () => {
  assert.deepEqual(parseBulkTerms(""), []);
  assert.deepEqual(parseBulkTerms("   \n\n  "), []);
});

test("exports terms to valid JSON structure", () => {
  const terms = [
    { term: "Acme", replacement: "[ACME]", category: "CLIENT" },
    { term: "Internal", replacement: null, category: "INTERNAL" },
  ];

  const exported = exportTermsToJson(terms);
  const parsed = JSON.parse(exported);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].term, "Acme");
  assert.equal(parsed[1].replacement, null);
});
