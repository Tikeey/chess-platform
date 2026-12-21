// Regression checks and measurements for the adaptive layout (UI_FIXES_STAGE_2_2.md):
// header, rail and menu, the home page (CLAUDE_DESIGN_01), board and result, promotion, class tabs, missing records, phone tables.
// Uses the admin session from run.cjs and creates its own users, class and puzzle.
const assert = require("node:assert/strict");

const PROMOTION_FILE = { ru: "e", kk: "d", en: "c" }; // a teacher cannot create a duplicate

module.exports = async ({ password, fill, page, login, register, fresh, language, tag, lang, t, base, step, see, move, solve }) => {
  const url = (path) => base + path;
  const size = (p, width, height) => p.setViewportSize({ width, height });
  const box = (p, selector) => p.locator(selector).first().boundingBox();
  const bottom = async (p, selector) => {
    const { y, height } = await box(p, selector);
    return Math.round(y + height);
  };
  const height = async (p) => Math.round((await box(p, "header.topbar")).height);
  const button = (scope, key) => scope.getByRole("button", { name: t(key), exact: true });
  const post = (p, path, body = {}) =>
    p.evaluate(
      async ([path, body]) => {
        const token = document.cookie.match(/csrftoken=([^;]+)/)[1];
        const response = await fetch(`/api${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CSRFToken": token },
          body: JSON.stringify(body),
        });
        const data = response.status === 204 ? null : await response.json();
        if (!response.ok) throw new Error(`${path} ${response.status} ${JSON.stringify(data)}`);
        return data;
      },
      [path, body],
    );
  async function noOverflow(p, where) {
    await p.waitForTimeout(150);
    const excess = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(excess <= 1, `${lang}: ${where} overflows by ${excess}px`);
  }

  // Scrolls to every cell after the name and counts the edges something else covers.
  const coveredCells = (p) =>
    p.locator(".results-table").evaluate((table) => {
      let hidden = 0;
      for (const tr of table.tBodies[0].rows) {
        for (const cell of [...tr.cells].slice(1)) {
          cell.scrollIntoView({ block: "center", inline: "end" });
          const box = cell.getBoundingClientRect();
          // Both edges: a partly covered cell cannot be read either.
          for (const x of [box.left + 3, box.right - 3]) {
            if (!cell.contains(document.elementFromPoint(x, box.top + box.height / 2))) hidden++;
          }
        }
      }
      return hidden;
    });

  // R-01, UI-14: the guest home page and the tab icon.
  const guest = await fresh();
  const written = [];
  guest.on("request", (r) => r.url().includes("/api/") && r.method() !== "GET" && written.push(r.url()));
  await guest.goto(url("/"));
  await language(guest);
  await guest.reload();
  await see(guest, `html[lang=${lang}] .guest-home`); // the language stays
  const actions = guest.locator(".guest-home .actions a");
  const diagram = guest.locator(".guest-diagram");
  for (const scheme of ["light", "dark"]) {
    await guest.emulateMedia({ colorScheme: scheme });
    for (const [width, h] of [[320, 700], [359, 740], [360, 800], [390, 844], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]]) {
      await size(guest, width, h);
      await guest.goto(url("/"));
      await guest.locator(".guest-diagram [data-square]").first().waitFor();
      assert.equal(await actions.count(), 2);
      const board = await diagram.boundingBox();
      for (let i = 0; i < 2; i++) {
        const link = await actions.nth(i).boundingBox();
        assert.ok(link.y + link.height <= h, `${lang}: a guest action needs scrolling at ${width}`);
        assert.ok(link.y >= board.y + board.height, `${lang}: an action covers the diagram at ${width}`);
      }
      const a1 = await guest.locator('.guest-diagram [data-square="a1"]').boundingBox();
      const h8 = await guest.locator('.guest-diagram [data-square="h8"]').boundingBox();
      assert.ok(a1.y > h8.y && a1.x < h8.x, "White is at the bottom");
      assert.ok((await guest.locator(".guest-about").boundingBox()).y >= h, `${lang}: the description is on the first screen at ${width}`);
      for (const piece of await guest.locator(".guest-piece:visible").all()) {
        const box = await piece.boundingBox();
        // 6px of play for the rotation of a floating piece.
        assert.ok(box.x + box.width <= board.x + 6 || box.x >= board.x + board.width - 6, `${lang}: a piece covers the diagram at ${width}`);
      }
      assert.equal(await guest.locator(".guest-piece:visible").count(), width < 600 ? 2 : 6);
      await noOverflow(guest, `guest home at ${width} ${scheme}`);
    }
  }
  const float = () => guest.locator(".guest-piece").first().evaluate((el) => getComputedStyle(el).animationName);
  assert.equal(await float(), "piece-float");
  await guest.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await float(), "none", "pieces stand still with reduced motion");
  await guest.emulateMedia({ reducedMotion: "no-preference" });
  // The diagram takes no focus, no pointer and says nothing to a screen reader.
  assert.equal(await diagram.getAttribute("aria-hidden"), "true");
  assert.equal(await diagram.evaluate((el) => el.inert), true);
  const e2 = await guest.locator('.guest-diagram [data-square="e2"]').boundingBox();
  assert.equal(
    await diagram.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x, y)), [e2.x + e2.width / 2, e2.y + e2.height / 2]),
    false,
  );
  const reached = [];
  await guest.locator(".brand").focus();
  for (let i = 0; i < 14; i++) {
    await guest.keyboard.press("Tab");
    reached.push(await guest.evaluate(() => (document.activeElement.closest(".guest-diagram") ? "diagram" : document.activeElement.closest(".guest-home") ? document.activeElement.getAttribute("href") : "")));
  }
  assert.ok(!reached.includes("diagram"), `${lang}: the diagram takes the focus`);
  assert.ok(reached.includes("/register") && reached.includes("/login"));
  assert.deepEqual(written, [], "the guest page only reads");
  for (const path of ["/", "/classes/1"]) {
    await guest.goto(url(path));
    const icon = await guest.evaluate(async () => {
      const link = document.querySelector('link[rel="icon"]');
      const response = await fetch(link.href);
      const image = new Image();
      image.src = link.href;
      await image.decode();
      return [new URL(link.href).pathname, response.status, response.headers.get("content-type"), image.width > 0];
    });
    assert.deepEqual(icon, ["/favicon.svg", 200, "image/svg+xml", true]);
  }
  step("guest home and tab icon");
  await require("./firstvisit.cjs")({ fresh, base, t, lang, tag, step, language, fill, password });

  const student = await register(tag);
  await size(student, 1366, 768);
  await student.goto(url("/"));
  await see(student, "main .big-number");
  assert.equal(await student.locator(".guest-home, .guest-diagram").count(), 0, "a signed-in home is its own");
  const measured = [];

  // UI-02: a compact header for everybody.
  for (const [p, who] of [[student, "student"], [page, "admin"]]) {
    for (const [width, h, limit] of [[1920, 1080, 70], [1366, 768, 70], [1024, 768, 130], [768, 1024, 100], [390, 844, 100], [360, 800, 100]]) {
      await size(p, width, h);
      await p.goto(url("/"));
      await p.locator("main h1").waitFor();
      const header = await height(p);
      measured.push(`${who} ${width}: ${header}`);
      assert.ok(header <= limit, `${lang}: ${who} header at ${width} is ${header}px`);
      await noOverflow(p, `${who} home at ${width}`);
    }
  }
  step("header heights " + measured.join(", "));

  // Pages that need the whole window keep the classic header, in one row on a laptop.
  for (const path of ["/admin", "/puzzles/1", "/assignments/1", "/puzzles/new"]) {
    await size(page, 1366, 768);
    await page.goto(url(path));
    await page.locator("main h1").waitFor();
    assert.equal(await page.locator(".rail").count(), 0, `${lang}: a rail on ${path}`);
    assert.ok((await height(page)) <= 70, `${lang}: classic header on ${path} is ${await height(page)}px`);
  }

  // Design 01: the rail or the menu, and nothing covered or pushed off the page.
  const returning = await login("aigerim", "demo-student-2026");
  const overlap = (a, b) =>
    a && b && a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
  async function home(p, width, h) {
    await size(p, width, h);
    await p.goto(url("/"));
    await p.locator(".club-hero").waitFor();
    await p.waitForLoadState("networkidle");
  }
  const sizes = [[320, 700], [360, 800], [390, 844], [683, 384], [768, 1024], [899, 700], [900, 700], [1023, 768], [1024, 768], [1280, 640], [1366, 768], [1920, 1080]];
  for (const colorScheme of ["light", "dark"]) {
    for (const [p, who] of [[student, "new"], [returning, "returning"]]) {
      await p.emulateMedia({ colorScheme });
      for (const [width, h] of sizes) {
        const where = `${who} home ${width}x${h} ${colorScheme}`;
        await home(p, width, h);
        await noOverflow(p, where);
        assert.equal(await p.locator(".rail").count(), width >= 1024 ? 1 : 0, `${lang}: rail, ${where}`);
        assert.equal(await p.locator(".menu-toggle").count(), width >= 1024 ? 0 : 1, `${lang}: menu, ${where}`);
        const art = (await p.locator(".club-art img").isVisible()) ? await p.locator(".club-art img").boundingBox() : null;
        for (const item of await p.locator(".club-hero-copy > *, .club-cta").all()) {
          if (!(await item.isVisible())) continue;
          assert.ok(await item.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${lang}: clipped text, ${where}`);
          // The box of a line of text, not of the block around it.
          const text = await item.evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const { x, y, width, height } = range.getBoundingClientRect();
            return { x, y, width, height };
          });
          assert.ok(!overlap(text, art), `${lang}: the picture covers "${await item.innerText()}", ${where}`);
        }
      }
      await p.emulateMedia({ colorScheme: "light" });
    }
  }
  step("home at every width, both themes");

  // A new student: the test leads, practice stays available, the level is not guessed.
  await home(student, 360, 800);
  for (const selector of [".club-cta", ".club-secondary"]) assert.ok((await bottom(student, selector)) <= 800, `${lang}: ${selector} needs scrolling`);
  await home(student, 1366, 768);
  assert.equal(await student.locator(".club-hero.is-placement a.club-cta").getAttribute("href"), "/onboarding");
  assert.equal(await student.locator(".big-number").innerText(), "1500");
  assert.ok((await student.locator(".club-level").innerText()).includes(t("levels.unknown")));
  assert.equal(await student.locator(".rail a[aria-current=page]").getAttribute("href"), "/");
  assert.equal(await student.locator('.rail a[href="/admin"]').count(), 0);
  const attempts = [];
  student.on("request", (r) => r.method() === "POST" && r.url().includes("/attempts/") && attempts.push(r.url()));
  await button(student, "home.practice").click();
  await student.locator(".rated-warning").waitFor();
  assert.deepEqual(attempts, [], "opening a puzzle is not an attempt");

  // A returning student: the action, the rating and the first assignment without scrolling.
  await home(returning, 1366, 768);
  assert.equal(await returning.locator(".club-hero.is-placement").count(), 0);
  await returning.locator(".club-task").first().waitFor();
  const fold = [];
  for (const selector of [".club-cta", ".big-number", ".club-task"]) fold.push(await bottom(returning, selector));
  assert.ok(fold.every((y) => y <= 768), `${lang}: below the fold at 1366x768: ${fold}`);
  step(`above the fold: action ${fold[0]}, rating ${fold[1]}, first assignment ${fold[2]}`);

  // The rail: keyboard order, search, and a resize that keeps the page.
  await returning.locator(".rail .brand").focus();
  const order = [];
  for (let i = 0; i < 5; i++) {
    await returning.keyboard.press("Tab");
    order.push(await returning.evaluate(() => document.activeElement.getAttribute("href")));
  }
  assert.deepEqual(order, ["/", "/classes", "/assignments", "/puzzles", "/leaderboard"]);
  await returning.locator("main").evaluate((el) => (el.dataset.kept = "yes"));
  await size(returning, 1023, 768);
  await returning.locator(".menu-toggle").click();
  await size(returning, 1024, 768);
  await returning.locator(".rail").waitFor();
  assert.equal(await returning.locator("main").getAttribute("data-kept"), "yes", "a resize does not remount the page");
  await size(returning, 1023, 768);
  await returning.locator('.menu-toggle[aria-expanded="false"]').waitFor();
  await size(returning, 1366, 768);
  await returning.locator(".toolbar .header-search input").fill("chess");
  await returning.keyboard.press("Enter");
  await returning.waitForURL(url("/search?q=chess"));
  await returning.locator("main .search-form").waitFor();
  assert.equal(await returning.locator(".header-search").count(), 0, "one search field on the search page");

  // D01-02: whole words in the brand and the hero heading; the cup beside its heading.
  const broken = (p, selector) =>
    p.locator(selector).evaluateAll((elements) =>
      elements.flatMap((el) => {
        if (el.getBoundingClientRect().width <= 2) return []; // visually hidden
        const bad = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const match of node.textContent.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            const rects = [...range.getClientRects()];
            const box = el.getBoundingClientRect();
            if (new Set(rects.map((r) => Math.round(r.top))).size > 1 || rects.some((r) => r.right > box.right + 1))
              bad.push(match[0]);
          }
        }
        return bad;
      }),
    );
  for (const colorScheme of ["light", "dark"]) {
    for (const [p, who] of [[student, "new"], [returning, "returning"]]) {
      await p.emulateMedia({ colorScheme });
      for (const width of [320, 328, 360, 390, 1023, 1024, 1150, 1151, 1366]) {
        const where = `${who} ${width} ${colorScheme}`;
        await home(p, width, 800);
        await noOverflow(p, where);
        assert.deepEqual(await broken(p, "a.brand > span:last-child, .club-hero h2"), [], `${lang}: a word is split, ${where}`);
        const brand = p.getByRole("link", { name: t("app.name"), exact: true });
        assert.equal(await brand.count(), 1, `${lang}: the brand has no name, ${where}`);
        const named = (await p.locator("a.brand > span:last-child").boundingBox()).width > 2;
        assert.ok(named, `${lang}: the brand text, ${where}`); // "64 Squares" fits everywhere
        const controls = p.locator(".lang-switch button, .menu-toggle");
        assert.equal(await controls.count(), width < 1024 ? 4 : 3);
        for (const control of await controls.all()) {
          const box = await control.boundingBox();
          assert.ok(box && box.x >= 0 && box.x + box.width <= width, `${lang}: a control is off screen, ${where}`);
        }
        const cup = p.locator(".club-rating .club-card-head .icon");
        if (await cup.isVisible()) {
          const [icon, heading] = [await cup.boundingBox(), await box(p, ".club-rating h2")];
          assert.ok(icon.x >= heading.x + heading.width - 1 && icon.y < heading.y + heading.height, `${lang}: the cup dropped, ${where}`);
        }
      }
      // The brand can be reached and shows its focus.
      for (const width of [320, 1366]) {
        await home(p, width, 800);
        await p.keyboard.press("Tab");
        assert.ok(await p.locator("a.brand").evaluate((el) => el === document.activeElement && getComputedStyle(el).outlineStyle !== "none"), `${lang}: brand focus at ${width}`);
      }
      await p.emulateMedia({ colorScheme: "light" });
    }
  }
  step("brand words, controls and the rating cup");

  // Contrast of the text on plain surfaces.
  for (const colorScheme of ["light", "dark"]) {
    await returning.emulateMedia({ colorScheme });
    await home(returning, 1366, 768);
    const low = await returning.evaluate(() => {
      const rgb = (value) => value.match(/[\d.]+/g).map(Number);
      const light = (value) =>
        rgb(value).slice(0, 3).map((c) => c / 255)
          .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
          .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
      const background = (el) => {
        for (; el; el = el.parentElement) {
          const colour = getComputedStyle(el).backgroundColor;
          if (rgb(colour)[3] !== 0) return colour;
        }
        return getComputedStyle(document.body).backgroundColor;
      };
      const selectors = ".club-head .club-link, .club-rating h2, .club-elo, .club-level span:last-child, .club-task-name a, .club-task-name span, .club-task-due .due, .club-task-progress > span, .club-cta, .toolbar .account-user, .lang-switch button.active, .lang-switch button:not(.active)";
      return [...document.querySelectorAll(selectors)]
        .map((el) => {
          const [a, b] = [light(getComputedStyle(el).color), light(background(el))].sort((x, y) => y - x);
          return [el.className || el.tagName, Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100];
        })
        .filter(([, ratio]) => ratio < 4.5);
    });
    assert.deepEqual(low, [], `${lang}: low contrast in the ${colorScheme} theme`);
  }
  await returning.emulateMedia({ colorScheme: "light" });

  // The assignments card: failure with retry, nothing to do, finished and empty classes.
  const api = "**/api/assignments/";
  const json = (body) => (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  await returning.route(api, (route) => route.fulfill({ status: 500, headers: { "x-e2e-injected": "1" }, contentType: "text/plain", body: "boom" }));
  await home(returning, 1366, 768);
  await returning.locator(".club-tasks .load-error").waitFor();
  assert.equal(await returning.getByText(t("home.noAssignments"), { exact: true }).count(), 0);
  await returning.unroute(api);
  await button(returning.locator(".club-tasks"), "common.retry").click();
  await returning.locator(".club-task").first().waitFor();
  await returning.route(api, json([]));
  await home(returning, 1366, 768);
  await returning.getByText(t("home.noAssignments"), { exact: true }).waitFor();
  await returning.unroute(api);
  const row = (id, progress, overdue = false) => ({
    id, title: "Unbroken".repeat(12), due_at: "2030-01-01T10:00:00Z", overdue, tasks_count: 2,
    classroom: { id: 1, title: "Unbroken".repeat(12) }, ...progress,
  });
  await returning.route(api, json([
    row(1, { class_progress: { done: 2, students: 2 } }),
    row(2, { class_progress: { done: 0, students: 0 } }),
    row(3, { my_progress: { solved: 0, total: 0, done: false, late: false } }, true),
    row(4, { class_progress: { done: 0, students: 2 } }),
  ]));
  for (const width of [320, 390, 1366]) {
    await home(returning, width, 800);
    await noOverflow(returning, `long assignment titles at ${width}`);
  }
  assert.equal(await returning.locator(".club-task").count(), 3, "at most three");
  const rows = returning.locator(".club-task");
  assert.equal(await rows.nth(0).getByRole("progressbar").getAttribute("aria-valuenow"), "2");
  assert.equal(await rows.nth(1).getByRole("progressbar").count(), 0, "no students, no bar");
  assert.ok((await rows.nth(1).innerText()).includes(t("assignments.noStudents")));
  await returning.unroute(api);

  // The next puzzle: one request for a double click, and words when nothing is left.
  let asked = 0;
  await returning.route("**/api/puzzles/next/", async (route) => {
    asked++;
    await new Promise((resolve) => setTimeout(resolve, 600));
    await json({ task: null, all_solved: false })(route);
  });
  await home(returning, 1366, 768);
  await button(returning, "puzzles.next").dblclick();
  await returning.getByText(t("puzzles.allTried"), { exact: true }).waitFor();
  assert.equal(asked, 1, "a double click asks once");
  await returning.unroute("**/api/puzzles/next/");
  step("home states, rail and contrast");

  // The menu on a phone: closed content takes no focus; Escape and a link close it.
  await size(page, 390, 844);
  await page.goto(url("/"));
  const toggle = page.locator(".menu-toggle");
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(await toggle.getAttribute("aria-label"), t("nav.menu"));
  assert.equal(await page.locator("#site-menu a:visible, #site-menu button:visible").count(), 0);
  await toggle.press("Enter");
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  for (const href of ["/classes", "/assignments", "/puzzles", "/leaderboard", "/admin", "/profile"])
    await see(page, `#site-menu a[href="${href}"]`);
  await page.locator(".lang-switch").waitFor();
  await noOverflow(page, "open menu");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(await toggle.evaluate((el) => el === document.activeElement), true, "focus returns to the menu button");
  await toggle.click();
  await page.locator('#site-menu a[href="/puzzles"]').click();
  await page.waitForURL(url("/puzzles"));
  await page.locator('.menu-toggle[aria-expanded="false"]').waitFor();
  await size(page, 1366, 768);
  const rect = (selector) => page.locator(selector).first().boundingBox();
  const header = [await rect(".account-name"), await rect("header .lang-switch"), await rect("header.topbar")];
  await page.locator(".account-name").click();
  await see(page, "#account-panel a[href='/profile']");
  assert.deepEqual([await rect(".account-name"), await rect("header .lang-switch"), await rect("header.topbar")], header, "the header moved");
  const panel = await rect("#account-panel");
  assert.ok(Math.abs(panel.x + panel.width - header[0].x - header[0].width) <= 1, `${lang}: the menu is not under the right edge`);
  assert.ok(panel.y >= header[0].y + header[0].height, `${lang}: the menu does not open downwards`);
  const [profile, logout] = [await rect("#account-panel a[href='/profile']"), await rect("#account-panel button")];
  assert.ok(logout.y >= profile.y + profile.height, `${lang}: the actions are not one under another`);
  await page.keyboard.press("Escape");
  await page.locator("#account-panel").waitFor({ state: "hidden" });
  step("menu");

  // UI-03, CR-07: a new student sees the warning and the whole board before the first rated
  // move, whatever height the header and the warning take.
  const longName = `${tag}.maximilian.alexandrovich_konstantinopolsky2026`;
  const long = await register(longName);
  await page.goto(url("/puzzles"));
  const late = []; // report every size, then fail
  for (const [p, who] of [[student, "short name"], [long, "long name"]]) {
    for (const [width, h] of [[1366, 768], [1024, 768], [1920, 1080], [1280, 720], [1280, 640], [900, 600]]) {
      await size(p, width, h);
      await p.goto(url("/puzzles/1"));
      await see(p, ".puzzle-board .board [data-square]");
      await p.locator(".rated-warning").waitFor();
      await p.waitForTimeout(500); // let the layout settle
      const board = await box(p, ".puzzle-board .board");
      const warning = await box(p, ".rated-warning");
      const end = Math.round(board.y + board.height);
      step(`board ${width}x${h} ${who}: side ${Math.round(board.width)}, top ${Math.round(board.y)}, bottom ${end}`);
      if (end > h || warning.y < 0 || warning.y + warning.height > board.y) late.push(`${who} ${width}x${h}: ${end}`);
      assert.ok(Math.abs(board.width - board.height) <= 1, `${lang}: board is not square at ${width}x${h}`);
      assert.ok(board.width >= 260, `${lang}: board is only ${board.width}px at ${width}x${h}`);
      await noOverflow(p, `puzzle at ${width}x${h}`);
    }
  }
  assert.deepEqual(late, [], `${lang}: the board or the warning does not fit`);

  // The warning goes with the first move; the board must not change size under the player.
  const sizeBefore = (await box(long, ".puzzle-board .board")).width;
  await solve(long);
  await long.locator(".rated-warning").waitFor({ state: "detached" });
  await long.waitForTimeout(500);
  assert.equal((await box(long, ".puzzle-board .board")).width, sizeBefore, `${lang}: the board resized after the moves`);

  // CR-05: a long username does not cover the results of anybody.
  const shortName = `${tag}b`;
  const short = await register(shortName);
  const results = await post(page, "/classes/", { title: `${tag} results`, description: "Layout checks", type: "private" });
  for (const p of [long, short]) {
    await post(p, "/plan/upgrade/");
    await post(p, `/join/${results.join_code}/`);
  }
  const requests = await page.evaluate(
    (id) => fetch(`/api/classes/${id}/members/?status=pending`).then((r) => r.json()),
    results.id,
  );
  for (const request of requests) await post(page, `/memberships/${request.id}/approve/`);
  const wide = await post(page, `/classes/${results.id}/assignments/`, {
    title: `${tag} wide`,
    description: "",
    due_at: new Date(Date.now() + 7 * 864e5).toISOString(),
    task_ids: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  });
  for (const [width, h] of [[360, 800], [390, 844], [1366, 768]]) {
    await size(page, width, h);
    await page.goto(url(`/assignments/${wide.id}`));
    await page.locator(".results-table tbody tr").nth(1).waitFor();
    await page.waitForTimeout(300);
    const covered = await coveredCells(page);
    assert.equal(covered, 0, `${lang}: results cannot be read at ${width}`);
    const names = await page.locator(".results-table tbody td:first-child").evaluateAll((cells) =>
      cells.map((cell) => {
        const inner = cell.firstElementChild ?? cell;
        const line = parseFloat(getComputedStyle(cell).lineHeight);
        return {
          text: cell.textContent,
          width: Math.round(cell.getBoundingClientRect().width),
          lines: Math.round(inner.getBoundingClientRect().height / line),
          clipped: inner.scrollWidth - inner.clientWidth > 1,
        };
      }),
    );
    for (const name of [longName, shortName]) assert.ok(names.some((n) => n.text === name), `${lang}: ${name} is not shown`);
    assert.ok(names.every((n) => !n.clipped), `${lang}: a username is cut at ${width}`);
    if (width === 1366) assert.ok((await page.locator(".results-table tbody tr").first().boundingBox()).height < 70);
    await noOverflow(page, `results at ${width}`);
    step(`results ${width}: name column ${names.map((n) => n.width)[0]}px`);
  }

  // On a phone the result and the next action are on screen after the moves.
  for (const [width, h] of [[390, 844], [360, 800]]) {
    await size(student, width, h);
    await student.goto(url(`/puzzles/${width === 390 ? 1 : 2}`));
    await solve(student);
    const next = button(student.locator(".puzzle-result"), "puzzles.next");
    await next.waitFor();
    await student.waitForTimeout(300);
    const status = await box(student, ".puzzle-status");
    const nextBox = await next.boundingBox();
    assert.ok(status.y >= 0 && status.y + status.height <= h, `${lang}: result off screen at ${width}`);
    assert.ok(nextBox.y >= 0 && nextBox.y + nextBox.height <= h, `${lang}: next button off screen at ${width}`);
    await noOverflow(student, `solved puzzle at ${width}`);
    step(
      `phone ${width}x${h}: board bottom ${await bottom(student, ".puzzle-board .board")}, result ${Math.round(status.y)}-${Math.round(status.y + status.height)}, next bottom ${Math.round(nextBox.y + nextBox.height)}`,
    );
  }

  // CR-05 at the longest username the server accepts, on every side of the breakpoints.
  const extremeName = `student${tag}`.padEnd(150, "a");
  const extreme = await fresh();
  await extreme.goto(url("/register"));
  await extreme.locator("#username").waitFor();
  await extreme.evaluate(() => fetch("/api/csrf/"));
  await post(extreme, "/auth/register/", { username: extremeName, email: `${tag}x@example.com`, password: "Test-only-45821!" });
  const limits = await post(page, "/classes/", { title: `${tag} limits`, description: "Layout checks", type: "private" });
  for (const p of [extreme, short]) {
    if (p === extreme) await post(p, "/plan/upgrade/"); // the other one already has it
    await post(p, `/join/${limits.join_code}/`);
  }
  const waiting = await page.evaluate(
    (id) => fetch(`/api/classes/${id}/members/?status=pending`).then((r) => r.json()),
    limits.id,
  );
  for (const request of waiting) await post(page, `/memberships/${request.id}/approve/`);
  for (const width of [320, 360, 900, 1024, 1366]) {
    await size(extreme, width, 800);
    await extreme.goto(url("/"));
    await extreme.locator(".club-hero").waitFor();
    await noOverflow(extreme, `home with 150 characters at ${width}`);
    const name = await extreme.locator(".club-head h1").innerText();
    assert.ok(name.includes(extremeName), `${lang}: the full name is not on the page`);
  }
  const hidden = []; // report every width, then fail
  const all = [360, 390, 700, 701, 768, 1024, 1366];
  const first = (n) => Array.from({ length: n }, (_, i) => i + 1);
  // With one puzzle the spare width of the table goes to the name too, so the share of the
  // area is only checked where the table has enough columns.
  for (const [kind, tasks, widths, bounded] of [
    ["ordinary", first(4), all, true],
    ["wide", first(12), all, true],
    ["single", first(1), [360, 701, 1366], false],
    ["twenty", first(20), [360, 701, 1366], false],
  ]) {
    const assignment = await post(page, `/classes/${limits.id}/assignments/`, {
      title: `${tag} ${kind}`,
      description: "",
      due_at: new Date(Date.now() + 7 * 864e5).toISOString(),
      task_ids: tasks,
    });
    await size(page, 1366, 768);
    await page.goto(url(`/assignments/${assignment.id}`));
    await page.locator(".results-table tbody tr").nth(1).waitFor();
    assert.equal(await page.locator(".results-table tbody tr").first().locator("td").count(), tasks.length + 3);
    for (const width of widths) {
      await size(page, width, 800);
      await page.waitForTimeout(250);
      const covered = await coveredCells(page);
      if (covered) hidden.push(`${kind} ${width}: ${covered} cell edges`);
      const rows = await page.locator(".results-table tbody tr").evaluateAll((trs) =>
        trs.map((tr) => {
          const cell = tr.cells[0];
          const inner = cell.firstElementChild;
          const wrap = tr.closest(".table-wrap");
          wrap.scrollLeft = 0;
          cell.scrollIntoView({ block: "center" });
          const box = inner.getBoundingClientRect();
          return {
            text: cell.textContent,
            column: Math.round(cell.getBoundingClientRect().width),
            area: wrap.clientWidth,
            row: Math.round(tr.getBoundingClientRect().height),
            clipped: inner.scrollWidth - inner.clientWidth > 1,
            onScreen: inner.contains(document.elementFromPoint(box.x + 3, box.y + 3)),
          };
        }),
      );
      const long = rows.find((r) => r.text === extremeName);
      const normal = rows.find((r) => r.text === shortName);
      assert.ok(long && normal, `${lang}: a student is missing at ${width}`);
      assert.ok(!long.clipped && long.onScreen && normal.onScreen, `${lang}: a name cannot be read at ${width}`);
      if (bounded && long.column > long.area * 0.65) hidden.push(`${kind} ${width}: name column ${long.column} of ${long.area}`);
      if (long.row <= 70) hidden.push(`${kind} ${width}: 150 characters on one line`);
      if (width >= 700) assert.ok(normal.row < 70, `${lang}: a short name wraps at ${width}`);
      await noOverflow(page, `${kind} results at ${width}`);
      step(`${kind} results ${width}: name column ${long.column} of ${long.area}, rows ${long.row}/${normal.row}`);
    }
  }
  assert.deepEqual(hidden, [], `${lang}: results cannot be read`);

  await require("./classpages.cjs")({ page, student: short, members: limits.id, post, url, size, noOverflow, t, lang, tag, step });

  // UI-12: promotion from the keyboard; cancelling sends nothing.
  const file = PROMOTION_FILE[lang];
  const fen = { e: "7k/4P3/8/8/8/8/8/4K3", d: "7k/3P4/8/8/8/8/8/4K3", c: "7k/2P5/8/8/8/8/8/4K3" }[file];
  await size(page, 1366, 768);
  // On a reused stack the same position already exists; take that puzzle then.
  const puzzle = await post(page, "/puzzles/", {
    title: `${tag} promotion`,
    difficulty: 900,
    position_fen: `${fen} w - - 0 1`,
    solution: `${file}7${file}8q`,
    themes: "",
  }).catch(async (error) => {
    if (!error.message.includes("puzzle_duplicate")) throw error;
    const mine = await page.evaluate(() => fetch("/api/puzzles/mine/").then((r) => r.json()));
    return mine.results.find((task) => task.position_fen.startsWith(fen));
  });
  const sent = [];
  student.on("request", (r) => r.method() === "POST" && r.url().includes("/moves/") && sent.push(r.postDataJSON().uci));
  await size(student, 360, 800);
  await student.goto(url(`/puzzles/${puzzle.id}`));
  const dialog = student.locator(".promotion");
  const focused = () => student.evaluate(() => document.activeElement.textContent);
  const push = async () => {
    await move(student, `${file}7${file}8`);
    await dialog.waitFor();
  };
  await push();
  assert.equal(await focused(), t("board.pieces.q"), "focus starts on the first piece");
  await noOverflow(student, "promotion");
  await student.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.equal(await student.evaluate(() => document.activeElement.className), "board");
  await push();
  await button(dialog, "common.cancel").press("Enter");
  await dialog.waitFor({ state: "detached" });
  assert.deepEqual(sent, [], "cancelling sends no move");
  for (const [steps, piece] of [[1, "r"], [2, "b"], [3, "n"], [0, "q"]]) {
    await push();
    for (let i = 0; i < steps; i++) await student.keyboard.press("ArrowRight");
    assert.equal(await focused(), t(`board.pieces.${piece}`));
    await student.keyboard.press("Enter");
    const retry = button(student.locator(".puzzle-result"), "puzzles.retry");
    await retry.waitFor();
    await see(student, piece === "q" ? ".puzzle-status.solved" : ".puzzle-status.failed");
    if (piece !== "q") await retry.click();
  }
  assert.deepEqual(sent, ["r", "b", "n", "q"].map((p) => `${file}7${file}8${p}`));
  step("promotion");

  // UI-07: the class tab is part of the address.
  await size(page, 1366, 768);
  const room = await post(page, "/classes/", { title: `${tag} tabs`, description: "Layout checks", type: "private" });
  const assignment = await post(page, `/classes/${room.id}/assignments/`, {
    title: `${tag} homework`,
    description: "",
    due_at: new Date(Date.now() + 7 * 864e5).toISOString(),
    task_ids: [puzzle.id],
  });
  const selected = () => page.locator("main .tabs").first().locator('[aria-selected="true"]').innerText();
  const tabName = (key) => t(`classes.tabs.${key}`);
  await page.goto(url(`/classes/${room.id}`));
  await page.getByRole("tab", { name: tabName("assignments"), exact: true }).click();
  await page.waitForURL(/\?tab=assignments$/);
  await page.reload();
  await see(page, "main .assignment-list");
  await page.getByRole("tab", { name: tabName("leaderboard"), exact: true }).click();
  await page.waitForURL(/\?tab=leaderboard$/);
  await page.goBack();
  await see(page, "main .assignment-list");
  await page.goForward();
  await page.waitForURL(/\?tab=leaderboard$/);
  await page.goto(url(`/assignments/${assignment.id}`));
  await page.locator(`main a[href="/classes/${room.id}?tab=assignments"]`).click();
  await see(page, "main .assignment-list");
  await page.goto(url(`/classes/${room.id}?tab=nonsense`));
  await see(page, "main .tabs");
  assert.equal(await selected(), tabName("lessons"));
  await student.goto(url("/classes?tab=public"));
  await student.locator("main .class-card").first().click();
  await see(student, "main .lesson-list");
  await student.goto(url(`${new URL(student.url()).pathname}?tab=members`));
  await see(student, "main .lesson-list");
  step("class tabs");

  // UI-08: missing records say so and lead back; no Retry.
  for (const [path, kind] of [["classes", "class"], ["lessons", "lesson"], ["assignments", "assignment"], ["puzzles", "puzzle"]]) {
    await student.goto(url(`/${path}/999999`));
    await student.locator("main .not-found h1").filter({ hasText: t(`notFound.${kind}`) }).waitFor();
    assert.equal(await button(student, "common.retry").count(), 0);
    await noOverflow(student, `missing ${kind}`);
    await student.locator("main .not-found a").click();
    await student.waitForURL((address) => address.pathname === (path === "lessons" ? "/classes" : `/${path}`));
  }
  step("missing records");

  // UI-09: on a phone the actions of every row are on screen.
  await student.goto(url("/premium"));
  await post(student, "/plan/upgrade/");
  await post(student, `/join/${room.join_code}/`);
  for (const [width, h] of [[390, 844], [360, 800]]) {
    await size(page, width, h);
    for (const path of [`/classes/${room.id}?tab=members`, "/admin/users", "/admin/classes", "/admin/lessons", "/admin/puzzles", "/admin/teacher-requests", "/leaderboard", `/classes/${room.id}?tab=leaderboard`]) {
      await page.goto(url(path));
      await page.locator("main h1").waitFor();
      await page.waitForTimeout(400);
      await noOverflow(page, `${path} at ${width}`);
      const hidden = await page.locator("main table.stack").evaluateAll((tables, width) =>
        tables.flatMap((table) => [
          ...(table.parentElement.scrollWidth - table.parentElement.clientWidth > 1 ? ["scrolls"] : []),
          ...[...table.querySelectorAll("button, a")]
            .filter((el) => el.getBoundingClientRect().right > width + 1)
            .map((el) => el.textContent),
        ]), width);
      assert.deepEqual(hidden, [], `${lang}: ${path} at ${width} hides actions`);
    }
  }
  await page.goto(url(`/classes/${room.id}?tab=members`));
  await button(page, "classes.accept").waitFor();
  await size(page, 1366, 768);
  step("phone tables");
};
