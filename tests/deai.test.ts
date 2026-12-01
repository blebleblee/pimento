import test from "node:test";
import assert from "node:assert/strict";
import { cleanAiResponse } from "../src/lib/deai.ts";

test("strips AI preambles and postambles", () => {
  const input = `Certainly! Here is the analysis of the server error:

The issue was caused by a database timeout.

Hope this helps! Let me know if you have any questions.`;

  const cleaned = cleanAiResponse(input);
  assert.equal(cleaned, "The issue was caused by a database timeout.");
});

test("strips telltale AI typography like em-dashes, curly quotes, and ellipsis", () => {
  const input = `Root Cause — The application crashed due to “invalid_token”…
Next Steps: — Verify the pod status.`;

  const cleaned = cleanAiResponse(input);

  // Em dashes removed / replaced
  assert.ok(!cleaned.includes("—"));
  assert.ok(cleaned.includes("Root Cause - The application crashed due to \"invalid_token\"..."));
  assert.ok(cleaned.includes("Next Steps: Verify the pod status."));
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
  assert.ok(cleaned.includes("Resolution Steps:"));
  assert.ok(cleaned.includes("1. Restart the pod:"));
  assert.ok(cleaned.includes("to apply the changes"));
  assert.ok(cleaned.includes("- Check if port 8080 is accessible."));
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
