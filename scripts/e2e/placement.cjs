// The home page while the placement test is running (Design 01.1, D01-01).
// Part of the practice suite: it creates its own students.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Lichess id -> the student's first move.
const firstMove = new Map(
  fs
    .readFileSync(path.join(__dirname, "../../backend/apps/puzzles/fixtures/lichess_puzzles.csv"), "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const [id, , moves] = line.split(",");
      return [id, moves.split(" ")[1]];
    }),
);

module.exports = async ({ register, tag, btn, step, submit, move, solve, see, t, base }) => {
  const url = (p) => base + p;
  const json = (p, api) => p.evaluate((api) => fetch(`/api${api}`).then((r) => r.json()), api);
  const hero = (p) => p.locator(".club-hero");
  // The stage (0 questions, 1 puzzles, 2 result), the finished count, and no overflow on a phone.
  async function stage(p, current, done) {
    await p.locator(".stages [aria-current=step]").waitFor();
    assert.deepEqual(await p.locator(".stages li").evaluateAll((items) => items.map((li) => li.className)), ["done", "done", "done"].map((_, i) => (i < current ? "done" : i === current ? "current" : "")));
    if (done !== undefined) assert.equal(await p.locator(".onboarding-progress").innerText(), t("onboarding.progress").replace("{{done}}", done));
    const size = p.viewportSize();
    for (const width of [320, 390]) {
      await p.setViewportSize({ width, height: 800 });
      await p.waitForTimeout(200); // the header changes with the width
      const wide = await p.evaluate(() =>
        [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().right > innerWidth + 1).map((el) => el.tagName + "." + el.getAttribute("class")).slice(0, 8),
      );
      assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, `overflow at ${width}, stage ${current}: ${wide}`);
    }
    await p.setViewportSize(size);
  }
  const testLink = (p, key) => hero(p).getByRole("link", { name: t(key), exact: true });
  const practice = (p) => hero(p).locator("button.club-cta, button.club-secondary");
  const taskLinks = (p) => p.locator(".onboarding-steps a").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  const posts = [];
  const watch = (p) => p.on("request", (r) => r.method() === "POST" && posts.push(new URL(r.url()).pathname));

  async function home(p) {
    await p.goto(url("/"));
    await hero(p).locator(".club-cta, .load-error").first().waitFor();
  }
  async function startTest(p) {
    await p.goto(url("/onboarding"));
    await p.locator("input[value=rules]").check();
    await p.locator("input[value=tactics]").check();
    await submit(p);
    await see(p, ".onboarding-steps a");
    return (await json(p, "/onboarding/")).test.tasks.map((task) => task.id);
  }
  async function running(p, when) {
    await testLink(p, "home.continueTest").waitFor();
    assert.equal(await practice(p).count(), 0, `practice is offered during the test, ${when}`);
  }

  // A legal move that is neither the answer nor a checkmate.
  async function failPuzzle(p) {
    await see(p, ".puzzle-board .board [data-square]");
    const lichess = (await p.locator(".puzzle h1").innerText()).split("#").pop();
    const id = new URL(p.url()).pathname.split("/").pop();
    const wrong = await p.evaluate(
      async ([id, answer]) => {
        const { Chess } = await import("/@id/chess.js");
        const { position_fen } = await (await fetch(`/api/puzzles/${id}/`)).json();
        const move = new Chess(position_fen)
          .moves({ verbose: true })
          .find((m) => !m.san.includes("#") && !m.promotion && m.from + m.to !== answer.slice(0, 4));
        return move.from + move.to;
      },
      [id, firstMove.get(lichess)],
    );
    await move(p, wrong);
    await see(p, ".puzzle-status.failed");
  }

  // Start, leave, reload and come back: the same three puzzles, no practice.
  const p = await register(`${tag}run`);
  watch(p);
  const tasks = await startTest(p);
  assert.equal(tasks.length, 3);
  await stage(p, 1, 0);
  await home(p);
  await running(p, "after the start");
  await p.reload();
  await running(p, "after a reload");
  await testLink(p, "home.continueTest").click();
  await p.waitForURL(url("/onboarding"));
  await see(p, ".onboarding-steps a");
  await p.locator(".onboarding-steps a").first().click();
  await solve(p);
  await p.goto(url("/onboarding"));
  await see(p, ".onboarding-steps a");
  await p.reload();
  await stage(p, 1, 1);
  assert.equal(await p.locator(".onboarding-steps a").count(), 2); // any unfinished one
  await home(p);
  await running(p, "after one puzzle");
  assert.deepEqual((await json(p, "/onboarding/")).test.tasks.map((task) => task.id), tasks);

  // A rated puzzle reached by its address: refused, with the way back to the test.
  const other = [1, 2, 3, 4].find((id) => !tasks.includes(id));
  await p.goto(url(`/puzzles/${other}`));
  await see(p, ".puzzle-board .board [data-square]");
  const lichess = (await p.locator(".puzzle h1").innerText()).split("#").pop();
  const before = (await json(p, "/auth/me/")).user.rating;
  const refused = p.waitForResponse((r) => r.url().endsWith(`/puzzles/${other}/attempts/`));
  const sent = posts.length;
  await move(p, firstMove.get(lichess));
  const response = await refused;
  assert.equal(response.status(), 409);
  assert.equal((await response.json()).code, "onboarding_in_progress");
  await p.getByText(t("errors.onboarding_in_progress"), { exact: true }).waitFor();
  const back = p.locator(".puzzle-result").getByRole("link", { name: t("home.continueTest"), exact: true });
  await back.waitFor();
  assert.equal((await json(p, `/puzzles/${other}/`)).attempt, null, "no attempt was created");
  assert.equal((await json(p, "/auth/me/")).user.rating, before, "Elo changed on a refused move");
  assert.deepEqual(posts.slice(sent), [`/api/puzzles/${other}/attempts/`], "nothing else was written");
  await back.focus();
  await p.keyboard.press("Enter");
  await p.waitForURL(url("/onboarding"));
  step("test running: home, reload, resume, direct puzzle refused");

  // The state cannot be read, or is slow: nothing that would be refused is offered.
  const api = "**/api/onboarding/";
  await p.route(api, (route) =>
    route.fulfill({ status: 500, headers: { "x-e2e-injected": "1" }, contentType: "text/plain", body: "boom" }),
  );
  await home(p);
  await hero(p).locator(".load-error").waitFor();
  assert.equal(await practice(p).count(), 0);
  assert.equal(await testLink(p, "home.openTest").getAttribute("href"), "/onboarding");
  await p.unroute(api);
  await btn(hero(p), "common.retry").click();
  await running(p, "after Retry");
  const slow = async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue().catch(() => {});
  };
  await p.route(api, slow);
  await p.goto(url("/"));
  await hero(p).waitFor();
  assert.equal(await hero(p).locator(".club-cta, .club-secondary").count(), 0, "an action before the answer");
  await running(p, "after a slow answer");

  // An answer that arrives after logging out does not bring the user back.
  await p.goto(url("/"));
  await hero(p).waitFor();
  await p.locator(".account-name").click();
  await btn(p, "auth.logout").click();
  await see(p, ".guest-home");
  await p.waitForTimeout(1800);
  assert.equal(await p.locator(".account-name").count(), 0);
  assert.equal(await p.locator(".guest-home").count(), 1);
  await p.unroute(api);
  step("test state: failure, retry, delay, logout");

  // Skipped, then started: the same rules. Finishing brings the usual hero.
  const q = await register(`${tag}skip`);
  // The questions by keyboard: nothing to start until both are answered.
  await stage(q, 0);
  const start = btn(q, "onboarding.start");
  await q.locator("input[value=new]").focus();
  await q.keyboard.press("ArrowDown");
  assert.ok(await q.locator("input[value=rules]").isChecked());
  assert.ok(await start.isDisabled());
  await q.keyboard.press("Tab");
  await q.keyboard.press("Space");
  assert.ok(await start.isEnabled());
  await btn(q, "onboarding.skip").click();
  await q.waitForURL(url("/"));
  await testLink(q, "onboarding.takeTest").waitFor();
  assert.equal(await practice(q).count(), 1, "a skipped test keeps practice");
  const later = await startTest(q);
  await home(q);
  await running(q, "after a skip");
  await testLink(q, "home.continueTest").click();
  for (let i = 0; i < 3; i++) {
    await q.locator(".onboarding-steps a").first().click();
    // The last one is answered wrongly: one mistake, counted once.
    if (i < 2) await solve(q);
    else await failPuzzle(q);
    await q.locator('.actions a[href="/onboarding"]').click();
    if (i < 2) {
      await home(q);
      await running(q, `after ${i + 1} puzzles`);
      await testLink(q, "home.continueTest").click();
    }
  }
  await see(q, ".onboarding-result");
  await stage(q, 2);
  assert.equal(await q.locator(".onboarding-result .big-number").innerText(), "1300");
  assert.ok((await q.locator(".onboarding-result").innerText()).includes(t("onboarding.resultMistakes").replace("{{count}}", 1)));
  assert.deepEqual((await json(q, "/onboarding/")).test.tasks.map((task) => task.id), later);
  const reads = [];
  q.on("request", (r) => r.url().endsWith("/api/onboarding/") && reads.push(r.url()));
  await home(q);
  await hero(q).getByRole("button", { name: t("puzzles.next"), exact: true }).waitFor();
  assert.equal(await q.locator(".club-hero.is-placement").count(), 0);
  assert.ok(!(await q.locator(".club-level").innerText()).includes(t("levels.unknown")));
  assert.deepEqual(reads, [], "a finished account does not read the test");
  step("skip, start, finish: the usual hero");

  // Any order: the hard puzzle, then the easy one, then the medium one.
  const r = await register(`${tag}order`);
  const ordered = await startTest(r);
  assert.equal(await r.locator(".onboarding-steps a").count(), 3);
  for (const [done, index] of [[0, 2], [1, 0], [2, 1]]) {
    await r.locator(`.onboarding-steps a[href="/puzzles/${ordered[index]}?onboarding=1"]`).click();
    if (index === 2) await failPuzzle(r);
    else await solve(r);
    await r.locator('.actions a[href="/onboarding"]').click();
    if (done < 2) {
      await r.locator(".onboarding-steps a").first().waitFor();
      await r.reload();
      await stage(r, 1, done + 1);
      assert.deepEqual((await json(r, "/onboarding/")).test.tasks.map((task) => task.id), ordered);
    }
  }
  await see(r, ".onboarding-result");
  assert.equal(await r.locator(".onboarding-result .big-number").innerText(), "1300");
  step("placement in the order hard, easy, medium");
};
