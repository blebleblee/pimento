import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function checkBrowser(origin, password) {
  const executablePath = process.env.PIMENTO_CHROMIUM_PATH;
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const apiRequests = [];
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("request", request => {
      if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests.push(request);
    });
    const nav = page.getByRole("navigation").first();
    const input = page.getByPlaceholder(/Paste logs, stack traces/);
    const scrub = page.getByRole("button", { name: /Scrub & Copy/ });

    await page.goto(origin);
    await page.getByPlaceholder("Enter server password...").fill(password);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(origin + "/");
    await input.fill('api_key="test value" at [fe80::1%en0]:8080');
    await scrub.click();
    const output = 'api_key="[SECRET_1]" at [IP_1]';
    await page.getByText(output, { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), output);
    assert.equal(apiRequests.filter(request => request.method() === "POST" && request.url().endsWith("/api/obfuscate")).length, 0);
    await input.fill("api_key=another");
    await page.getByText(output, { exact: true }).waitFor({ state: "detached" });

    await page.getByRole("button", { name: /Incognito/ }).click();
    const response = page.waitForResponse(res => res.url().endsWith("/api/obfuscate") && res.ok());
    await scrub.click();
    const { recordId } = await (await response).json();
    assert.ok(recordId);
    await nav.getByRole("button", { name: /History/ }).click();
    await page.getByText("api_key=another", { exact: true }).first().waitFor();
    await page.getByRole("button", { name: "De-obfuscate", exact: true }).click();
    await page.waitForFunction(() => Array.from(document.querySelectorAll("textarea")).some(field => field.value.includes("another")));
    await page.getByPlaceholder(/The root cause is that/).fill("api_key=[SECRET_1]");
    await page.getByRole("button", { name: "De-obfuscate to Original" }).click();
    await page.locator("pre").filter({ hasText: "api_key=another" }).waitFor();
    assert.equal(apiRequests.filter(request => request.url().endsWith("/api/deobfuscate")).length, 0);

    await nav.getByRole("button", { name: "deAI", exact: true }).click();
    await page.getByRole("button", { name: "Raw Markdown" }).click();
    await page.getByPlaceholder(/Paste AI answer/).fill("Utilize https://example.com/utilize.\n\n```\n  const value = 'utilize';\n```");
    await page.waitForFunction(() => Array.from(document.querySelectorAll("textarea, pre")).some(field => (field.value ?? field.textContent).startsWith("use https://example.com/utilize")));
    assert.deepEqual(pageErrors, []);
    console.log("Desktop browser flow passed");

    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => window.scrollTo(0, 0));
      for (const name of ["Obfuscator", "deAI", "De-obfuscator", "History", "Custom Terms"]) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await nav.getByRole("button", { name: new RegExp("^" + name + "(?:$| )", "i") }).click();
        const widths = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
        assert.equal(widths[1], widths[0], name + " overflows at " + width + "px");
      }
    }
    console.log("All five workspaces fit 390px and 320px viewports");
    await nav.getByRole("button", { name: /History/ }).click();
    page.once("dialog", dialog => dialog.accept());
    await page.getByTitle("Delete this record").click();
    await page.getByText("No scrubbed records found").waitFor();
    await page.getByTitle("Log Out").click();
    await page.waitForURL(origin + "/login");
    await page.goto(origin);
    await page.waitForURL(origin + "/login");
    console.log("Browser delete and logout passed");
  } finally {
    await browser.close();
  }
}
