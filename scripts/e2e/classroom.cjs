const assert = require("node:assert/strict");
module.exports = async ({
  register,
  tag,
  btn,
  tab,
  step,
  submit,
  move,
  goto,
  see,
  fill,
  login,
  mobile,
  t,
  base,
}) => {
  const p = await login("teacher");
  await goto(p, "/puzzles/new");
  await fill(p, { title: tag + " promotion", position_fen: "invalid", solution: "a7a8q" });
  await submit(p);
  await p.getByText(t("errors.invalid_fen"), { exact: true }).first().waitFor();
  await fill(p, { position_fen: "7k/P7/8/8/8/8/8/6K1 w - - 0 1" });
  await submit(p);
  await see(p, ".puzzle h1");
  await move(p, "a7a8q");
  await see(p, ".puzzle-status.solved");
  await goto(p, "/puzzles/mine");
  const own = p.locator("tbody tr").filter({ hasText: tag });
  await own.waitFor();
  await mobile(p);
  await own.locator('a[href^="/puzzles/mine/"]').click();
  await fill(p, { title: tag + " edited" });
  await submit(p);
  await own.filter({ hasText: "edited" }).locator("button.danger").click();
  await own.waitFor({ state: "detached" });
  step("teacher puzzle CRUD, invalid FEN, promotion");
  await goto(p, "/classes/new");
  await fill(p, { title: tag, description: "Browser rehearsal" });
  await submit(p);
  const code = p.locator(".join-code");
  const old = await code.innerText();
  const url = p.url();
  await p.locator('a[href$="/edit"]').click();
  await fill(p, { description: "Revised " + tag });
  await submit(p);
  await p.getByText("Revised " + tag, { exact: true }).waitFor();
  await btn(p, "classes.regenerate").click();
  await p.waitForFunction((old) => document.querySelector(".join-code")?.innerText !== old, old);
  const invite = await code.innerText();
  const s = await register(tag, "/join/" + invite);
  await goto(s, "/join/" + old);
  await s.getByText(t("errors.join_code_invalid"), { exact: true }).waitFor();
  await goto(s, "/classes?tab=private");
  const card = s.locator("a.class-card.locked").filter({ hasText: tag });
  assert.ok((await card.locator(".class-card-action").innerText()).includes(t("classes.card.howToJoin")));
  await card.click();
  await see(s, ".class-head");
  assert.equal(await s.locator(".lesson-list, .assignment-list, .join-code, main .tabs").count(), 0);
  await s.getByRole("link", { name: t("join.getPremium") }).click();
  await btn(s, "premium.upgrade").click();
  await btn(s, "join.request").click();
  await btn(s, "join.withdraw").click();
  await btn(s, "join.request").waitFor();
  await goto(s, "/classes");
  await fill(s, { "join-code": invite.toLowerCase() });
  await submit(s);
  await btn(s, "join.request").click();
  await btn(s, "join.withdraw").waitFor();
  await goto(s, "/classes?tab=private");
  assert.ok((await card.locator(".class-card-action").innerText()).includes(t("classes.card.viewRequest")));
  await goto(s, "/join/" + invite);
  await btn(s, "join.withdraw").waitFor();
  step("invite registration, premium, withdraw and reapply by code");
  const members = async () => {
    await p.goto(url);
    await p.locator(".tabs").first().getByRole("tab").last().click();
  };
  const act = async (key) =>
    p
      .locator("tr")
      .filter({ hasText: tag })
      .getByRole("button", { name: t("classes." + key), exact: true })
      .click();
  await members();
  await act("decline");
  await tab(p, "classes.memberStatus.rejected").click();
  await s.reload();
  await s.locator("main").getByText(t("join.retryLater").split("{{")[0], { exact: false }).waitFor();
  await act("accept");
  await tab(p, "classes.memberStatus.approved").last().click();
  await p.locator("tr").filter({ hasText: tag }).waitFor();
  await goto(s, "/premium");
  await btn(s, "premium.cancel").click();
  await btn(s, "premium.upgrade").waitFor();
  await s.goto(url);
  await tab(s, "classes.tabs.leaderboard").click();
  await s.locator("tbody tr").filter({ hasText: tag }).waitFor();
  step("decline, cooldown, approve, cancel plan, class ranking");
  await p.goto(url);
  await p.locator('a[href$="/lessons/new"]').click();
  await fill(p, { title: tag + " notes" });
  await p.locator("textarea").first().fill("**Practice**");
  await submit(p);
  await p.waitForURL(/\/lessons\/\d+$/);
  await s.goto(p.url());
  await btn(s, "lessons.markRead").click();
  await see(s, ".result-solved");
  await p.goto(url);
  await tab(p, "classes.tabs.assignments").click();
  await p.locator('a[href$="/assignments/new"]').click();
  await fill(p, { title: tag + " work", description: "Mate in two", "puzzle-search": "05VUp" });
  await p.locator(".picker-results button").first().click();
  await submit(p);
  await see(p, ".results-table tbody tr");
  // The teacher's results come before the list of puzzles.
  assert.ok((await p.locator(".results-table").boundingBox()).y < (await p.locator(".assignment .lesson-list").boundingBox()).y);
  const assignment = p.url();
  await goto(s, "/assignments");
  await s.getByRole("link", { name: tag + " work" }).click();
  const first = await s.locator(".lesson-list a").first().getAttribute("href");
  assert.equal(await s.getByRole("link", { name: t("lessons.solveNext"), exact: true }).getAttribute("href"), first);
  await s.locator(".lesson-list a").first().click();
  await see(s, ".board");
  await move(s, "f8f7");
  await see(s, ".puzzle-status.failed");
  await btn(s, "puzzles.retry").waitFor();
  assert.equal(await btn(s, "puzzles.showSolution").count(), 0);
  const rating = await s.locator(".account-name .rating").innerText();
  await btn(s, "puzzles.retry").click();
  await move(s, "f8h8");
  await see(s, ".puzzle-status.correct");
  await p.reload();
  await see(p, ".results-table .result-in_progress");
  await goto(s, "/puzzles");
  await s.getByRole("link", { name: t("puzzles.resumeAttempt") }).click();
  await move(s, "h8h7");
  await see(s, ".puzzle-status.solved");
  assert.equal(await s.locator(".account-name .rating").innerText(), rating);
  await s.goto(assignment);
  await see(s, ".alert.success");
  assert.equal(await s.getByRole("link", { name: t("lessons.solveNext"), exact: true }).count(), 0);
  await p.reload();
  await see(p, ".results-table .result-solved.retry");
  await mobile(p);
  step("lesson, homework, failed, locked solution, resume, class results, no duplicate Elo");
  await p.locator('a[href$="/edit"]').click();
  await fill(p, { title: tag + " late", due_at: "2024-01-01T10:00" });
  await submit(p);
  await p.getByText(t("errors.due_in_past"), { exact: true }).waitFor();
  await fill(p, { due_at: "2031-01-01T10:00" });
  await submit(p);
  await see(p, ".results-table");
  await s.reload();
  await s.getByRole("heading", { name: tag + " late" }).waitFor();
  await btn(p, "common.delete").click();
  await p.waitForURL(url + "?tab=assignments"); // back to the tab the assignment came from
  await members();
  await act("remove");
  await p.locator("tr").filter({ hasText: tag }).waitFor({ state: "detached" });
  await s.goto(url);
  await see(s, 'a[href^="/premium?"]');
  await btn(p, "common.delete").click();
  await p.waitForURL(base + "/classes");
  await goto(p, "/assignments");
  await p.getByRole("link", { name: "Homework 0: mate in one" }).click();
  await p.locator(".results-table").getByText("!", { exact: true }).first().waitFor();
  step("deadline edit, late mark, delete assignment, remove student and delete class");
};
