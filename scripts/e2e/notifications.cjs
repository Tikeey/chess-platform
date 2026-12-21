const assert = require("node:assert/strict");

module.exports = async ({ login, tag, t, goto, see, fill, submit, tab, step }) => {
  const teacher = await login("teacher");
  const student = await login("aigerim", "demo-student-2026");
  await goto(teacher, "/classes");
  await teacher.getByRole("link", { name: /Chess club: group A/ }).first().click();
  await tab(teacher, "classes.tabs.assignments").click();
  await teacher.locator('a[href$="/assignments/new"]').click();
  await fill(teacher, { title: tag, "puzzle-search": "006pe" });
  await teacher.locator(".picker-results button").first().click();
  await submit(teacher);
  await see(teacher, ".results-table tbody tr");
  const url = teacher.url();
  for (const width of [320, 390, 1366]) {
    await student.setViewportSize({ width, height: 768 });
    await student.locator(".bell").click();
    await see(student, ".notice.fresh");
    const panel = await student.locator(".inbox-panel").boundingBox();
    assert.ok(panel.x >= 0 && panel.x + panel.width <= width, JSON.stringify(panel));
    assert.equal(await student.locator(".inbox-head strong").innerText(), t("inbox.title"));
    if (width !== 1366) await student.keyboard.press("Escape");
  }
  await student.locator(".notice.fresh").filter({ hasText: tag }).click();
  await student.waitForURL(url);
  await student.reload();
  await student.locator(".bell").click();
  await student.locator(".notice:not(.fresh)").filter({ hasText: tag }).waitFor();
  step("assignment received, opened and read after reload");
};
