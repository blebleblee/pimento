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

test("converts rich HTML tables into valid GFM Markdown tables with separators", () => {
  const html = `
    <table>
      <thead>
        <tr>
          <th>Issue / Question</th>
          <th>Finding</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Absence of groups?</strong></td>
          <td>YES (Expected Behavior)</td>
        </tr>
      </tbody>
    </table>
  `;

  const md = htmlToMarkdown(html);

  assert.ok(md.includes("| Issue / Question | Finding |"));
  assert.ok(md.includes("| :--- | :--- |"));
  assert.ok(md.includes("| **Absence of groups?** | YES (Expected Behavior) |"));
});

test("preserves links where link text equals the href url", () => {
  const html = '<p>Visit <a href="https://example.com/docs">https://example.com/docs</a> for details.</p>';
  const md = htmlToMarkdown(html);
  assert.ok(md.includes("https://example.com/docs"));
});
