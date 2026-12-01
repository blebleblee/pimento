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
