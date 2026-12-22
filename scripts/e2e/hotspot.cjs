// Only via the isolated runner on 127.0.0.1:15173.
const assert = require("node:assert/strict");

module.exports = async ({ login, tag, goto, see, fill, submit, tab, step, move, register, btn, t }) => {
  const admin = await login("admin");
  const teacher = await login("teacher");
  const student = await login("aigerim", "demo-student-2026");
  await student.setViewportSize({ width: 390, height: 844 });
  await goto(admin, "/admin");
  await see(admin, "main h1");
  await goto(student, "/assignments");
  await goto(teacher, "/classes");
  await teacher.getByRole("link", { name: /Chess club: group A/ }).first().click();
  const group = teacher.url();
  await admin.goto(group + "?tab=leaderboard");
  const rating = admin.locator(".class-standings tr").filter({ hasText: "aigerim" }).locator("strong");
  const before = await rating.innerText();
  await tab(teacher, "classes.tabs.assignments").click();
  await teacher.locator('a[href$="/assignments/new"]').click();
  await fill(teacher, { title: tag, "puzzle-search": "006pe" });
  await teacher.locator(".picker-results button").first().click();
  await teacher.waitForTimeout(2300);
  assert.equal(await teacher.locator("#title").inputValue(), tag);
  await submit(teacher);
  const sent = Date.now();
  await see(teacher, ".results-table tbody tr");
  step("teacher published assignment");
  await student.getByRole("link", { name: tag }).waitFor();
  await student.locator(".bell span").waitFor();
  step("assignment and bell visible after " + (Date.now() - sent) + " ms");
  await student.locator(".bell").click();
  await student.locator(".notice.fresh").filter({ hasText: tag }).click();
  await student.waitForURL(teacher.url());
  await student.locator(".lesson-list a").first().click();
  await move(student, "e7f5");
  await see(student, '.puzzle-board[aria-busy="false"] .board');
  await student.waitForTimeout(2300);
  await move(student, "f6g7");
  await see(student, ".puzzle-status.solved");
  const done = Date.now();
  step("student solved from notification");

  const row = teacher.locator(".results-table tbody tr").filter({ hasText: "aigerim" });
  await row.filter({ hasText: /1\s*\/\s*1/ }).waitFor();
  step("results visible after " + (Date.now() - done) + " ms");
  assert.match(await row.innerText(), /1\s*\/\s*1/);

  await rating.filter({ hasNotText: before }).waitFor();
  assert.equal(await rating.innerText(), await row.locator("td").nth(1).innerText());
  step("class ranking updated");
  step("teacher confirmed 1/1 and admin retained independent session");

  await goto(admin, "/admin/teacher-requests");
  const applicant = await register();
  await goto(applicant, "/profile");
  await applicant.locator("#message").fill(tag);
  await btn(applicant, "teacherRequest.submit").click();
  const application = admin.locator("tr").filter({ hasText: tag });
  await application.getByRole("button", { name: t("admin.teacherRequests.approve") }).click();
  await applicant.getByText(t("teacherRequest.alreadyTeacher"), { exact: true }).waitFor();
  step("teacher application and new role arrived without reload");

  await goto(teacher, "/classes");
  await teacher.getByRole("link", { name: /Chess club: group A/ }).first().click();
  await teacher.locator(".tabs").first().getByRole("tab").last().click();
  await teacher.locator("main .tabs").nth(1).getByRole("tab").first().click();
  await applicant.goto(group);
  await btn(applicant, "join.request").waitFor();
  await teacher.context().setOffline(true);
  await btn(applicant, "join.request").click();
  await btn(applicant, "join.withdraw").waitFor();
  await teacher.waitForTimeout(2200);
  await teacher.context().setOffline(false);
  const request = teacher.locator("tr").filter({ hasText: tag });
  await request.getByRole("button", { name: t("classes.accept"), exact: true }).click();
  await see(applicant, "main .tabs");
  step("membership request and approval arrived without reload");
};
