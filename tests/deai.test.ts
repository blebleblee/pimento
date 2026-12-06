import test from "node:test";
import assert from "node:assert/strict";
import { cleanAiResponse } from "../src/lib/deai.ts";

test("strips AI preambles and postambles", () => {
  const input = `Certainly! Here is the analysis:

The issue is caused by a memory leak in the worker thread.

Hope this helps! Let me know if you need anything else!`;

  const cleaned = cleanAiResponse(input);
  assert.ok(!cleaned.includes("Certainly!"));
  assert.ok(!cleaned.includes("Hope this helps!"));
  assert.ok(cleaned.includes("The issue is caused by a memory leak"));
});

test("strips telltale AI typography like em-dashes, curly quotes, and ellipsis", () => {
  const input = `The root cause — as observed in the logs — was a “connection timeout”…`;
  const cleaned = cleanAiResponse(input);
  assert.ok(!cleaned.includes("—"));
  assert.ok(!cleaned.includes("“"));
  assert.ok(!cleaned.includes("”"));
  assert.ok(!cleaned.includes("…"));
  assert.ok(cleaned.includes(" - "));
  assert.ok(cleaned.includes('"connection timeout"'));
});

test("strips markdown bold, italics, backticks, and headers", () => {
  const input = `### Resolution Steps

**1. Restart the pod:**
You need to run \`kubectl rollout restart\` in order to apply the changes.

* Check if port **8080** is accessible.`;

  const cleaned = cleanAiResponse(input);
  assert.ok(!cleaned.includes("###"));
  assert.ok(!cleaned.includes("**"));
  assert.ok(!cleaned.includes("`"));
  assert.ok(cleaned.includes("resolution steps:"));
  assert.ok(cleaned.includes("1. Restart the pod:"));
  assert.ok(cleaned.includes("to apply the changes"));
  assert.ok(cleaned.includes("- Check if port 8080 is accessible."));
});

test("strips markdown tables and HTML breaks cleanly", () => {
  const input = `## Summary Table

| Header A | Header B |
| :--- | :--- |
| **Row 1** | Value 1<br>Subvalue |
| Row 2 | Value 2 |`;

  const cleaned = cleanAiResponse(input);
  assert.ok(!cleaned.includes(":---"));
  assert.ok(!cleaned.includes("<br>"));
  assert.ok(cleaned.includes("Header A | Header B"));
  assert.ok(cleaned.includes("Row 1 | Value 1 / Subvalue"));
  assert.ok(cleaned.includes("Row 2 | Value 2"));
});

test("cleans internal anchors, relative files, and external links properly", () => {
  const input = `1. [Architecture Overview](#architecture--overview)
2. [README.md](README.md)
3. **[Test01: Analysis](Test01.md)**
4. Visit [Google](https://google.com) or <https://example.org>`;

  const cleaned = cleanAiResponse(input);
  assert.ok(!cleaned.includes("#architecture--overview"));
  assert.ok(!cleaned.includes("Test01.md"));
  assert.ok(!cleaned.includes("<https://"));
  assert.ok(cleaned.includes("1. Architecture Overview"));
  assert.ok(cleaned.includes("2. README.md"));
  assert.ok(cleaned.includes("3. Test01: Analysis"));
  assert.ok(cleaned.includes("4. Visit Google (https://google.com) or https://example.org"));
});

test("preserves code contents and compressed IPv6 while cleaning prose", () => {
  const code = 'if ok:\n    print("utilize — **value**")\n';
  const input = 'Utilize `value::name` at 2001:db8::1.\n\n```py\n' + code + '```';
  assert.equal(cleanAiResponse(input), 'use value::name at 2001:db8::1.\n\n' + code);
});

test("preserves nested fences, tilde fences, inline code and URL paths", () => {
  const block = "This code says utilize.\n```\n  indented\n```\n";
  const input = "Utilize [https://example.com/utilize](https://example.com/utilize).\n\n"
    + "````md\n" + block + "````\n\n~~~text\n"
    + "utilize — literally\n~~~\n\nThen use ``function(`utilize`)``.";
  assert.equal(cleanAiResponse(input),
    "use https://example.com/utilize.\n\n" + block + "\n\nutilize — literally\n\n\nThen use function(`utilize`).");
  assert.ok(cleanAiResponse(input, { stripMarkdown: false }).includes("````md\n" + block + "````"));
});

test("preserves an unclosed fenced sample and line breaks around dashes", () => {
  const input = "Header —\nSecond line\n\n```text\n  utilize — literal";
  assert.equal(cleanAiResponse(input), "Header -\nSecond line\n\n  utilize — literal");
});

test("replaces standalone ampersands with 'and' but leaves embedded ones alone", () => {
  const input = "Logs & metrics are collected by R&D for AT&T. See example.com/search?a=1&b=2 and use &amp; in HTML.";
  const cleaned = cleanAiResponse(input);
  assert.ok(cleaned.includes("Logs and metrics"));
  assert.ok(cleaned.includes("R&D"));
  assert.ok(cleaned.includes("AT&T"));
  assert.ok(cleaned.includes("a=1&b=2"));
  assert.ok(cleaned.includes("&amp;"));
});

test("keeps ampersands inside code untouched", () => {
  const input = "Run `make build && make test` then deploy.";
  const cleaned = cleanAiResponse(input, { stripMarkdown: false });
  assert.ok(cleaned.includes("make build && make test"));
});

test("collapses double spaces especially around variables and formatting", () => {
  const input = "The variable  `my_var`  is set to  `true`.\nAnother  **bold_param**  was updated.";
  const cleaned = cleanAiResponse(input);
  assert.equal(cleaned, "The variable my_var is set to true.\nAnother bold_param was updated.");
});

test("lowercases headings where all words start with capital letter", () => {
  const input = "### Incident Analysis\n\n**Root Cause:**\nTimeout occurred.\n\n### Mixed Case heading\nDetails here.\n\n### AWS IAM Security Configuration\nSettings.";
  const cleaned = cleanAiResponse(input);
  assert.ok(cleaned.includes("incident analysis:"));
  assert.ok(cleaned.includes("root cause:"));
  assert.ok(cleaned.includes("Mixed Case heading:"));
  assert.ok(cleaned.includes("AWS IAM security configuration:"));
});

test("strips single underscore italics as well as asterisks", () => {
  const input = "This is _italic text_ and *asterisk text*.";
  const cleaned = cleanAiResponse(input);
  assert.equal(cleaned, "This is italic text and asterisk text.");
});

test("replaces ampersand between words even without spaces", () => {
  const input = "Check metrics&logs and research & development.";
  const cleaned = cleanAiResponse(input);
  assert.ok(cleaned.includes("metrics and logs"));
  assert.ok(cleaned.includes("research and development"));
});

test("keeps scrubber tokens intact so they can be de-obfuscated", () => {
  const input = "The key was api_key=[SECRET_1] from [IP_1] for [LEGACY_PROJECT], hard redacted as <REDACTED_SECRET> and [PRIVATE_KEY_2].";
  const cleaned = cleanAiResponse(input);
  assert.equal(cleaned, input);
});

test("keeps tokens intact inside emphasis and headings", () => {
  const input = "### Root Cause On [HOST_1]\n\n**[USER_1]** reached _[IP_2] via [HOST_1]_ again.";
  const cleaned = cleanAiResponse(input);
  assert.equal(cleaned, "root cause on [HOST_1]:\n\n[USER_1] reached [IP_2] via [HOST_1] again.");
});

test("does not treat intraword underscores as italics", () => {
  const input = "Set my_var and other_thing, then read snake_case_name.";
  const cleaned = cleanAiResponse(input);
  assert.equal(cleaned, input);
});

test("still converts links whose titles contain underscores", () => {
  const input = "See [my_doc](https://example.com/docs) and [Setup_Guide](setup.md).";
  const cleaned = cleanAiResponse(input);
  assert.equal(cleaned, "See my_doc (https://example.com/docs) and Setup_Guide.");
});
