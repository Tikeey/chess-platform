// D04-01: the puzzle mode comes from the server, not from the way in. Part of the practice suite.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const moves = new Map(
  fs
    .readFileSync(path.join(__dirname, "../../backend/apps/puzzles/fixtures/lichess_puzzles.csv"), "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const [id, , list] = line.split(",");
      return [id, list.split(" ").slice(1).filter((_, i) => i % 2 === 0)];
    }),
);

module.exports = async ({ register, fresh, tag, btn, step, submit, move, solve, see, goto, t, base }) => {
  const json = (p, api) => p.evaluate((api) => fetch(`/api${api}`).then((r) => r.json()), api);
  const send = (p, api, method, body) =>
    p.evaluate(
      async ([api, method, body]) => {
        await fetch("/api/csrf/");
        const token = document.cookie.match(/csrftoken=([^;]+)/)[1];
        const r = await fetch(`/api${api}`, {
          method,
          headers: { "Content-Type": "application/json", "X-CSRFToken": token },
          body: body && JSON.stringify(body),
        });
        if (!r.ok) throw new Error(`${api} ${r.status}`);
        return r.status === 204 ? null : r.json();
      },
      [api, method, body],
    );
  const watch = (p) => {
    const seen = { attempts: 0, reads: 0 };
    p.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/attempts/")) seen.attempts++;
      if (r.method() === "GET" && r.url().endsWith("/api/onboarding/")) seen.reads++;
    });
    return seen;
  };
  const backToTest = (p) => p.locator(".puzzle-head").getByRole("link", { name: `← ${t("onboarding.backToTest")}`, exact: true });
  async function shows(p, mode) {
    await see(p, ".puzzle-board .board [data-square]");
    await see(p, `.puzzle-fact.is-${mode}`);
    assert.equal(await p.locator(".puzzle-fact.is-test, .puzzle-fact.is-rated, .puzzle-fact.is-unrated").count(), 1);
  }

  // A fresh account with a test link: an ordinary rated puzzle with its warning.
  const fake = await register(`${tag}flag`);
  await see(fake, ".onboarding-form"); // its own read of the test is over
  const ordinary = watch(fake);
  await goto(fake, "/puzzles/1?onboarding=1");
  await shows(fake, "rated");
  await see(fake, ".rated-warning");
  assert.equal(await backToTest(fake).count(), 0);
  assert.deepEqual(ordinary, { attempts: 0, reads: 0 }, "an ordinary puzzle reads and writes nothing extra");
  // The attempt closes placement; the link must not turn into a way back to a test.
  await move(fake, "f8f7");
  await see(fake, ".puzzle-status.failed");
  await see(fake, '.puzzle-board[aria-busy="false"]');
  assert.equal(await backToTest(fake).count(), 0);
  await see(fake, '.puzzle-head a[href="/puzzles"]');
  step("stale test link on a fresh account, before and after the rated move");

  // A running test: the same puzzle from search, a class link or after a reload is a test puzzle.
  const p = await register(`${tag}mode`);
  await p.locator("input[value=rules]").check();
  await p.locator("input[value=tactics]").check();
  await submit(p);
  await see(p, ".onboarding-steps a");
  const rating = (await json(p, "/auth/me/")).user.rating;
  const tasks = (await json(p, "/onboarding/")).test.tasks;
  const lichess = (task) => task.title.split("#").pop();
  // The longest one, so that a reload in the middle of it is possible when the draw allows.
  const task = [...tasks].sort((a, b) => moves.get(lichess(b)).length - moves.get(lichess(a)).length)[0];
  const seen = watch(p);

  // A slow and then a failed read: no board until the mode is known.
  const api = "**/api/onboarding/";
  let release;
  await p.route(api, async (route) => {
    await new Promise((done) => (release = done));
    await route.fulfill({ status: 500, headers: { "x-e2e-injected": "1" }, contentType: "text/plain", body: "boom" });
  });
  await goto(p, `/search?q=${lichess(task)}`);
  await p.locator(`main a[href="/puzzles/${task.id}"]`).click();
  try {
    for (let i = 0; !release; i++) {
      assert.ok(i < 200, "the test was never read");
      await p.waitForTimeout(50);
    }
    assert.equal(await p.locator(".puzzle-board, .puzzle-fact").count(), 0, "a board before the mode is known");
  } finally {
    release?.(); // never leave a request held after a failure
  }
  await see(p, "main .load-error");
  assert.equal(await p.locator(".puzzle-board, .puzzle-fact").count(), 0);
  await p.unroute(api);
  await btn(p.locator("main"), "common.retry").click();
  await shows(p, "test");
  assert.equal(await p.locator(".rated-warning").count(), 0);
  await backToTest(p).waitFor();
  assert.equal((await json(p, `/puzzles/${task.id}/`)).attempt, null);
  assert.equal(seen.attempts, 0, "opening created an attempt");

  // A read that is overtaken by leaving the page changes nothing.
  await p.route(api, async (route) => {
    await new Promise((done) => setTimeout(done, 1200));
    await route.continue().catch(() => {});
  });
  await goto(p, `/puzzles/${task.id}`);
  await p.locator('header a[href="/puzzles"], nav a[href="/puzzles"]').first().click();
  await see(p, "tbody tr");
  await p.waitForTimeout(1500);
  assert.equal(await p.locator(".puzzle-play").count(), 0);
  await p.unroute(api);

  // Class context keeps its way back.
  await goto(p, `/puzzles/${task.id}?assignment=999999`);
  await shows(p, "test");
  await see(p, '.puzzle-head a[href="/assignments/999999"]');
  step("test puzzle from search: slow, failed, superseded read, class link");

  // A page that was opened before the test started learns the mode from the first move.
  const detail = `**/api/puzzles/${task.id}/`;
  // (The development build reads twice, so the old answer is kept until the page is shown.)
  await p.route(detail, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), is_rated: true, placement_available: true } });
  });
  await goto(p, `/puzzles/${task.id}`);
  await shows(p, "rated");
  await p.unroute(detail);
  const solution = moves.get(lichess(task));
  const attempts = seen.attempts;
  if (solution.length > 1) {
    await move(p, solution[0]);
    await see(p, ".puzzle-status.correct");
    await shows(p, "test");
    await see(p, '.puzzle-board[aria-busy="false"]');
    await p.reload();
    await shows(p, "test");
    await backToTest(p).waitFor();
    for (const uci of solution.slice(1)) {
      await move(p, uci);
      await p.waitForTimeout(700);
    }
  } else {
    await move(p, solution[0]);
  }
  await see(p, ".puzzle-status.solved");
  await shows(p, "test");
  await p.getByText(t("onboarding.countsForStart"), { exact: true }).waitFor();
  await p.locator('.puzzle-result a[href="/onboarding"]').waitFor();
  assert.equal(await btn(p.locator(".puzzle-result"), "puzzles.retry").count(), 0);
  assert.equal(seen.attempts, attempts + 1, "one attempt");
  const state = await json(p, "/onboarding/");
  assert.equal(state.test.tasks.find((item) => item.id === task.id).result, "solved");
  assert.equal((await json(p, "/auth/me/")).user.rating, rating, "Elo changed during placement");

  // Opened again it is a genuine retry, whatever the link says.
  await goto(p, `/puzzles/${task.id}?onboarding=1`);
  await shows(p, "unrated");
  await backToTest(p).waitFor();
  await solve(p);
  await p.getByText(t("puzzles.retryNotRated"), { exact: true }).waitFor();
  await btn(p.locator(".puzzle-result"), "puzzles.retry").waitFor();
  assert.equal((await json(p, "/auth/me/")).user.rating, rating);
  assert.equal((await json(p, "/onboarding/")).test.tasks.filter((item) => item.result).length, 1);
  step(`test move, ${solution.length > 1 ? "reload, " : ""}finish, later retry`);

  // A teacher's puzzle is never a test puzzle and needs no test read.
  const teacher = await fresh();
  await goto(teacher, "/login");
  await see(teacher, "#login");
  await send(teacher, "/auth/login/", "POST", { login: "teacher", password: "demo-teacher-2026" });
  const own = await send(teacher, "/puzzles/", "POST", {
    title: `${tag} mode`,
    difficulty: 900,
    position_fen: "6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1",
    solution: "b1b8",
    themes: "mate",
  });
  const reads = seen.reads;
  await goto(p, `/puzzles/${own.id}?onboarding=1`);
  await shows(p, "unrated");
  assert.equal(seen.reads, reads);
  assert.equal(await p.locator(".rated-warning").count(), 0);
  await send(teacher, `/puzzles/mine/${own.id}/`, "DELETE");
  step("teacher puzzle during the test");
  await require("./tabs.cjs")({ register, tag, step, submit, move, solve, see, btn, goto, t, base, moves });
};
