// Does the dev server still give a fresh browser the login form and all its scripts?
// Run after `npm test` / `npm run build` inside the rehearsal frontend (README.md).
const { chromium } = require("playwright-core");

(async () => {
  const browser = await chromium.launch({ channel: "msedge" });
  const page = await browser.newPage();
  const bad = [];
  page.on("response", (r) => r.status() >= 400 && bad.push(`${r.status()} ${r.statusText()} ${new URL(r.url()).pathname}`));
  page.on("pageerror", (e) => bad.push(e.message));
  try {
    await page.goto("http://127.0.0.1:15173/login");
    await page.locator("#login").waitFor({ timeout: 30000 });
  } catch (e) {
    bad.push(e.message.split("\n")[0]);
  } finally {
    await browser.close();
  }
  console.log(bad.length ? "SMOKE FAIL\n" + bad.join("\n") : "SMOKE PASS");
  process.exitCode = bad.length ? 1 : 0;
})();
