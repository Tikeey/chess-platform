// Regression checks for changes followed by a failed refresh and for outdated results
// (CR-01..CR-03 in UI_FIXES_STAGE_2_2.md). Uses the admin session from run.cjs and creates
// its own users, class and puzzle; run it on a disposable database only.
const assert = require("node:assert/strict");

module.exports = async ({ page, register, tag, lang, t, base, step, see }) => {
  const url = (path) => base + path;
  const row = (p, text) => p.locator("main table.table tbody tr").filter({ hasText: text });
  const button = (scope, key) => scope.getByRole("button", { name: t(key), exact: true });
  const post = (p, path, body = {}) =>
    p.evaluate(
      async ([path, body]) => {
        const token = document.cookie.match(/csrftoken=([^;]+)/)[1];
        const response = await fetch(`/api${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CSRFToken": token },
          body: JSON.stringify(body),
        });
        const data = response.status === 204 ? null : await response.json();
        if (!response.ok) throw new Error(`${path} ${response.status} ${JSON.stringify(data)}`);
        return data;
      },
      [path, body],
    );

  // From now on every matching GET fails. `act` changes something; the page must then say
  // that the change was saved. `check` looks at the screen before anything is retried.
  async function unrefreshable(p, matches, act, check) {
    const writes = [];
    const note = (request) => {
      if (request.method() !== "GET" && request.url().includes("/api/"))
        writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
    };
    const fail = (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ status: 500, headers: { "x-e2e-injected": "1" }, contentType: "text/plain", body: "boom" })
        : route.fallback();
    const match = (address) => matches(address.pathname);
    await p.route(match, fail);
    p.on("request", note);
    await act();
    await p.locator("main .load-error").getByText(t("common.savedNotRefreshed"), { exact: true }).first().waitFor();
    await check();
    assert.equal(writes.length, 1, `${lang}: one change, got ${writes}`);
    await p.unroute(match, fail);
    const errors = p.locator("main .load-error");
    for (let left = await errors.count(); left; left = await errors.count()) {
      await button(errors.first(), "common.retry").click();
      await p.waitForFunction((n) => document.querySelectorAll("main .load-error").length < n, left);
    }
    await check();
    assert.equal(writes.length, 1, `${lang}: Retry must only read, got ${writes}`);
    p.off("request", note);
  }

  const gone = (p, text) => async () => assert.equal(await row(p, text).count(), 0, `${lang}: ${text} is still listed`);

  // CR-01: teacher requests.
  for (const [suffix, action] of [["ap", "approve"], ["rj", "reject"]]) {
    const name = tag + suffix;
    await post(await register(name), "/teacher-requests/mine/", { message: "Please." });
    await page.goto(url("/admin/teacher-requests"));
    await row(page, name).waitFor();
    await unrefreshable(
      page,
      (path) => path === "/api/admin/teacher-requests/",
      () => button(row(page, name), `admin.teacherRequests.${action}`).click(),
      gone(page, name),
    );
  }
  step("teacher requests");

  // CR-01: join requests, members and the invite panel.
  await page.goto(url("/classes"));
  const room = await post(page, "/classes/", { title: `${tag} room`, description: "Refresh checks", type: "private" });
  const members = [];
  for (const suffix of ["m1", "m2", "m3"]) {
    const name = tag + suffix;
    const student = await register(name);
    await post(student, "/plan/upgrade/");
    members.push({ name, student });
  }
  const [first, second, third] = members;
  await post(first.student, `/join/${room.join_code}/`);
  await post(second.student, `/join/${room.join_code}/`);

  const invite = third.student;
  await invite.goto(url(`/join/${room.join_code}`));
  await button(invite, "join.request").waitFor();
  await unrefreshable(
    invite,
    (path) => path === `/api/join/${room.join_code}/`,
    () => button(invite, "join.request").click(),
    async () => {
      await button(invite, "join.withdraw").waitFor();
      assert.equal(await button(invite, "join.request").count(), 0);
    },
  );

  const ownData = (path) => path === `/api/classes/${room.id}/` || path === `/api/classes/${room.id}/members/`;
  await page.goto(url(`/classes/${room.id}`));
  const tabs = page.locator("main .tabs");
  await tabs.first().getByRole("tab").last().click(); // members of the class
  for (const [member, key] of [[first, "classes.accept"], [second, "classes.decline"]]) {
    await row(page, member.name).waitFor();
    await unrefreshable(page, ownData, () => button(row(page, member.name), key).click(), gone(page, member.name));
  }
  await tabs.nth(1).getByRole("tab", { name: t("classes.memberStatus.approved"), exact: true }).click();
  await row(page, first.name).waitFor();
  await unrefreshable(page, ownData, () => button(row(page, first.name), "classes.remove").click(), gone(page, first.name));
  step("class members and join panel");

  // CR-01: deleting from lists (users, classes, a teacher's own puzzles).
  const doomed = `${tag}del`;
  await register(doomed);
  await post(page, "/puzzles/", {
    title: `${tag} mate`,
    difficulty: 900,
    position_fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
    solution: "d1d8",
    themes: "",
  });
  for (const [path, list, text] of [
    [`/admin/users?q=${doomed}`, "/api/admin/users/", doomed],
    ["/puzzles/mine", "/api/puzzles/mine/", `${tag} mate`],
  ]) {
    await page.goto(url(path));
    await row(page, text).waitFor();
    await unrefreshable(page, (p) => p === list, () => button(row(page, text), "common.delete").click(), gone(page, text));
  }
  step("deletions");

  // A request that answers only when told to.
  async function hold(p, matches) {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    await p.route(matches, async (route) => {
      await gate;
      await route.continue().catch(() => {});
    });
    return release;
  }

  // Outdated content cannot be hit by the mouse or take the focus.
  async function unreachable(p, target) {
    await target.waitFor();
    const reachable = await target.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      el.focus();
      return el.contains(hit) || document.activeElement === el;
    });
    assert.equal(reachable, false, `${lang}: an outdated control is still usable`);
  }

  // CR-02: while another search is loading, the old rows are visible but inert.
  const kept = first.name;
  await page.goto(url(`/admin/users?q=${kept}`));
  const oldDelete = button(row(page, kept), "common.delete");
  await oldDelete.waitFor();
  const search = page.locator("main input.admin-search");
  const q = (address, path, value) => address.pathname === path && address.searchParams.get("q") === value;
  const releaseUsers = await hold(page, (address) => q(address, "/api/admin/users/", second.name));
  await search.fill(second.name);
  await unreachable(page, oldDelete); // already during the debounce pause
  await page.waitForURL((address) => address.searchParams.get("q") === second.name);
  await unreachable(page, oldDelete);
  await see(page, "main .updating");
  releaseUsers();
  await row(page, second.name).waitFor();
  await button(row(page, second.name), "common.delete").click({ trial: true });
  step("outdated admin rows");

  // CR-03: the puzzle picker.
  await page.goto(url(`/classes/${room.id}/lessons/new`));
  const picker = page.locator("#puzzle-search");
  const add = page.locator(".picker-results button").first();
  await picker.fill("mate");
  await add.waitFor();
  const releasePuzzles = await hold(page, (address) => q(address, "/api/puzzles/", "fork"));
  await picker.fill("fork");
  await unreachable(page, add);
  await page.waitForTimeout(500);
  await unreachable(page, add);
  assert.equal(await page.getByText(t("lessonForm.noResults"), { exact: true }).count(), 0);
  releasePuzzles();
  await page.locator(".picker-results").waitFor();
  await page.waitForFunction(() => !document.querySelector(".stale-guard.is-stale"));
  await picker.fill("");
  await page.locator(".picker-results").waitFor({ state: "detached" });
  assert.equal(await page.locator(".picked li").count(), 0);
  await picker.fill("mate"); // back to an earlier query
  await page.waitForFunction(() => document.querySelector(".picker-results") && !document.querySelector(".is-stale"));
  await add.click();
  assert.equal(await page.locator(".picked li").count(), 1);
  step("outdated puzzle results");

  // CR-03: the search page.
  await page.goto(url(`/search?q=${tag}`));
  const link = page.locator("main .class-card").first();
  await link.waitFor();
  const releaseSearch = await hold(page, (address) => q(address, "/api/search/", "zzzz"));
  await page.locator(".search-form input").fill("zzzz");
  await unreachable(page, link);
  await page.waitForURL((address) => address.searchParams.get("q") === "zzzz");
  await unreachable(page, link);
  releaseSearch();
  await link.waitFor({ state: "detached" });
  step("outdated search results");

  // CR-06: a read that started before a later successful change must not undo it.
  // Holds the answer of the next matching GET: the server has already produced it.
  async function holdAnswer(p, path, answer) {
    let release, fetched;
    const gate = new Promise((resolve) => (release = resolve));
    const captured = new Promise((resolve) => (fetched = resolve));
    let taken = false;
    const match = (address) => address.pathname === path;
    await p.route(match, async (route) => {
      if (taken || route.request().method() !== "GET") return route.fallback();
      taken = true;
      const response = await route.fetch();
      fetched();
      await gate;
      await route.fulfill(answer ?? { response }).catch(() => {});
    });
    return {
      captured,
      async release() {
        release();
        await p.waitForTimeout(600);
        await p.unroute(match);
      },
    };
  }
  const failure = { status: 500, headers: { "x-e2e-injected": "1" }, contentType: "text/plain", body: "boom" };

  const course = await post(page, "/classes/", { title: `${tag} course`, description: "Race checks", type: "public" });
  const racer = await register(tag + "rc");
  const coursePath = `/api/classes/${course.id}/`;
  const writes = [];
  racer.on("request", (r) => r.method() === "POST" && r.url().includes("/api/classes/") && writes.push(r.url().split("/").at(-2)));
  const join = button(racer.locator("main"), "classes.joinCourse");
  const leave = button(racer.locator("main"), "classes.leave");
  const facts = () => racer.locator("main .page-head + p").innerText();
  await racer.goto(url(`/classes/${course.id}`));
  for (const [answer, name] of [[null, "successful"], [failure, "failed"]]) {
    await join.click();
    await leave.waitFor();
    const joinedFacts = await facts();
    const late = await holdAnswer(racer, coursePath, answer);
    await leave.click();
    await late.captured; // the card as it was after leaving
    await join.click();
    await leave.waitFor();
    await late.release();
    assert.equal(await leave.count(), 1, `${lang}: a late ${name} read undid the join`);
    assert.equal(await join.count(), 0, `${lang}: a late ${name} read offers to join again`);
    assert.equal(await facts(), joinedFacts, `${lang}: member count after a late ${name} read`);
    assert.equal(await racer.locator("main .load-error").count(), 0, `${lang}: a late ${name} read reports an error`);
    await racer.reload();
    await leave.waitFor();
    assert.equal(await facts(), joinedFacts);
    await leave.click();
    await join.waitFor();
  }
  assert.deepEqual(writes, ["join", "leave", "join", "leave", "join", "leave", "join", "leave"].slice(0, writes.length));
  assert.equal(writes.length, 8, `${lang}: each change once, got ${writes}`);
  step("late card reads");

  // CR-06: a new invite code survives the read that a decision started earlier.
  const club = await post(page, "/classes/", { title: `${tag} club`, description: "Race checks", type: "private" });
  const applicant = tag + "iv";
  const applicantPage = await register(applicant);
  await post(applicantPage, "/plan/upgrade/");
  await post(applicantPage, `/join/${club.join_code}/`);
  await page.goto(url(`/classes/${club.id}?tab=members`));
  await row(page, applicant).waitFor();
  const oldCard = await holdAnswer(page, `/api/classes/${club.id}/`);
  await button(row(page, applicant), "classes.accept").click();
  await oldCard.captured;
  const code = page.locator("main .join-code");
  const before = await code.innerText();
  await button(page, "classes.regenerate").click();
  await page.waitForFunction((old) => document.querySelector("main .join-code").textContent !== old, before);
  const rotated = await code.innerText();
  await oldCard.release();
  assert.equal(await code.innerText(), rotated, `${lang}: a late read brought the old invite code back`);
  assert.equal(await page.locator("main .tab-count").count(), 0, `${lang}: the accepted request is counted again`);
  step("late read and invite code");

  // CR-01: a deletion that ends after the list was filtered again.
  const twin = tag + "zz";
  await register(twin);
  await page.goto(url(`/admin/users?q=${twin}`));
  await row(page, twin).waitFor();
  let send;
  const sending = new Promise((resolve) => (send = resolve));
  const userPath = (address) => /^\/api\/admin\/users\/\d+\/$/.test(address.pathname);
  await page.route(userPath, async (route) => {
    await sending;
    await route.continue();
  });
  await button(row(page, twin), "common.delete").click();
  await page.locator("main input.admin-search").fill(twin.slice(0, -1));
  await page.waitForURL((address) => address.searchParams.get("q") === twin.slice(0, -1));
  await row(page, twin).waitFor();
  await page.waitForFunction(() => !document.querySelector(".stale-guard.is-stale"));
  const list = (address) => address.pathname === "/api/admin/users/";
  await page.route(list, (route) => route.fulfill(failure));
  send();
  await page.locator("main .load-error").first().waitFor();
  assert.equal(await row(page, twin).count(), 0, `${lang}: a deleted user is still listed`);
  await page.unroute(list);
  await page.unroute(userPath);
  step("late deletion");

  // CR-01: a class, which also removes what this run created in it.
  await page.goto(url(`/admin/classes?q=${tag}`));
  await row(page, `${tag} room`).waitFor();
  await unrefreshable(
    page,
    (path) => path === "/api/admin/classes/",
    () => button(row(page, `${tag} room`), "common.delete").click(),
    gone(page, `${tag} room`),
  );
  step("class deletion");
};
