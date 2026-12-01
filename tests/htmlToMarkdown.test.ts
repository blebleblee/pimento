import test from "node:test";
import assert from "node:assert/strict";
import { htmlToMarkdown } from "../src/lib/htmlToMarkdown.ts";

test("converts rich HTML from Gemini/ChatGPT into clean Markdown", () => {
  const html = `
    <h3>Incident Summary</h3>
    <p>The pod crashed because <strong>johndoe</strong> executed <code>kill -9</code>.</p>
    <ul>
      <li>First step: check <b>logs</b></li>
      <li>Second step: inspect <i>metrics</i></li>
    </ul>
    <pre><code>systemctl restart app</code></pre>
  `;

  const md = htmlToMarkdown(html);

  assert.ok(md.includes("### Incident Summary"));
  assert.ok(md.includes("**johndoe**"));
  assert.ok(md.includes("`kill -9`"));
  assert.ok(md.includes("* First step: check **logs**"));
  assert.ok(md.includes("```\nsystemctl restart app\n```"));
});
