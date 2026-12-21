// D04-02: one truthful status while each move is judged. Part of the network suite.
const assert = require("node:assert/strict");

module.exports = async ({ register, btn, step, move, goto, see, t }) => {
  const p = await register(`fb${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`);
  await btn(p, "onboarding.skip").click();
  await p.waitForURL("**/");
  await goto(p, "/puzzles/1");
  await see(p, ".board");
  const json = (api) => p.evaluate((api) => fetch(`/api${api}`).then((r) => r.json()), api);
  const status = p.locator(".puzzle-status");
  const text = (key) => status.getByText(t(key), { exact: true });
  const me = (await json("/auth/me/")).user;
  let release;
  let sent = 0;
  await p.route("**/attempts/*/moves/", async (route) => {
    sent++;
    await new Promise((done) => (release = done));
    await route.continue();
  });

  // Holds one move and checks that the only thing said is that it is being checked.
  async function held(uci) {
    release = undefined;
    await move(p, uci);
    await text("puzzles.checking").waitFor();
    assert.deepEqual(await status.evaluate((e) => [...e.classList].sort()), ["in_progress", "puzzle-status"]);
    assert.equal(await status.getAttribute("aria-live"), "polite");
    assert.equal((await status.innerText()).trim(), t("puzzles.checking"));
    assert.equal(await p.locator(".puzzle-board").getAttribute("aria-busy"), "true");
    for (let i = 0; !release; i++) {
      assert.ok(i < 200, "the move was never sent");
      await p.waitForTimeout(50);
    }
    release();
  }

  try {
    await held("f8h8");
    // Judged right, the reply not yet on the board.
    await text("puzzles.waiting").waitFor();
    await text("puzzles.correct").waitFor();
    await see(p, '.puzzle-board[aria-busy="false"]');
    await text("puzzles.keepGoing").waitFor();
    await held("h8g8"); // legal and wrong
    await see(p, ".puzzle-status.failed");
    await see(p, '.puzzle-board[aria-busy="false"]');
    assert.equal(await text("puzzles.correct").count(), 0);
    assert.match(await p.locator(".puzzle-delta span").innerText(), /^-\d+$/);
    assert.equal(sent, 2);
    const after = (await json("/auth/me/")).user;
    const delta = Number(await p.locator(".puzzle-delta span").innerText());
    assert.equal(after.rating, me.rating + delta, "exactly one rating change");
    step("held moves: checking only, then the real verdict, one rating change");
  } finally {
    release?.(); // never leave a request held after a failure
  }
};
