// Design 03: class, lesson and assignment pages with the longest unbroken names, at every
// width and in both themes; contrast and keyboard focus of the new elements. Called by layout.cjs.
const assert = require("node:assert/strict");

module.exports = async ({ page, student, members, post, url, size, noOverflow, t, lang, tag, step }) => {
  const title = `${tag}-`.padEnd(120, "W");
  const room = await post(page, "/classes/", { title, description: "Unbroken".repeat(30), type: "private" });
  await post(student, `/join/${room.join_code}/`);
  const lesson = await post(page, `/classes/${room.id}/lessons/`, {
    title,
    content: "```fen\nnot a board\n```\n\n```fen\n8/8/8/4k3/8/4K3/8/8 w - - 0 1\n```",
    task_ids: [1, 2],
  });
  const assignment = await post(page, `/classes/${room.id}/assignments/`, {
    title,
    description: "",
    due_at: new Date(Date.now() + 7 * 864e5).toISOString(),
    task_ids: [3, 4],
  });

  // A waiting request is announced above the tabs and leads to it.
  await size(page, 1366, 768);
  await page.goto(url(`/classes/${room.id}`));
  await page.getByRole("button", { name: t("classes.reviewRequests"), exact: true }).click();
  await page.waitForURL(/\?tab=members$/);
  await page.getByRole("button", { name: t("classes.accept"), exact: true }).click();
  await page.locator(".next-step.is-waiting").waitFor({ state: "detached" });

  const paths = [
    "/classes?tab=mine",
    `/classes/${room.id}`,
    `/classes/${room.id}?tab=assignments`,
    `/lessons/${lesson.id}`,
    "/assignments",
    `/assignments/${assignment.id}`,
  ];
  const low = [];
  for (const colorScheme of ["light", "dark"]) {
    await student.emulateMedia({ colorScheme });
    for (const [width, h] of [[320, 700], [390, 844], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]]) {
      await size(student, width, h);
      for (const path of paths) {
        await student.goto(url(path));
        await student.locator("main h1").waitFor();
        await student.waitForLoadState("networkidle");
        await noOverflow(student, `${path} at ${width} ${colorScheme}`);
        if (width !== 1366) continue;
        low.push(
          ...(await student.evaluate((where) => {
            const rgb = (value) => value.match(/[\d.]+/g).map(Number);
            const light = (value) =>
              rgb(value).slice(0, 3).map((c) => c / 255)
                .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
                .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
            const background = (el) => {
              for (; el; el = el.parentElement) {
                const colour = getComputedStyle(el).backgroundColor;
                if (rgb(colour)[3] !== 0) return colour;
              }
              return getComputedStyle(document.body).backgroundColor;
            };
            const selectors = ".class-card-action, .class-card .badge, .class-facts li, .class-facts .badge, .next-step p, .next-step .button, .lesson-list li > *, .assignment-list .small, .lesson-list .badge";
            return [...document.querySelectorAll(selectors)]
              .filter((el) => el.textContent.trim())
              .map((el) => {
                const [a, b] = [light(getComputedStyle(el).color), light(background(el))].sort((x, y) => y - x);
                return [where, el.className || el.tagName, Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100];
              })
              .filter((item) => item[2] < 4.5);
          }, `${path} ${colorScheme}`)),
        );
      }
    }
  }
  await student.emulateMedia({ colorScheme: "light" });
  assert.deepEqual(low, [], `${lang}: low contrast on class pages`);

  // Members and ranking of a class with a 150-character name.
  for (const width of [320, 1366]) {
    await size(page, width, 800);
    for (const tab of ["members", "leaderboard"]) {
      await page.goto(url(`/classes/${members}?tab=${tab}`));
      await page.locator("main tbody tr").first().waitFor();
      await noOverflow(page, `${tab} with 150 characters at ${width}`);
    }
  }

  // Next step: the first unfinished lesson and puzzle; a valid and an invalid diagram.
  await size(student, 390, 844);
  await student.goto(url(`/classes/${room.id}`));
  assert.equal(await student.locator(".next-step a").getAttribute("href"), `/lessons/${lesson.id}`);
  assert.ok((await student.locator(".lesson-list").innerText()).includes(t("lessons.notDone")));
  await student.locator(".next-step a").click();
  await student.locator(".fen-error").waitFor();
  await student.locator(".reading .board [data-square]").first().waitFor();
  const solveNext = student.getByRole("link", { name: t("lessons.solveNext"), exact: true });
  assert.equal(await solveNext.getAttribute("href"), `/puzzles/1?lesson=${lesson.id}`);
  await student.goto(url(`/assignments/${assignment.id}`));
  assert.equal(await solveNext.getAttribute("href"), `/puzzles/3?assignment=${assignment.id}`);

  // The whole row opens the assignment, and the keyboard shows where it is.
  await student.goto(url("/assignments"));
  const link = student.locator(`.assignment-list a[href="/assignments/${assignment.id}"]`);
  await link.waitFor();
  await student.locator(".menu-toggle").focus();
  for (let i = 0; i < 12; i++) {
    await student.keyboard.press("Tab");
    if (await link.evaluate((el) => el === document.activeElement)) break;
  }
  assert.equal(await link.evaluate((el) => el === document.activeElement && getComputedStyle(el, "::after").outlineStyle), "solid");
  const row = await student.locator(".assignment-list li").filter({ has: student.locator(`a[href="/assignments/${assignment.id}"]`) }).boundingBox();
  await student.mouse.click(row.x + row.width - 20, row.y + row.height - 12);
  await student.waitForURL(url(`/assignments/${assignment.id}`));

  // An outsider gets the card only.
  await post(student, `/classes/${room.id}/leave/`);
  await student.goto(url(`/classes/${room.id}`));
  await student.locator(".class-head").waitFor();
  await student.waitForLoadState("networkidle");
  assert.equal(await student.locator(".lesson-list, .assignment-list, .join-code, .next-step, main .tabs").count(), 0);
  await size(student, 1366, 768);
  step("class pages: long names, contrast, next step, focus");
};
