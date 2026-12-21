// Run against the dedicated Compose rehearsal only. Never point at a user's database.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const base = "http://127.0.0.1:15173";
const fs = require("node:fs");
const path = require("node:path");
const fixture = new Map(
  fs
    .readFileSync(path.join(__dirname, "../../backend/apps/puzzles/fixtures/lichess_puzzles.csv"), "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const [id, , moves] = line.split(",");
      return [
        id,
        moves
          .split(" ")
          .slice(1)
          .filter((_, i) => i % 2 === 0),
      ];
    }),
);
const password = "Test-only-45821!";
const scenes = process.argv.slice(3);
const run = Date.now().toString(36);
async function suite(browser, lang, scene) {
  const tag = "qa" + lang + scene.slice(0, 2) + run;
  const dict = require("../../frontend/src/i18n/locales/" + lang + ".json");
  const t = (k) => k.split(".").reduce((a, b) => a[b], dict);
  const pages = [],
    errors = [];
  const step = (s) => console.log(lang, scene, s);
  const goto = (p, url) => p.goto(base + url);
  const btn = (p, key) => p.getByRole("button", { name: t(key), exact: true });
  const tab = (p, key) => p.getByRole("tab", { name: t(key), exact: true });
  const see = (p, s) => p.locator(s).first().waitFor();
  const submit = (p) => p.locator("main button[type=submit]").click();
  const fill = async (p, fields) => {
    for (const [k, v] of Object.entries(fields)) await p.locator("#" + k).fill(v);
  };
  async function fresh() {
    const context = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const p = await context.newPage();
    pages.push(p);
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    p.on("console", (m) => {
      if (m.type() === "error" && !m.text().startsWith("Failed to load resource"))
        errors.push(m.text().slice(0, 160));
    });
    p.on("response", (r) => {
      if (r.status() < 500 || r.headers()["x-e2e-injected"]) return; // ui.cjs fails loads on purpose
      if (scene === "network" && r.status() === 502 && /\/api\/(auth\/me|puzzles\/1)\/$/.test(r.url()))
        return;
      errors.push("HTTP " + r.status() + " " + r.url());
    });
    await p.addInitScript(() => {
      const raw =
        /\b(?:auth|classes|errors|teacherRequest|common|assignments|levels|puzzles|onboarding|premium|nav|roles|language|lessons|leaderboard|search)\.[a-zA-Z]+\b/;
      document.addEventListener("DOMContentLoaded", () => {
        const observer = new MutationObserver(() => {
          const key = document.body.innerText.match(raw);
          if (key) {
            console.error("Untranslated key " + key[0]);
            observer.disconnect();
          }
        });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      });
    });
    return p;
  }
  async function language(p) {
    // The switcher of an open dialog, else the header one. Looked up at every retry, because a
    // log in dialog can appear a moment after the page.
    const at = (rest) => `dialog[open] .lang-switch${rest}, body:not(:has(dialog[open])) .lang-switch${rest}`;
    await p.locator(at(" button[title]")).filter({ hasText: lang.toUpperCase() }).click();
    await see(p, at('[aria-busy="false"] button.active'));
    await see(p, "html[lang=" + lang + "]");
    assert.equal(await p.title(), t("app.name"));
  }
  async function login(role, pass = "demo-" + role + "-2026") {
    const p = await fresh();
    await goto(p, "/login");
    await fill(p, { login: role, password: pass });
    await submit(p);
    await see(p, ".account-name");
    await language(p);
    await p.reload();
    await see(p, "html[lang=" + lang + "] .account-name");
    return p;
  }
  async function register(name = tag, invite) {
    const p = await fresh();
    await goto(p, invite || "/register");
    if (invite) await p.locator('.auth-switch a[href="/register"]').click();
    await language(p);
    await fill(p, { username: name, password, email: name + "@example.com" });
    await submit(p);
    await see(p, ".account-name");
    await p.waitForURL(base + (invite || "/onboarding"));
    return p;
  }
  async function move(p, uci) {
    // The reply timer may run late under load. Wait until the board accepts input.
    await see(p, '.puzzle-board[aria-busy="false"] .board');
    const square = (s) => p.locator('.board [data-square="' + s + '"]');
    await square(uci.slice(0, 2)).click();
    await square(uci.slice(2, 4)).click();
    if (uci.length === 5) await p.locator(".promotion button").nth("qrbn".indexOf(uci[4])).click();
  }
  async function solve(p) {
    await see(p, ".puzzle h1");
    const id = (await p.locator(".puzzle h1").innerText()).split("#").pop();
    const moves = fixture.get(id);
    assert.ok(moves, "missing fixture " + id);
    for (const uci of moves) {
      const response = p.waitForResponse((r) => r.url().endsWith("/moves/"));
      await move(p, uci);
      const data = await (await response).json();
      assert.equal(data.correct, true, JSON.stringify(data));
      if (data.attempt.status === "solved") break;
    }
    await see(p, ".puzzle-status.solved");
  }
  async function mobile(p) {
    await p.setViewportSize({ width: 375, height: 812 });
    await p.waitForTimeout(160);
    const excess = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (excess > 1) errors.push("mobile overflow " + excess + "px " + p.url());
    await p.setViewportSize({ width: 1366, height: 820 });
  }
  try {
    const page = ["admin", "ui", "refresh", "layout"].includes(scene) ? await login("admin") : null;
    await require("./" + scene + ".cjs")({
      page,
      tag,
      lang,
      base,
      t,
      step,
      login,
      register,
      fresh,
      language,
      see,
      fill,
      submit,
      btn,
      tab,
      move,
      solve,
      goto,
      mobile,
      password,
    });
    assert.deepEqual(errors, []);
    step("PASS");
  } catch (e) {
    process.exitCode = 1;
    step("FAIL " + e.stack.slice(0, 680));
    for (const p of pages)
      if (!p.isClosed())
        step(
          p.url() +
            " " +
            (
              await p
                .locator("body")
                .innerText({ timeout: 1500 })
                .catch(() => "")
            ).slice(-420),
        );
  } finally {
    await Promise.all(pages.map((p) => p.context().close()));
  }
}
(async () => {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const selected = scenes.length ? scenes : ["student", "classroom", "network", "admin", "practice", "ui", "refresh", "layout"];
    const inEveryLanguage = async (scene) => {
      for (const lang of (process.argv[2] || "ru,kk,en").split(",")) await suite(browser, lang, scene);
    };
    // These share the admin account with "admin", and all of them switch its language.
    const alone = ["ui", "refresh", "layout"];
    await Promise.all(selected.filter((scene) => !alone.includes(scene)).map(inEveryLanguage));
    for (const scene of alone) if (selected.includes(scene)) await inEveryLanguage(scene);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
