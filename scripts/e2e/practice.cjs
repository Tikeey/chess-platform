const assert = require("node:assert/strict");
module.exports = async (scene) => {
  const {
  register,
  tag,
  btn,
  tab,
  step,
  submit,
  move,
  solve,
  goto,
  see,
  fill,
  fresh,
  language,
  t,
  base,
  password,
  mobile,
  } = scene;
  const guest = await fresh();
  await goto(guest, "/");
  await language(guest);
  await mobile(guest);
  await guest.locator('main a[href="/login"]').click();
  await fill(guest, { login: tag, password });
  await submit(guest);
  await guest.getByText(t("errors.invalid_credentials"), { exact: true }).waitFor();
  const p = await register();
  await btn(p, "onboarding.skip").click();
  await p.waitForURL(base + "/");
  await p.locator('nav a[href="/puzzles"]').click();
  await see(p, "tbody tr");
  assert.ok((await p.locator("tbody a").first().innerText()).startsWith(t("puzzles.puzzle") + " #"));
  const first = await p.locator("tbody a").first().getAttribute("href");
  await btn(p, "common.next").click();
  await p.locator(".pager button").first().and(p.locator(":enabled")).waitFor();
  assert.notEqual(await p.locator("tbody a").first().getAttribute("href"), first);
  await btn(p, "common.previous").click();
  await p.locator("main select").selectOption("beginner");
  await see(p, "tbody tr");
  assert.ok((await p.locator("tbody td:nth-child(2)").allInnerTexts()).every((x) => Number(x) < 1200));
  // Opening a puzzle creates no attempt; the panel says that the first move will be rated.
  let attempts = 0;
  const countAttempts = (r) => r.method() === "POST" && r.url().includes("/attempts/") && attempts++;
  p.on("request", countAttempts);
  await goto(p, "/puzzles/1");
  await see(p, "[role=note]");
  await see(p, ".puzzle-fact.is-rated");
  await see(p, ".side-mark.white");
  assert.equal(attempts, 0);
  p.off("request", countAttempts);
  assert.ok((await p.locator(".puzzle h1").innerText()).startsWith(t("puzzles.puzzle") + " #"));
  await move(p, "f8f7");
  await see(p, ".puzzle-status.failed");
  assert.match(await p.locator(".puzzle-delta span").innerText(), /^-\d+$/);
  await btn(p, "puzzles.showSolution").click();
  await see(p, ".solution-moves");
  await see(p, '.solution-moves [aria-current="step"]');
  await goto(p, "/onboarding");
  await p.getByText(t("onboarding.unavailable"), { exact: true }).waitFor();
  await goto(p, "/puzzles");
  await tab(p, "puzzles.status.failed").click();
  await see(p, 'tbody a[href="/puzzles/1"]');
  await tab(p, "puzzles.status.new").click();
  await see(p, "tbody tr");
  assert.equal(await p.locator('tbody a[href="/puzzles/1"]').count(), 0);
  step("guest, invalid login, filters, paging, failed solution, placement cutoff");
  await btn(p, "puzzles.next").click();
  const urls = new Set();
  for (let i = 0; i < 9; i++) {
    await see(p, ".puzzle h1");
    urls.add(p.url());
    await solve(p);
    if (i < 8) {
      const old = p.url();
      await btn(p, "puzzles.next").click();
      await p.waitForURL((url) => url.href !== old);
    }
  }
  assert.equal(urls.size, 9);
  await goto(p, "/");
  await see(p, ".big-number");
  const rating = Number(await p.locator(".big-number").first().innerText());
  assert.ok(rating > 1500);
  await p.getByText(t("levels.advanced"), { exact: true }).first().waitFor();
  await goto(p, "/puzzles");
  await tab(p, "puzzles.status.solved").click();
  await see(p, "tbody .result-solved");
  assert.equal(await p.locator("tbody .result-solved").count(), 9);
  step("ten distinct rated tasks, next puzzle, calibration, solved filter");
  await require("./placement.cjs")(scene);
  await require("./mode.cjs")(scene);
};
