const assert = require("node:assert/strict");
const account = require("./account.cjs");
// Design 03: the card ahead of the lesson list points at the first unfinished lesson.
module.exports = async (context) => {
  const {
  register,
  tag,
  btn,
  step,
  submit,
  solve,
  goto,
  see,
  fill,
  login,
  mobile,
  password,
  t,
  } = context;
  const p = await register();
  await mobile(p);
  await p.locator("input[value=rules]").check();
  await p.locator("input[value=tactics]").check();
  await submit(p);
  for (let i = 0; i < 3; i++) {
    await p.locator(".onboarding-steps a").first().click();
    await solve(p);
    await p.locator('.actions a[href="/onboarding"]').click();
  }
  await see(p, ".onboarding-result");
  assert.match(await p.locator(".onboarding-result").innerText(), /1500/);
  step("placement 3/3");
  await goto(p, "/classes?tab=public");
  await p.locator("a.class-card").filter({ hasText: "Endgame essentials" }).click();
  await btn(p, "classes.joinCourse").click();
  await btn(p, "classes.leave").waitFor();
  const course = p.url();
  const lessons = await p.locator('a[href^="/lessons/"]').first();
  await lessons.waitFor();
  const links = await p.locator('.lesson-list a[href^="/lessons/"]').evaluateAll((nodes) => nodes.map((n) => n.pathname));
  assert.equal(await p.locator(".next-step a").getAttribute("href"), links[0]);
  assert.equal(await p.locator(".lesson-list .result-solved").count(), 0);
  for (const link of links) {
    await goto(p, link);
    await see(p, "main h1");
    const tasks = await p
      .locator('.lesson-list a[href*="?lesson="]')
      .evaluateAll((nodes) => nodes.map((n) => n.pathname + n.search));
    if (!tasks.length) {
      const read = p.locator("main button.button");
      if (await read.count()) await read.first().click();
    }
    for (const url of tasks) {
      await goto(p, url);
      await solve(p);
      await btn(p, "puzzles.showSolution").click();
      await see(p, ".solution-moves");
      await p.locator(".solution .row-actions button").last().click();
    }
  }
  await p.goto(course);
  await see(p, ".result-solved");
  await see(p, ".next-step.is-complete");
  assert.equal(await p.locator(".next-step a").count(), 0);
  assert.equal(await p.locator(".lesson-list .result-solved").count(), links.length);
  await mobile(p);
  await btn(p, "classes.leave").click();
  await btn(p, "classes.joinCourse").waitFor();
  step("public course, progress, solutions");
  await goto(p, "/leaderboard");
  await see(p, "tbody tr");
  await mobile(p);
  await p.locator(".header-search input").fill("Endgame essentials");
  await p.locator(".header-search input").press("Enter");
  await p.locator("main a.class-card").filter({ hasText: "Endgame essentials" }).waitFor();
  assert.equal(await p.locator(".tab-count").first().innerText(), "1");
  for (const [q, sel, index] of [
    ["05VUp", 'a[href^="/puzzles/"]', 1],
    ["teacher", ".teacher-head strong", 2],
  ]) {
    await p.locator("main input[type=search]").fill(q);
    if (q === "teacher") await p.locator("[role=tab]").last().click();
    await p
      .locator("main " + sel)
      .filter({ hasText: q })
      .first()
      .waitFor();
    assert.ok(Number(await p.locator(".tab-count").nth(index).innerText()) >= 1);
  }
  await p.locator("main input[type=search]").fill("xxyyzz98765");
  await p.waitForFunction(
    () => [...document.querySelectorAll(".tab-count")].filter((x) => x.textContent === "0").length === 3,
  );
  step("rankings, search x3 + empty");
  await goto(p, "/profile");
  await fill(p, { message: "Teaching trial" });
  await p.locator("form:has(#message) button").click();
  await see(p, ".status-pending");
  await fill(p, { current_password: password, new_password: password + "x" });
  await p.locator("form:has(#current_password) button").click();
  await see(p, ".alert.success");
  await p.locator(".account-name").click(); // log out is in the account menu
  await btn(p, "auth.logout").click();
  await see(p, 'header a[href="/login"]');
  const again = await login(tag + "@example.com", password + "x");
  await goto(again, "/admin");
  await again.getByText(t("errors.permission_denied"), { exact: true }).waitFor();
  step("profile, teacher application, changed password, email login, role guard");
  await account(context);
};
