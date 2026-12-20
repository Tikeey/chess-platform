// Regression checks and measurements for the adaptive layout (UI_FIXES_STAGE_2_2.md):
// header and menu, board and result, promotion, class tabs, missing records, phone tables.
// Uses the admin session from run.cjs and creates its own users, class and puzzle.
const assert = require("node:assert/strict");

const PROMOTION_FILE = { ru: "e", kk: "d", en: "c" }; // a teacher cannot create a duplicate

module.exports = async ({ page, register, tag, lang, t, base, step, see, move, solve }) => {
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

  const student = await register(tag);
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
  await page.locator(".account-name").click();
  await see(page, "#account-panel a[href='/profile']");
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
    const covered = await page.locator(".results-table").evaluate((table) => {
      const hidden = [];
      for (const tr of table.tBodies[0].rows) {
        for (const cell of [...tr.cells].slice(1)) {
          cell.scrollIntoView({ block: "center", inline: "end" });
          const box = cell.getBoundingClientRect();
          // Both edges: a partly covered cell cannot be read either.
          for (const x of [box.left + 3, box.right - 3]) {
            if (!cell.contains(document.elementFromPoint(x, box.top + box.height / 2)))
              hidden.push(`row ${tr.rowIndex} cell ${cell.cellIndex}`);
          }
        }
      }
      return hidden;
    });
    assert.deepEqual(covered, [], `${lang}: results cannot be read at ${width}`);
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
