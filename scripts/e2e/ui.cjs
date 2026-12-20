// Regression checks for the layout, contrast and load-state fixes (UI_FIXES_REPORT.md).
// Uses the admin session from run.cjs. It creates one user and one course and deletes
// the course; run it on a disposable database only.
const assert = require("node:assert/strict");

module.exports = async ({ page, register, lang, tag, t, base, step, see, password }) => {
  const url = (path) => base + path;
  const rows = () => page.locator("main table.table tbody tr");
  const loadError = () => page.locator("main .load-error");
  const size = (p, width, height = 800) => p.setViewportSize({ width, height });

  async function noOverflow(p, where) {
    await p.waitForTimeout(150);
    const excess = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(excess <= 1, `${lang}: ${where} overflows by ${excess}px`);
  }

  // Tabs, buttons and search placeholders show their whole label.
  async function noCutLabels(p, where) {
    const cut = await p.evaluate(() => {
      const pen = document.createElement("canvas").getContext("2d");
      const bad = [];
      for (const el of document.querySelectorAll('[role="tab"], main .button, .lang-switch button')) {
        if (el.scrollWidth > el.clientWidth + 1) bad.push(el.innerText);
      }
      for (const input of document.querySelectorAll('input[type="search"][placeholder]')) {
        if (!input.getClientRects().length) continue; // in the closed menu; checked open below
        const style = getComputedStyle(input);
        pen.font = `${style.fontSize} ${style.fontFamily}`;
        const room = input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        if (pen.measureText(input.placeholder).width > room) bad.push(input.placeholder);
      }
      return bad;
    });
    assert.deepEqual(cut, [], `${lang}: cut labels on ${where}`);
  }

  // UI-01: every admin action is reachable without scrolling sideways.
  for (const [width, height] of [[1366, 768], [1920, 1080]]) {
    await size(page, width, height);
    for (const section of ["users", "classes", "lessons", "puzzles"]) {
      await page.goto(url(`/admin/${section}`));
      await rows().first().waitFor();
      const hidden = await page.locator("main .table-wrap").evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(hidden <= 1, `${lang}: admin ${section} at ${width} hides ${hidden}px`);
      await noCutLabels(page, `admin ${section} ${width}`);
    }
  }
  step("admin tables fit");

  // UI-05, UI-06: contrast in both themes and visible states.
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    await page.goto(url("/admin/users"));
    await page.locator("main .badge.premium").first().waitFor();
    const ratios = await page.evaluate(() => {
      const rgb = (value) => value.match(/[\d.]+/g).map(Number);
      const light = (value) =>
        rgb(value)
          .slice(0, 3)
          .map((c) => c / 255)
          .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
          .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
      const background = (el) => {
        for (; el; el = el.parentElement) {
          const colour = getComputedStyle(el).backgroundColor;
          if (rgb(colour)[3] !== 0) return colour;
        }
        return getComputedStyle(document.body).backgroundColor;
      };
      const ratio = (el) => {
        const [a, b] = [light(getComputedStyle(el).color), light(background(el))].sort((x, y) => y - x);
        return (a + 0.05) / (b + 0.05);
      };
      const active = document.querySelector(".admin-nav a.active");
      const idle = document.querySelector(".admin-nav a:not(.active)");
      return {
        premium: ratio(document.querySelector("main .badge.premium")),
        nav: ratio(active),
        marker: getComputedStyle(active).boxShadow !== "none" && getComputedStyle(idle).boxShadow === "none",
      };
    });
    assert.ok(ratios.premium >= 4.5, `${lang} ${colorScheme}: premium contrast ${ratios.premium.toFixed(2)}`);
    assert.ok(ratios.nav >= 4.5, `${lang} ${colorScheme}: menu contrast ${ratios.nav.toFixed(2)}`);
    assert.ok(ratios.marker, `${lang} ${colorScheme}: the active menu item has its own marker`);
  }
  await page.emulateMedia({ colorScheme: "light" });
  await size(page, 1366, 820);
  step("contrast");

  // UI-10: a failed load is neither "empty" nor "loading", keeps filters and can be repeated.
  const fail = (route) =>
    route.fulfill({ status: 500, headers: { "x-e2e-injected": "1" }, contentType: "text/plain", body: "boom" });
  for (const [path, api] of [
    ["/admin/users?role=teacher", "**/api/admin/users/?role=teacher"],
    ["/admin/classes", "**/api/admin/classes/?*"],
    ["/admin/teacher-requests", "**/api/admin/teacher-requests/?*"],
    ["/leaderboard", "**/api/classes/ranking/"],
  ]) {
    await page.route(api, fail);
    await page.goto(url(path));
    await loadError().waitFor();
    for (const key of ["admin.empty", "admin.teacherRequests.empty", "common.loading"])
      assert.equal(await page.getByText(t(key), { exact: true }).count(), 0, `${lang}: ${key} next to an error`);
    await page.unroute(api);
    await loadError().getByRole("button", { name: t("common.retry"), exact: true }).click();
    await loadError().waitFor({ state: "detached" });
    assert.equal(page.url(), url(path), "filters stay in the address");
  }

  // A part of the class page fails on its own; the class itself stays.
  await page.goto(url("/classes?tab=public"));
  await page.locator("main .class-card").first().click();
  await see(page, "main .lesson-list");
  const classPath = new URL(page.url()).pathname;
  const lessonsApi = `**/api${classPath}/lessons/`;
  await page.route(lessonsApi, fail);
  await page.goto(url(classPath));
  await loadError().waitFor();
  await page.locator("main h1").waitFor();
  assert.equal(await page.getByText(t("common.loading"), { exact: true }).count(), 0);
  await page.unroute(lessonsApi);
  await loadError().getByRole("button", { name: t("common.retry"), exact: true }).click();
  await see(page, "main .lesson-list");

  // A late answer for an earlier search does not replace the newer one.
  const slow = "**/api/admin/users/?q=alex";
  await page.route(slow, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue().catch(() => {});
  });
  await page.goto(url("/admin/users?q=alex"));
  await page.locator("main input.admin-search").fill("sofia");
  await rows().filter({ hasText: "sofia" }).waitFor();
  await page.waitForTimeout(1800);
  assert.equal(await rows().filter({ hasText: "sofia" }).count(), 1, "the newer search stays");
  await page.unroute(slow);
  step("load errors and recovery");

  // UI-04: a long username.
  const name = `${tag}_${"abcdefghij".repeat(4)}`;
  const student = await register(name);
  for (const width of [390, 360, 768, 1366]) {
    await size(student, width);
    for (const path of ["/", "/profile"]) {
      await student.goto(url(path));
      await student.locator("main h1").waitFor();
      await noOverflow(student, `${path} at ${width}`);
    }
  }
  await size(student, 360);
  await student.goto(url("/profile"));
  await student.locator("main dd").getByText(name, { exact: true }).waitFor(); // in full
  await student.locator(".menu-toggle").click(); // on a phone the account is in the menu
  await student.locator(".account-full").getByText(name, { exact: true }).waitFor();
  await noOverflow(student, "menu with a long name");
  await size(student, 1366);
  const header = await student.locator(".account-user").evaluate((el) => ({
    cut: el.scrollWidth > el.clientWidth,
    title: el.title,
  }));
  assert.deepEqual(header, { cut: true, title: name });
  await size(student, 360);
  await size(page, 360);
  await page.goto(url(`/admin/users?q=${name}`));
  await rows().first().getByRole("link", { name: t("common.edit"), exact: true }).click();
  await page.locator("main h1").filter({ hasText: name }).waitFor();
  await noOverflow(page, "admin user form");
  step("long username");

  // UI-04, UI-15: long titles and URLs, and the diagram sample from the editor.
  const long = "Unbroken".repeat(12);
  const link = `https://example.com/${"segment".repeat(20)}`;
  await size(page, 360);
  await page.goto(url("/classes/new"));
  await page.locator("#title").fill(`${tag} ${long}`);
  await page.locator("#description").fill(`${long} ${link}`);
  await page.locator('input[name="type"][value="public"]').check();
  await page.locator("main form button[type=submit]").click();
  await page.waitForURL(/\/classes\/\d+$/);
  const course = new URL(page.url()).pathname;
  await page.locator("main h1").filter({ hasText: long }).waitFor();
  await noOverflow(page, "class page");

  await page.goto(url(`${course}/lessons/new`));
  await page.locator(".code-sample").waitFor();
  await noOverflow(page, "lesson editor");
  const sample = await page.locator(".code-sample code").textContent();
  assert.equal(sample.split("\n").length, 3, "a real multi-line block");
  assert.ok(!sample.includes("⏎"));
  await page.locator("#title").fill(long);
  await page.locator("#content").fill(`${link}\n\n${long}\n\n${sample}\n`);
  await page.getByRole("tab", { name: t("lessonForm.preview"), exact: true }).click();
  await see(page, '.preview-box .diagram [data-square="e4"]');
  await noOverflow(page, "lesson preview");
  await page.locator("main form button[type=submit]").click();
  await page.waitForURL(/\/lessons\/\d+$/);
  await see(page, "main .diagram");
  await noOverflow(page, "lesson page");
  await page.goto(url(course));
  await see(page, "main .lesson-list");
  await noOverflow(page, "class with a lesson");
  await page.getByRole("button", { name: t("common.delete"), exact: true }).click();
  await page.waitForURL(url("/classes?tab=mine")).catch(() => page.waitForURL(/\/classes(\?|$)/));
  step("long content and FEN sample");

  // UI-18: whole labels on the narrowest screen.
  for (const path of ["/puzzles", "/admin/users", "/admin/classes", "/admin/lessons", "/admin/puzzles", "/admin/teacher-requests", "/classes?tab=mine", "/search?q=chess"]) {
    await page.goto(url(path));
    await page.locator("main h1").waitFor();
    await page.waitForTimeout(400);
    await noCutLabels(page, `${path} at 360`);
    await noOverflow(page, `${path} at 360`);
  }
  await page.goto(url("/puzzles"));
  await page.locator(".menu-toggle").click();
  await noCutLabels(page, "open menu at 360");
  await noOverflow(page, "open menu at 360");
  await size(page, 1366, 820);
  step("labels fit");
};
