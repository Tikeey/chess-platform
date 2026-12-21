// D04-03: the same test puzzle in two tabs. The mode follows the attempt the server gives,
// not the one the page was opened for. Part of the practice suite (called from mode.cjs).
const assert = require("node:assert/strict");

module.exports = async ({ register, tag, step, submit, move, solve, see, btn, goto, t, base, moves }) => {
  const json = (p, api) => p.evaluate((api) => fetch(`/api${api}`).then((r) => r.json()), api);
  const p = await register(`${tag}tabs`);
  await p.locator("input[value=rules]").check();
  await p.locator("input[value=tactics]").check();
  await submit(p);
  await see(p, ".onboarding-steps a");
  const tasks = (await json(p, "/onboarding/")).test.tasks;
  const answer = (task) => moves.get(task.title.split("#").pop());
  const snapshot = async () => {
    const state = await json(p, "/onboarding/");
    return { results: state.test.tasks.map((item) => item.result), rating: (await json(p, "/auth/me/")).user.rating };
  };
  // A legal move that is neither the answer nor a checkmate.
  const wrongMove = (tab, task) =>
    tab.evaluate(
      async ([id, right]) => {
        const { Chess } = await import("/@id/chess.js");
        const { position_fen } = await (await fetch(`/api/puzzles/${id}/`)).json();
        const found = new Chess(position_fen)
          .moves({ verbose: true })
          .find((m) => !m.san.includes("#") && !m.promotion && m.from + m.to !== right.slice(0, 4));
        return found.from + found.to;
      },
      [task.id, answer(task)[0]],
    );
  async function open(tab, task, mode) {
    await goto(tab, `/puzzles/${task.id}?onboarding=1`);
    await see(tab, ".puzzle-board .board [data-square]");
    await see(tab, `.puzzle-fact.is-${mode}`);
  }
  async function second(task) {
    const tab = await p.context().newPage();
    tab.setDefaultTimeout(12000);
    await open(tab, task, "test");
    return tab;
  }
  async function isRetry(tab) {
    await see(tab, ".puzzle-fact.is-unrated");
    assert.equal(await tab.locator(".puzzle-fact.is-test").count(), 0);
    await tab.getByText(t("puzzles.retryNotRated"), { exact: true }).waitFor();
    assert.equal(await tab.getByText(t("onboarding.countsForStart"), { exact: true }).count(), 0);
    assert.equal(await tab.locator('.puzzle-result a[href="/onboarding"]').count(), 0);
    await btn(tab.locator(".puzzle-result"), "puzzles.next").waitFor();
    await btn(tab.locator(".puzzle-result"), "puzzles.retry").waitFor();
  }

  // A rated puzzle outside the running test says so before the move; nothing is written.
  const other = [1, 2, 3, 4].find((id) => !tasks.some((task) => task.id === id));
  await goto(p, `/puzzles/${other}`);
  await p.locator(".puzzle-result").getByText(t("errors.onboarding_in_progress")).waitFor();
  assert.equal((await json(p, `/puzzles/${other}/`)).attempt, null);

  // Solved in the first tab, a wrong move in the second.
  await open(p, tasks[0], "test");
  let tab = await second(tasks[0]);
  const wrong = await wrongMove(tab, tasks[0]);
  await solve(p);
  await p.getByText(t("onboarding.countsForStart"), { exact: true }).waitFor();
  let before = await snapshot();
  await move(tab, wrong);
  await see(tab, ".puzzle-status.failed");
  await isRetry(tab);
  assert.deepEqual(await snapshot(), before);
  await tab.close();

  // Failed in the first tab, solved in the second, where reading the mode fails.
  await open(p, tasks[1], "test");
  tab = await second(tasks[1]);
  await move(p, await wrongMove(p, tasks[1]));
  await see(p, ".puzzle-status.failed");
  await p.locator('.puzzle-result a[href="/onboarding"]').waitFor();
  before = await snapshot();
  const sent = { attempts: 0, moves: 0 };
  tab.on("request", (r) => {
    if (r.method() !== "POST") return;
    if (r.url().endsWith("/attempts/")) sent.attempts++;
    if (r.url().endsWith("/moves/")) sent.moves++;
  });
  const api = "**/api/onboarding/";
  await tab.route(api, (route) =>
    route.fulfill({ status: 500, headers: { "x-e2e-injected": "1" }, contentType: "text/plain", body: "boom" }),
  );
  await move(tab, answer(tasks[1])[0]);
  await btn(tab, "puzzles.syncBoard").and(tab.locator(":enabled")).waitFor();
  assert.equal(await tab.locator(".puzzle-fact.is-test, .puzzle-fact.is-rated, .puzzle-fact.is-unrated").count(), 0, "a mode without an answer");
  assert.equal(await tab.locator(".puzzle-status.correct, .puzzle-status.solved, .puzzle-status.failed").count(), 0);
  assert.deepEqual(sent, { attempts: 1, moves: 0 }, "the move was replayed or sent unidentified");
  await tab.unroute(api);
  await btn(tab, "puzzles.syncBoard").click();
  await see(tab, ".puzzle-fact.is-unrated");
  await solve(tab);
  await isRetry(tab);
  assert.equal(sent.attempts, 1, "a duplicate attempt");
  assert.deepEqual(await snapshot(), before);
  await tab.close();

  // The genuine last attempt keeps its verdict when the answer to its final move is lost.
  await open(p, tasks[2], "test");
  const solution = answer(tasks[2]);
  let posts = 0;
  await p.route("**/attempts/*/moves/", async (route) => {
    posts++;
    if (posts < solution.length) return route.continue();
    await route.fetch(); // the server has it
    await route.fulfill({ status: 500, headers: { "x-e2e-injected": "1" }, contentType: "text/plain", body: "lost" });
  });
  for (const uci of solution) {
    await move(p, uci);
    await p.waitForTimeout(800);
  }
  await p.getByText(t("puzzles.synced"), { exact: true }).waitFor();
  await see(p, ".puzzle-status.solved");
  await see(p, ".puzzle-fact.is-test");
  await p.getByText(t("onboarding.countsForStart"), { exact: true }).waitFor();
  await p.locator('.puzzle-result a[href="/onboarding"]').waitFor();
  assert.equal(posts, solution.length, "a move was replayed");
  await p.unroute("**/attempts/*/moves/");
  assert.deepEqual((await snapshot()).results, ["solved", "failed", "solved"]);
  assert.equal((await snapshot()).rating, 1300, "one rating event for one mistake");
  step("two tabs: both outcomes, failed mode read, lost final answer");
};
