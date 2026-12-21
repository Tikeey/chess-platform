// Admin panel walk-through in a real browser (CLAUDE.md section 8).
//
//   await require("./admin.cjs")({ page, lang, base, tag, t })
//
// `page` is logged in as an admin with the interface in `lang`; `base` has no trailing
// slash; `t(key, vars)` returns the translation. Run it on a disposable database only.
// The test touches nothing but the records it creates (their names contain `tag` and
// `lang`) and deletes them at the end. After a failure some of them may stay.
// Two extra browser contexts play the students who send teacher requests.
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");

const TIMEOUT = 15000;
const RAW_KEY =
  /\b(?:admin|auth|classes|classForm|common|errors|lessonForm|lessons|puzzleForm|puzzles|roles|teacherRequest)\.[a-z]\w+/;

module.exports = async ({ page, lang, base, tag, t, mobile, step }) => {
  const id = `${tag}${lang}`;
  const password = `Zw-${randomBytes(9).toString("hex")}`;
  const contexts = [];

  // Works whether or not `t` fills in the {{variables}} itself.
  const tr = (key, vars = {}) =>
    t(key, vars).replace(/{{\s*(\w+)\s*}}/g, (match, name) => (name in vars ? String(vars[name]) : match));

  // --- helpers ---

  const main = (p = page) => p.locator("main.content");
  const submit = (p = page) => main(p).locator("form.form button[type=submit]");
  const row = (text) => main().locator("table.table tbody tr").filter({ hasText: text });
  const visible = (locator) => locator.waitFor({ state: "visible", timeout: TIMEOUT });
  const gone = (locator) => locator.waitFor({ state: "detached", timeout: TIMEOUT });
  const heading = (text, p = page) => visible(main(p).locator("h1").filter({ hasText: text }));
  const path = (pattern, p = page) => p.waitForURL((url) => pattern.test(url.pathname), { timeout: TIMEOUT });

  async function eventually(check, message) {
    const end = Date.now() + TIMEOUT;
    let last;
    do {
      last = await check();
      if (last === true) return;
      await page.waitForTimeout(100);
    } while (Date.now() < end);
    assert.fail(`${lang}: ${message} (last: ${JSON.stringify(last)})`);
  }

  async function checkLanguage() {
    assert.equal(await page.locator("html").getAttribute("lang"), lang, "page language");
    const text = await page.locator("body").innerText();
    assert.doesNotMatch(text, RAW_KEY, `${lang}: untranslated key on ${page.url()}`);
  }

  async function openSection(key, pathname, title = t(`admin.nav.${key}`)) {
    if (!new URL(page.url()).pathname.startsWith("/admin")) await page.goto(`${base}/admin`);
    await page
      .locator(".admin-nav")
      .getByRole("link", { name: t(`admin.nav.${key}`), exact: true })
      .click();
    // Also when the section is already open: the menu link clears its search and filters.
    await page.waitForURL((url) => url.pathname === pathname && url.search === "", { timeout: TIMEOUT });
    await heading(title);
    // The address changes before the page renders; typing earlier would be wiped.
    await eventually(async () => {
      const box = main().locator("input.admin-search");
      return (await box.count()) === 0 || (await box.inputValue()) === "";
    }, "the section opens with an empty search");
    await checkLanguage();
  }

  // The search box waits 300 ms and then writes ?q= to the URL.
  async function search(text) {
    await main().locator("input.admin-search").fill(text);
    await page.waitForURL((url) => (url.searchParams.get("q") ?? "") === text, { timeout: TIMEOUT });
  }

  const found = (count) => visible(main().getByText(tr("admin.found", { count }), { exact: true }));
  const nothingFound = () => visible(main().getByText(t("admin.empty"), { exact: true }));

  async function filter(param, value, label) {
    const tab = main().locator(".admin-filters").getByRole("tab", { name: label, exact: true });
    await tab.click();
    await page.waitForURL((url) => (url.searchParams.get(param) ?? "") === value, { timeout: TIMEOUT });
    await eventually(async () => (await tab.getAttribute("aria-selected")) === "true", `filter ${label}`);
  }

  const edit = (line) => line.getByRole("link", { name: t("common.edit"), exact: true }).click();

  // Clicks "Delete" in a table row and accepts the confirmation, checking its text.
  async function remove(line, name) {
    const confirmed = page.waitForEvent("dialog", { timeout: TIMEOUT }).then(async (dialog) => {
      const message = dialog.message();
      await dialog.accept().catch((error) => {
        // The runner may have its own dialog handler.
        if (!/already handled/i.test(error.message)) throw error;
      });
      return message;
    });
    const [message] = await Promise.all([
      confirmed,
      line.getByRole("button", { name: t("common.delete"), exact: true }).click(),
    ]);
    assert.equal(message, tr("admin.confirmDelete", { name }));
  }

  async function fieldError(field, code) {
    const error = main().locator(`#${field}-error`);
    await visible(error);
    assert.ok((await error.innerText()).includes(t(`errors.${code}`)), `${lang}: ${field} shows ${code}`);
  }

  async function newSession() {
    const browser = page.context().browser();
    assert.ok(browser, "admin.cjs needs browser.newContext(); do not use a persistent context");
    const context = await browser.newContext();
    contexts.push(context);
    return context.newPage();
  }

  async function submitLogin(p, username) {
    await p.goto(`${base}/login`);
    await p.locator("#login").fill(username);
    await p.locator("#password").fill(password);
    await submit(p).click();
  }

  // --- scenarios ---

  async function overview() {
    await page.goto(`${base}/admin`);
    await heading(t("admin.overview.title"));
    const cards = main().locator(".stat-card");
    await visible(cards.first());
    await mobile(page);
    assert.equal(await cards.count(), 6, "overview cards");
    for (const value of await cards.locator(".stat-value").allInnerTexts())
      assert.match(value.trim(), /^\d+$/);
    const labels = (await cards.locator(".stat-label").allTextContents()).map((label) => label.trim());
    assert.deepEqual(labels, [
      t("admin.nav.users"),
      t("admin.nav.classes"),
      t("admin.nav.lessons"),
      t("admin.nav.puzzles"),
      t("admin.overview.pendingTeacherRequests"),
      t("admin.overview.pendingJoinRequests"),
    ]);
    await checkLanguage();
    await cards.first().click();
    await path(/^\/admin\/users$/);
    await heading(t("admin.nav.users"));
  }

  const student = { name: `e2e${id}a`, email: `e2e${id}a@e2e.test` };
  const other = { name: `e2e${id}b`, email: `e2e${id}b@e2e.test` };

  async function openNewUser() {
    await openSection("users", "/admin/users");
    await main()
      .getByRole("link", { name: t("admin.users.create"), exact: true })
      .click();
    await path(/^\/admin\/users\/new$/);
    await heading(t("admin.users.create"));
  }

  async function fillUser({ name, email }) {
    await main().locator("#username").fill(name);
    await main().locator("#email").fill(email);
    await main().locator("#role").selectOption("student");
    await main().locator("#language").selectOption(lang);
    await main().locator("#password").fill(password);
  }

  async function createUsers() {
    await openNewUser();
    await fillUser(student);
    await main().locator("#password").fill("12345");
    await submit().click();
    await fieldError("password", "password_too_short");
    await main().locator("#password").fill(password);
    await submit().click();
    await path(/^\/admin\/users$/);

    await openNewUser();
    await fillUser({ ...other, name: student.name });
    await submit().click();
    await fieldError("username", "username_taken");
    await main().locator("#username").fill(other.name);
    await submit().click();
    await path(/^\/admin\/users$/);
  }

  async function searchAndEditUsers() {
    await openSection("users", "/admin/users");
    await search(`e2e${id}`);
    await found(2);
    assert.equal(await row(`e2e${id}`).count(), 2);
    await filter("role", "teacher", t("roles.teacher"));
    await nothingFound();
    await filter("role", "student", t("roles.student"));
    await found(2);
    await filter("role", "", t("admin.all"));
    await search(student.email);
    await found(1);

    const line = row(student.name);
    await visible(line);
    assert.equal((await line.locator(".badge.role-student").innerText()).trim(), t("roles.student"));
    assert.equal(await line.locator(".badge.premium").count(), 0);

    await edit(line);
    await heading(tr("admin.users.editTitle", { name: student.name }));
    assert.equal(await main().locator("#username").inputValue(), student.name);
    assert.equal(await main().locator("#password").inputValue(), "", "the password is never shown");
    student.email = `new${student.email}`;
    await main().locator("#email").fill(student.email);
    await main().locator("#access_tier").selectOption("premium");
    await submit().click();
    await path(/^\/admin\/users$/);

    await search(student.email);
    await found(1);
    await visible(row(student.name).locator(".badge.premium"));
  }

  // An empty result offers a way back; the admin cannot delete or demote themself.
  async function emptyStateAndSelfProtection() {
    await openSection("users", "/admin/users");
    await search(`nobody${id}`);
    await nothingFound();
    await main().getByRole("button", { name: t("admin.resetFilters"), exact: true }).click();
    await page.waitForURL((url) => url.search === "", { timeout: TIMEOUT });
    await eventually(async () => (await main().locator("input.admin-search").inputValue()) === "", "the search is cleared");

    await search("admin@demo.local");
    await found(1);
    assert.equal(await row("admin@demo.local").getByRole("button", { name: t("common.delete"), exact: true }).count(), 0);
    await edit(row("admin@demo.local"));
    await path(/^\/admin\/users\/\d+$/);
    await visible(main().locator("#role"));
    assert.ok(await main().locator("#role").isDisabled(), "own role is locked");
    assert.ok(await main().locator("label.checkbox input").isDisabled(), "own account stays active");
  }

  // The new accounts work: both log in and ask for the teacher role; /admin is closed to them.
  async function sendTeacherRequests() {
    for (const user of [student, other]) {
      const p = await newSession();
      user.page = p;
      await submitLogin(p, user.name);
      await visible(p.locator(".account-name").filter({ hasText: user.name }));
      await eventually(
        async () => (await p.locator("html").getAttribute("lang")) === lang,
        "the profile language is applied after login",
      );
      await p.goto(`${base}/admin`);
      await heading(t("errors.permission_denied"), p);
      assert.equal(await p.locator(".admin-nav").count(), 0);

      await p.goto(`${base}/profile`);
      const message = main(p).locator("#message");
      await visible(message);
      await message.fill(`Request ${user.name}`);
      await main(p)
        .getByRole("button", { name: t("teacherRequest.submit"), exact: true })
        .click();
      await visible(main(p).getByText(t("teacherRequest.pendingText"), { exact: true }));
    }
  }

  async function reviewTeacherRequests() {
    await openSection("teacherRequests", "/admin/teacher-requests", t("admin.teacherRequests.title"));
    const tab = (status) =>
      main().getByRole("tab", { name: t(`teacherRequest.status.${status}`), exact: true });
    for (const [user, action] of [
      [student, "approve"],
      [other, "reject"],
    ]) {
      const line = row(user.name);
      await visible(line);
      assert.ok((await line.innerText()).includes(`Request ${user.name}`), "the message is shown");
      await line.getByRole("button", { name: t(`admin.teacherRequests.${action}`), exact: true }).click();
      await gone(line);
    }
    for (const [user, status] of [
      [student, "approved"],
      [other, "rejected"],
    ]) {
      await tab(status).click();
      await visible(row(user.name));
      const reviewer = (await row(user.name).locator("td").last().innerText()).trim();
      assert.notEqual(reviewer, "—", "the reviewer is recorded");
    }

    // Return a stale pending list after the approved tab has already rendered.
    const pending = "**/api/admin/teacher-requests/?status=pending";
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await page.route(pending, async (route) => {
      await gate;
      await route.fulfill({ json: [] });
    }, { times: 1 });
    const requested = page.waitForRequest(pending);
    await tab("pending").click();
    await requested;
    try {
      await tab("approved").click();
      await visible(row(student.name));
    } finally {
      const finished = page.waitForResponse(pending);
      release();
      await (await finished).finished();
    }
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.ok(await row(student.name).isVisible(), "stale pending response must not replace approved requests");

    // The decisions reach the students and the user list.
    await student.page.reload();
    await visible(main(student.page).locator("dl").getByText(t("roles.teacher"), { exact: true }));
    await other.page.reload();
    await visible(main(other.page).getByText(t("teacherRequest.rejectedText"), { exact: true }));
    await openSection("users", "/admin/users");
    await search(`e2e${id}`);
    await filter("role", "teacher", t("roles.teacher"));
    await found(1);
    await visible(row(student.name).locator(".badge.role-teacher"));
  }

  async function deactivateAndDeleteUsers() {
    await openSection("users", "/admin/users");
    await search(other.name);
    await found(1);
    await edit(row(other.name));
    await heading(tr("admin.users.editTitle", { name: other.name }));
    await main().locator("label.checkbox input").uncheck();
    await submit().click();
    await path(/^\/admin\/users$/);
    await search(other.name);
    await visible(row(other.name).getByText(t("admin.users.inactive"), { exact: true }));

    // A fresh session, so the check does not depend on the old one.
    const p = await newSession();
    await submitLogin(p, other.name);
    await visible(main(p).getByRole("alert"));
    assert.equal(new URL(p.url()).pathname, "/login", "a deactivated user cannot log in");

    for (const user of [student, other]) {
      await search(user.name);
      await found(1);
      await remove(row(user.name), user.name);
      await nothingFound();
    }
  }

  const puzzle = { title: `E2E puzzle ${id}` };
  // The move number makes the position unique, so a leftover of a failed run is no duplicate.
  const moveNumber = 1 + (randomBytes(2).readUInt16BE() % 5000);

  async function createPuzzle() {
    await openSection("puzzles", "/admin/puzzles");
    await main()
      .getByRole("link", { name: t("admin.puzzles.create"), exact: true })
      .click();
    await path(/^\/puzzles\/new$/);
    await heading(t("puzzleForm.title"));
    await main().locator("#title").fill(puzzle.title);
    await main().locator("#position_fen").fill(`6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 ${moveNumber}`);
    await visible(main().locator('.puzzle-board [data-square="a1"]'));
    await main().locator("#solution").fill("a1b8"); // not a rook move
    await main().locator("#difficulty").fill("1250");
    await main().locator("#themes").fill("backRankMate mateIn1");
    await submit().click();
    await fieldError("solution", "illegal_solution_move");
    await main().locator("#solution").fill("a1a8");
    await submit().click();
    await path(/^\/puzzles\/\d+$/);
    await heading(puzzle.title);
    await checkLanguage();
  }

  async function searchAndEditPuzzle() {
    await openSection("puzzles", "/admin/puzzles");
    await search(puzzle.title);
    await found(1);
    const line = row(puzzle.title);
    await visible(line);
    const cells = (await line.locator("td").allInnerTexts()).map((text) => text.trim());
    assert.equal(cells[1], "1250");
    assert.ok(cells[2].includes(t("admin.puzzles.source.teacher")));
    assert.equal(cells[3], "a1a8");
    await filter("source", "lichess", t("admin.puzzles.source.lichess"));
    await nothingFound();
    await filter("source", "teacher", t("admin.puzzles.source.teacher"));
    await found(1);

    // Nobody has tried it, so the position and the solution can still change.
    await edit(row(puzzle.title));
    await path(/^\/admin\/puzzles\/\d+$/);
    await heading(t("admin.puzzles.editTitle"));
    assert.equal(await main().locator("#solution").inputValue(), "a1a8");
    puzzle.title += " v2";
    await main().locator("#title").fill(puzzle.title);
    await main().locator("#position_fen").fill(`6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 ${moveNumber}`);
    await main().locator("#solution").fill("b1b8");
    await main().locator("#difficulty").fill("1300");
    await submit().click();
    await path(/^\/admin\/puzzles$/);
    await search(puzzle.title);
    await found(1);
    await visible(row(puzzle.title));
    const saved = (await row(puzzle.title).locator("td").allInnerTexts()).map((text) => text.trim());
    assert.deepEqual([saved[1], saved[3]], ["1300", "b1b8"]);
  }

  const course = { title: `E2E course ${id}` };

  async function createCourse() {
    await openSection("classes", "/admin/classes");
    await main()
      .getByRole("link", { name: t("classes.create"), exact: true })
      .click();
    await path(/^\/classes\/new$/);
    await heading(t("classForm.title"));
    await submit().click();
    await fieldError("title", "blank");
    await main().locator("#title").fill(course.title);
    await main().locator("#description").fill(`Description ${id}`);
    await main().locator('input[name="type"][value="public"]').check();
    await main().locator("#level").selectOption("beginner");
    await submit().click();
    await path(/^\/classes\/\d+$/);
    await heading(course.title);
    course.id = new URL(page.url()).pathname.split("/").pop();
    const badge = main().locator(".badge.type-public");
    await visible(badge);
    assert.equal((await badge.innerText()).trim(), t("classes.type.public"));
    assert.equal(await main().locator(".join-code").count(), 0, "a public course has no join code");
    await checkLanguage();
  }

  async function searchAndEditCourse() {
    await openSection("classes", "/admin/classes");
    await search(course.title);
    await found(1);
    await filter("type", "private", t("classes.type.private"));
    await nothingFound();
    await filter("type", "public", t("classes.type.public"));
    await found(1);
    await edit(row(course.title));
    await path(new RegExp(`^/classes/${course.id}/edit$`));
    await heading(t("classForm.editTitle"));
    assert.equal(await main().locator("#title").inputValue(), course.title);
    assert.equal(await main().locator('input[name="type"]').count(), 0, "the type cannot change");
    course.title += " v2";
    await main().locator("#title").fill(course.title);
    await main().locator("#level").selectOption("intermediate");
    await submit().click();
    await path(new RegExp(`^/classes/${course.id}$`));
    await heading(course.title);
    await visible(main().getByText(t("levels.intermediate")).first());
  }

  const lesson = { title: `E2E lesson ${id}` };

  async function createLesson() {
    await openSection("classes", "/admin/classes");
    await search(course.title);
    await found(1);
    // The number of lessons leads to the lessons of this class.
    await row(course.title).locator(`a[href="/admin/lessons?class=${course.id}"]`).click();
    await page.waitForURL((url) => url.searchParams.get("class") === course.id, { timeout: TIMEOUT });
    await heading(t("admin.nav.lessons"));
    await nothingFound();
    await main()
      .getByRole("link", { name: t("admin.lessons.create"), exact: true })
      .click();
    await path(new RegExp(`^/classes/${course.id}/lessons/new$`));
    await heading(t("lessonForm.title"));

    await main().locator("#title").fill(lesson.title);
    await main().locator("#level_no").fill("1");
    await main()
      .locator("#content")
      .fill(`Some **bold ${id}** text.\n\n\`\`\`fen\n6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1\n\`\`\`\n`);
    await main()
      .getByRole("tab", { name: t("lessonForm.preview"), exact: true })
      .click();
    await visible(
      main()
        .locator(".preview-box strong")
        .filter({ hasText: `bold ${id}` }),
    );
    await visible(main().locator('.preview-box .diagram [data-square="a1"]'));

    await main().locator("#puzzle-search").fill(puzzle.title);
    const result = main().locator(".picker-results li").filter({ hasText: puzzle.title });
    await visible(result);
    await result.getByRole("button", { name: t("lessonForm.add"), exact: true }).click();
    await visible(main().locator(".picked li").filter({ hasText: puzzle.title }));
    await submit().click();

    await path(/^\/lessons\/\d+$/);
    await heading(lesson.title);
    lesson.id = new URL(page.url()).pathname.split("/").pop();
    await visible(main().getByText(tr("lessons.level", { level: 1 }), { exact: true }));
    await visible(
      main()
        .locator(".markdown strong")
        .filter({ hasText: `bold ${id}` }),
    );
    await visible(main().locator(".lesson-list").getByRole("link", { name: puzzle.title, exact: true }));
    await checkLanguage();
  }

  async function searchAndEditLesson() {
    await openSection("lessons", "/admin/lessons");
    await search(lesson.title);
    await found(1);
    const line = row(lesson.title);
    await line.getByRole("button", { name: course.title, exact: true }).click();
    await page.waitForURL((url) => url.searchParams.get("class") === course.id, { timeout: TIMEOUT });
    await found(1);
    const clear = main().locator(".admin-filters > button");
    await visible(clear.filter({ hasText: tr("admin.lessons.classFilter", { title: course.title }) }));
    await clear.click();
    await page.waitForURL((url) => !url.searchParams.has("class"), { timeout: TIMEOUT });
    await found(1);

    await edit(row(lesson.title));
    await path(new RegExp(`^/lessons/${lesson.id}/edit$`));
    await heading(t("lessonForm.editTitle"));
    assert.equal(await main().locator("#title").inputValue(), lesson.title);
    assert.ok((await main().locator("#content").inputValue()).includes(`bold ${id}`));
    lesson.title += " v2";
    await main().locator("#title").fill(lesson.title);
    await main().locator("#level_no").fill("2");
    await submit().click();
    await path(new RegExp(`^/lessons/${lesson.id}$`));
    await heading(lesson.title);
    await visible(main().getByText(tr("lessons.level", { level: 2 }), { exact: true }));
  }

  // A puzzle used in a lesson is protected; once the lesson is gone it can be deleted.
  async function deleteContent() {
    await openSection("puzzles", "/admin/puzzles");
    await search(puzzle.title);
    await found(1);
    await remove(row(puzzle.title), puzzle.title);
    await visible(
      main()
        .getByRole("alert")
        .filter({ hasText: t("errors.puzzle_in_use") }),
    );
    assert.equal(await row(puzzle.title).count(), 1, "the used puzzle is still there");

    for (const [key, pathname, title] of [
      ["lessons", "/admin/lessons", lesson.title],
      ["puzzles", "/admin/puzzles", puzzle.title],
      ["classes", "/admin/classes", course.title],
    ]) {
      await openSection(key, pathname);
      await search(title);
      await found(1);
      await remove(row(title), title);
      await nothingFound();
    }
  }

  const scenarios = [
    overview,
    createUsers,
    searchAndEditUsers,
    emptyStateAndSelfProtection,
    sendTeacherRequests,
    reviewTeacherRequests,
    deactivateAndDeleteUsers,
    createPuzzle,
    searchAndEditPuzzle,
    createCourse,
    searchAndEditCourse,
    createLesson,
    searchAndEditLesson,
    deleteContent,
  ];
  try {
    for (const scenario of scenarios) {
      try {
        await scenario();
        step(scenario.name);
      } catch (error) {
        error.message = `[admin/${lang}/${scenario.name}] ${error.message}`;
        throw error;
      }
    }
  } finally {
    await Promise.all(contexts.map((context) => context.close().catch(() => {})));
  }
};
