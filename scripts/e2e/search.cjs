const assert = require("node:assert/strict");

module.exports = async ({ login, lang, goto, t, see, step, fresh }) => {
  const guest = await fresh();
  await guest.setViewportSize({ width: 1024, height: 768 });
  await goto(guest, "/");
  await see(guest, 'main a[href="/login"]');
  assert.equal(await guest.locator(".header-search").count(), 0);
  assert.equal(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const p = await login("alex", "demo-student-2026");
  const input = p.locator("main input[type=search]");
  const tabs = p.getByRole("tab");
  const counts = p.locator(".tab-count");
  const ready = () => see(p, '#search-results[aria-busy=false]');
  const queries = [];
  p.on("request", (r) => {
    const u = new URL(r.url());
    if (u.pathname === "/api/search/") queries.push(u.searchParams.get("q"));
  });
  const search = async (q) => {
    await input.fill(q);
    await input.press("Enter");
    await p.waitForURL((url) => url.searchParams.get("q") === q);
    await ready();
  };
  const noOverflow = async () => {
    await p.waitForTimeout(350);
    assert.deepEqual(await p.evaluate(() => [document.documentElement, ...document.querySelectorAll("main .table-wrap")]
      .filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className)), []);
  };
  await p.locator(".header-search input").fill("Endgame essentials");
  await p.locator(".header-search input").press("Enter");
  await ready();
  assert.equal(await counts.first().innerText(), "1");
  await p.locator("main a.class-card").first().click();
  await see(p, "main h1");
  await p.goBack();
  await ready();
  const before = queries.length;
  for (const text of ["x", "   ", "♟", ""]) {
    await input.fill(text);
    await p.waitForTimeout(370);
    assert.equal(await tabs.count(), 0);
  }
  assert.equal(queries.length, before);
  await search("nomatchxyz".repeat(10));
  assert.deepEqual(await counts.allInnerTexts(), ["0", "0", "0"]);
  await tabs.first().focus();
  for (const key of ["ArrowRight", "End", "Home", "ArrowLeft"]) {
    await p.keyboard.press(key);
    await see(p, '[role="tab"][aria-selected=true]:focus');
  }
  assert.equal(await tabs.last().getAttribute("aria-selected"), "true");
  await search("CHESS   club");
  assert.equal(queries.at(-1), "CHESS club");
  await see(p, "a.class-card .lock");
  await p.locator("a.class-card:has(.lock)").first().click();
  await see(p, "main h1");
  assert.equal(await p.locator("main .lesson-list, main .join-code, main .tabs").count(), 0);
  await p.goBack();
  await ready();
  step("guest header, classes, short queries, keyboard, empty results and locked preview");

  const theme = t("themes.fork");
  await input.fill(theme);
  await tabs.nth(1).click();
  await see(p, "#search-results table tbody tr");
  assert.equal(new URL(p.url()).searchParams.get("q"), theme);
  assert.equal(new URL(p.url()).searchParams.get("tab"), "puzzles");
  const ids = await p.locator("#search-results td a").evaluateAll((links) => links.map((a) => a.pathname));
  assert.equal(ids.length, 20);
  assert.ok(Number(await counts.nth(1).innerText()) > 20);
  const ref = await p.evaluate(async () => (await (await fetch("/api/search/?q=fork")).json()).results.puzzles);
  assert.deepEqual(ids, ref.items.map((item) => "/puzzles/" + item.id));
  assert.equal(Number(await counts.nth(1).innerText()), ref.count);
  for (const colorScheme of ["light", "dark"]) {
    await p.emulateMedia({ colorScheme });
    for (const width of [320, 390, 768, 1024, 1366, 1920]) {
      await p.setViewportSize({ width, height: 768 });
      await noOverflow();
    }
  }
  await search(t("puzzles.puzzle") + " #05vup");
  assert.equal(await counts.nth(1).innerText(), "1");
  await p.locator("#search-results td a").click();
  await see(p, ".puzzle h1");
  await p.goBack();
  await ready();
  await search("unknown#05VUp");
  assert.equal(await counts.nth(1).innerText(), "0");
  step("localized themes, order, 20-item limit, IDs and responsive tables");

  await search("Endgame essentials");
  const blocked = "**/api/search/?q=zzslow";
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  await p.route(blocked, async (r) => { await gate; await r.fulfill({ json: { results: {} } }); });
  const sent = p.waitForRequest(blocked);
  await input.fill("zzslow");
  await sent;
  await see(p, ".stale-guard [inert]");
  const arrived = p.waitForResponse(blocked);
  try {
    await search("teacher");
    await see(p, ".teacher-head");
  } finally {
    release();
  }
  await arrived;
  await p.waitForTimeout(100);
  assert.equal(await p.locator(".teacher-head strong").first().innerText(), "teacher");
  await p.route("**/api/search/?q=05VUp", (r) => r.fulfill({
    status: 500, headers: { "x-e2e-injected": "1" }, body: "test",
  }), { times: 1 });
  await input.fill("05VUp");
  await p.locator(".load-error button").click();
  await see(p, "#search-results td a");
  await search("teacher");
  await p.setViewportSize({ width: 320, height: 760 });
  await noOverflow();
  await p.locator(".teacher-classes a").first().click();
  await see(p, "main h1");
  await p.click(".menu-toggle");
  await p.fill(".header-search input", "teacher");
  await p.press(".header-search input", "Enter");
  await see(p, ".teacher-head");
  step("out-of-order response, 500 retry, teacher links and mobile search");

  const saved = p.url();
  for (const code of ["ru", "kk", "en", lang]) {
    await p.locator(".lang-switch button").filter({ hasText: code.toUpperCase() }).click();
    await see(p, 'html[lang=' + code + '] .lang-switch[aria-busy=false]');
    assert.equal(p.url(), saved);
    assert.equal(await input.inputValue(), "teacher");
    const labels = require("../../frontend/src/i18n/locales/" + code + ".json").search.tabs;
    assert.ok((await tabs.last().innerText()).includes(labels.teachers));
  }
  const name = "Ұ".repeat(150);
  await p.route("**/api/search/?q=longname", async (r) => {
    const data = await (await r.fetch({ url: r.request().url().replace("longname", "teacher") })).json();
    const teacher = data.results.teachers.items[0];
    teacher.username = name;
    teacher.classes[0].title = "A".repeat(200);
    await r.fulfill({ json: { ...data, query: "longname" } });
  });
  await search("longname");
  await p.getByText(name, { exact: true }).waitFor();
  await noOverflow();
  step("live language switching and synthetic long names at 320px");
};
