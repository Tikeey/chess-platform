const assert = require("node:assert/strict");
// Design 05: profile states, errors that follow the language, ranking fields, the demo
// plan and its return route, long names and narrow screens. Called by student.cjs.
module.exports = async (context) => {
  const { register, fresh, tag, lang, base, t, step, btn, goto, see, fill, submit, solve, password } = context;
  const dicts = Object.fromEntries(["ru", "kk", "en"].map((l) => [l, require(`../../frontend/src/i18n/locales/${l}.json`)]));
  const word = (l, key) => key.split(".").reduce((a, b) => a[b], dicts[l]);
  const others = ["ru", "kk", "en"].filter((l) => l !== lang);
  const switchTo = async (p, l) => {
    await p.locator(".lang-switch button[title]").filter({ hasText: l.toUpperCase() }).click();
    await p.locator(`html[lang=${l}] .lang-switch button.active:not(:disabled)`).waitFor();
  };
  const exact = (p, text) => p.locator("main").getByText(text, { exact: true }).first();
  const onProfile = async (p) => {
    await goto(p, "/profile");
    await see(p, ".profile-hero");
  };
  const noOverflow = async (p, where) => {
    const excess = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(excess <= 1, `${where}: overflow ${excess}px`);
  };

  // A new account: 1500 points are not a level. Then a running test, then a finished one.
  const a = await register(tag + "a");
  await onProfile(a);
  const nextLink = a.locator(".profile-next a");
  await nextLink.filter({ hasText: t("onboarding.takeTest") }).waitFor();
  assert.equal(await a.locator(".profile-rating").innerText(), "1500");
  assert.equal(await a.locator(".profile-level").innerText(), t("levels.unknown"));
  await goto(a, "/onboarding");
  await a.locator("input[value=rules]").check();
  await a.locator("input[value=basics]").check();
  await submit(a);
  await see(a, ".onboarding-steps a");
  await onProfile(a);
  await nextLink.filter({ hasText: t("home.continueTest") }).waitFor();
  await exact(a, t("onboarding.progress").replace("{{done}}", "0")).waitFor();
  assert.equal(await exact(a, t("onboarding.takeTest")).count(), 0);
  assert.equal(await a.locator(".profile-level").innerText(), t("levels.unknown"));
  await nextLink.click();
  for (let i = 0; i < 3; i++) {
    await a.locator(".onboarding-steps a").first().click();
    await solve(a);
    await a.locator('.actions a[href="/onboarding"]').click();
    await see(a, ".onboarding-steps, .onboarding-result");
    if (i === 0) {
      await onProfile(a);
      await exact(a, t("onboarding.progress").replace("{{done}}", "1")).waitFor();
      await nextLink.click();
    }
  }
  await onProfile(a);
  await nextLink.filter({ hasText: t("home.solvePuzzles") }).waitFor();
  assert.equal(await a.locator(".profile-level").innerText(), t("levels.advanced"));
  assert.equal(await a.locator('main a[href="/onboarding"]').count(), 0);
  step("profile: new, test running, test finished");

  // Skipped, then one rated puzzle: calibrating, and the test is never offered again.
  const s = await register(tag + "s");
  await btn(s, "onboarding.skip").click();
  await s.waitForURL((url) => url.pathname !== "/onboarding");
  await onProfile(s);
  await s.locator('.profile-next a[href="/onboarding"]').waitFor();
  await goto(s, "/puzzles");
  await btn(s, "puzzles.next").first().click();
  await solve(s);
  await onProfile(s);
  await exact(s, t("profile.calibrating")).waitFor();
  assert.equal(await s.locator(".profile-level").innerText(), t("levels.unknown"));
  assert.equal(await s.locator('main a[href="/onboarding"]').count(), 0);
  step("profile: skipped, calibrating");

  // The failed state of the test is not an offer: an error with Retry.
  const down = (route) => route.fulfill({ status: 500, headers: { "x-e2e-injected": "1" }, body: "boom" });
  const c = await register(tag + "c");
  await c.route("**/api/onboarding/", down);
  await goto(c, "/profile");
  await see(c, "main .load-error");
  assert.equal(await c.locator(".profile-next").count(), 0);
  await c.unroute("**/api/onboarding/", down);
  await c.locator("main .load-error button").click();
  await c.locator('.profile-next a[href="/onboarding"]').waitFor();

  // Teacher request: a stored failure is shown in the current language.
  let posts = 0;
  let release;
  const refuse = async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    posts += 1;
    if (release) await release;
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ code: "validation_error", fields: { message: ["max_length"] }, errors: ["duplicate_record"] }),
    });
  };
  await c.route("**/api/teacher-requests/mine/", refuse);
  const form = c.locator("form:has(#message)");
  const shown = async (l) => {
    await form.locator(".alert.error").getByText(word(l, "errors.duplicate_record"), { exact: true }).waitFor();
    assert.equal(await c.locator("#message-error").innerText(), word(l, "errors.max_length"));
  };
  await fill(c, { message: "Kept text" });
  await form.locator("button").click();
  await shown(lang);
  for (const l of [...others, lang]) {
    await switchTo(c, l);
    await shown(l);
  }
  assert.equal(await c.locator("#message").inputValue(), "Kept text");
  assert.equal(await c.locator("#message").getAttribute("aria-invalid"), "true");
  assert.match(await c.locator("#message").getAttribute("aria-describedby"), /message-error/);
  assert.equal(posts, 1, "a language change sends nothing again");

  // The answer arrives after the language changed; focus stays where the person put it.
  let open;
  release = new Promise((resolve) => (open = resolve));
  try {
    await form.locator("button").click();
    await switchTo(c, others[0]);
    await c.locator("#message").focus();
  } finally {
    open();
  }
  await shown(others[0]);
  assert.equal(await c.evaluate(() => document.activeElement.id), "message");
  assert.equal(await c.locator("#message").inputValue(), "Kept text");
  assert.equal(posts, 2);
  await switchTo(c, lang);
  await c.unroute("**/api/teacher-requests/mine/", refuse);

  // Password errors follow the language too (a real refusal from the server).
  await fill(c, { current_password: "wrong-" + password, new_password: password + "y" });
  await c.locator("form:has(#current_password) button").click();
  await see(c, "#current_password-error");
  const first = await c.locator("#current_password-error").innerText();
  await switchTo(c, others[1]);
  await c.waitForFunction((old) => document.querySelector("#current_password-error").innerText !== old, first);
  await switchTo(c, lang);
  assert.equal(await c.locator("#current_password-error").innerText(), first);
  step("errors follow the language, delayed answer, focus kept");

  // Class comparison: the server's order, ranks and values, and a text cue for own classes.
  await goto(c, "/classes?tab=public");
  await c.locator("a.class-card").filter({ hasText: "Endgame essentials" }).click();
  await btn(c, "classes.joinCourse").click();
  await btn(c, "classes.leave").waitFor();
  const room = new URL(c.url()).pathname;
  const answer = c.waitForResponse((r) => r.url().endsWith("/api/classes/ranking/"));
  await goto(c, "/leaderboard");
  const { classes } = await (await answer).json();
  await see(c, ".ranking tbody tr");
  const rows = await c.locator(".ranking tbody tr").evaluateAll((trs) =>
    trs.map((tr) => ({
      rank: tr.cells[0].firstElementChild.textContent,
      title: tr.cells[1].querySelector("a").textContent,
      mine: Boolean(tr.cells[1].querySelector(".ranking-mine")),
      teacher: tr.cells[2].textContent,
      active: tr.cells[3].textContent,
      average: tr.cells[4].textContent,
    })),
  );
  assert.deepEqual(
    rows,
    classes.map((row) => ({
      rank: row.rank === null ? "—" : String(row.rank),
      title: row.title,
      mine: row.is_mine,
      teacher: row.owner.username,
      active: `${row.active_count} / ${row.members_count}`,
      average: row.average_rating === null ? t("leaderboard.noActive") : String(row.average_rating),
    })),
  );
  assert.ok(rows.some((row) => row.mine));

  // Standings inside the class: a member without a level has no place.
  await goto(c, room + "?tab=leaderboard");
  const own = c.locator(".ranking tbody tr").filter({ hasText: tag + "c" });
  await own.waitFor();
  assert.equal(await own.locator("td.rank").locator(".rank-mark").count(), 0);
  assert.equal(await own.locator("td.rank .visually-hidden").textContent(), t("leaderboard.unranked"));
  assert.ok((await own.innerText()).includes(t("leaderboard.noLevel")));
  assert.equal(await own.locator(".ranking-mine").textContent(), t("leaderboard.you"));
  assert.equal(await own.locator("td").nth(3).textContent(), "0");
  await c.locator(".class-standings h2").filter({ hasText: t("leaderboard.standingsHeading") }).waitFor();
  await goto(c, room);
  await btn(c, "classes.leave").click();
  await btn(c, "classes.joinCourse").waitFor();

  // Simulated data: a tie, no average, an inactive class and 150-character names.
  const long = "W".repeat(150);
  const sample = (id, title, rank, average, active, mine) => ({
    id, title, type: "private", owner: { id, username: long }, members_count: 3,
    active_count: active, average_rating: average, is_mine: mine, can_open: false, rank,
  });
  const fake = (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        active_days: 14,
        classes: [sample(1, long, 1, 1500, 2, true), sample(2, "Tie", 1, 1500, 1, false), sample(3, "Third", 3, 1400, 1, false), sample(4, "Empty", null, null, 0, false)],
      }),
    });
  await c.route("**/api/classes/ranking/", fake);
  await goto(c, "/leaderboard");
  await see(c, ".ranking tbody tr");
  assert.deepEqual(
    await c.locator(".ranking td.rank > :first-child").allTextContents(),
    ["1", "1", "3", "—"],
  );
  assert.equal(await c.locator(".ranking .rank-mark.is-top1").count(), 2);
  assert.equal(await c.locator(".ranking tbody tr").last().locator("td").last().textContent(), t("leaderboard.noActive"));
  for (const width of [320, 390, 768, 1024, 1366]) {
    await c.setViewportSize({ width, height: 800 });
    await c.waitForTimeout(300); // the layout follows the width one render later
    await noOverflow(c, `ranking long names at ${width}`);
  }
  await c.unroute("**/api/classes/ranking/", fake);
  step("rankings: server order, ties, no place, own classes, long names");

  // The demo plan: the return route, the price and terms next to the one action.
  await c.setViewportSize({ width: 390, height: 844 });
  await goto(c, "/premium?next=" + encodeURIComponent("/classes?tab=private"));
  await see(c, ".plan-action");
  await exact(c, t("premium.neededToJoin")).waitFor();
  const action = c.locator(".plan-action .button");
  assert.equal(await action.count(), 1);
  assert.equal(await action.innerText(), t("premium.upgrade"));
  await c.locator(".plan-action").getByText(t("premium.demoNote"), { exact: true }).waitFor();
  assert.match(await c.locator(".plan-premium .plan-price").innerText(), /4.?990/);
  // The plan with the action comes first on a phone.
  assert.ok(
    (await c.locator(".plan-premium").boundingBox()).y < (await c.locator(".plan-free").boundingBox()).y,
  );
  assert.equal(await c.locator("main input").count(), 0, "no payment fields");
  await c.route("**/api/plan/upgrade/", down);
  await action.click();
  await c.locator(".plan-action .alert.error").getByText(t("errors.unknown"), { exact: true }).waitFor();
  await switchTo(c, others[0]);
  await c.locator(".plan-action .alert.error").getByText(word(others[0], "errors.unknown"), { exact: true }).waitFor();
  await switchTo(c, lang);
  await c.unroute("**/api/plan/upgrade/", down);
  await action.focus();
  await c.keyboard.press("Enter");
  await c.waitForURL(base + "/classes?tab=private");
  await goto(c, "/premium?next=" + encodeURIComponent("/classes?tab=private"));
  await c.locator('.plan-action a[href="/classes?tab=private"]').waitFor();
  await btn(c, "premium.cancel").click();
  await btn(c, "premium.upgrade").waitFor();
  await goto(c, "/premium?next=//example.com");
  await see(c, ".plan-action");
  assert.equal(await exact(c, t("premium.neededToJoin")).count(), 0, "an outside address is ignored");
  step("plan: return route, errors, keyboard, cancel");

  // Widths, both themes and contrast, with the longest username.
  const name = (tag + "_").padEnd(150, "m");
  const w = await register(name);
  await btn(w, "onboarding.skip").click();
  await w.waitForURL((url) => url.pathname !== "/onboarding");
  for (const colorScheme of ["light", "dark"]) {
    await w.emulateMedia({ colorScheme });
    for (const [path, ready] of [["/profile", ".profile-next"], ["/premium", ".plan-action"], ["/leaderboard", ".ranking tbody tr"]]) {
      await goto(w, path);
      await see(w, ready);
      for (const width of [320, 360, 390, 768, 1024, 1366, 1920]) {
        await w.setViewportSize({ width, height: 800 });
        await w.waitForTimeout(300); // the layout follows the width one render later
        await noOverflow(w, `${path} ${colorScheme} ${width}`);
        const hidden = await w.locator("main .button").evaluateAll((els, width) =>
          els.filter((el) => el.getBoundingClientRect().right > width + 1).map((el) => el.textContent), width);
        assert.deepEqual(hidden, [], `${path} ${width}: actions on screen`);
      }
    }
    await goto(w, "/premium");
    await see(w, ".plan-action");
    for (const selector of [".plan-demo", ".plan-action .button"]) assert.ok((await ratio(w, selector)) >= 4.5, `${colorScheme} ${selector}`);
    await goto(w, "/profile");
    await see(w, ".profile-next");
    for (const selector of [".profile-next strong", ".profile-next .button"]) assert.ok((await ratio(w, selector)) >= 4.5, `${colorScheme} ${selector}`);
  }
  await w.locator(".profile-name").getByText(name, { exact: true }).waitFor();

  // Keyboard order follows the page, and focus is visible.
  await w.setViewportSize({ width: 1366, height: 768 });
  await w.locator(".profile-next a").focus();
  const order = [];
  for (let i = 0; i < 6; i++) {
    await w.keyboard.press("Tab");
    order.push(
      await w.evaluate(() => {
        const el = document.activeElement;
        if (getComputedStyle(el).outlineStyle === "none") return "no outline " + el.outerHTML.slice(0, 80);
        return el.id || el.getAttribute("href") || el.closest("form")?.querySelector("input, textarea").id + " button";
      }),
    );
  }
  assert.deepEqual(order, ["/premium", "message", "message button", "current_password", "new_password", "current_password button"]);
  step("widths, themes, contrast, keyboard");

  // A teacher needs no plan and is not offered one. Signed in without changing the language.
  const teacher = await fresh();
  await goto(teacher, "/login");
  await fill(teacher, { login: "teacher", password: "demo-teacher-2026" });
  await submit(teacher);
  await see(teacher, ".account-name");
  await goto(teacher, "/profile");
  await see(teacher, ".profile-account");
  assert.equal(await teacher.locator('main a[href="/premium"], main form:has(#message)').count(), 0);
  assert.equal(await teacher.locator("form:has(#current_password)").count(), 1);
  step("teacher profile");
  await newerChanges(context);
};

// D05-01 and D05-02: a slow answer brings only its own fields. The server answers first, the
// language changes (or the session does), and only then does the answer arrive.
async function newerChanges({ register, tag, lang, base, t, step, btn, see, fill, submit, solve, goto, password }) {
  const dicts = Object.fromEntries(["ru", "kk", "en"].map((l) => [l, require(`../../frontend/src/i18n/locales/${l}.json`)]));
  const word = (l, key) => key.split(".").reduce((a, b) => a[b], dicts[l]);
  const labels = { ru: "Русский", kk: "Қазақша", en: "English" };
  const other = ["ru", "kk", "en"].find((l) => l !== lang);
  // Everything is collected, so that one run shows every case that is wrong.
  const wrong = [];
  const same = (actual, expected, what) => {
    if (actual !== expected) wrong.push(`${what}: ${actual} instead of ${expected}`);
  };
  const me = (p) => p.evaluate(() => fetch("/api/auth/me/").then((r) => r.json()).then((d) => d.user));
  async function hold(page, pattern) {
    let open, arrived;
    const gate = new Promise((resolve) => (open = resolve));
    const served = new Promise((resolve) => (arrived = resolve));
    const handler = async (route) => {
      const response = await route.fetch();
      arrived();
      await gate;
      await route.fulfill({ response }).catch(() => {});
    };
    await page.route(pattern, handler);
    return {
      served,
      async release() {
        const done = page.waitForResponse(pattern);
        open();
        await done;
        await page.waitForTimeout(400);
        await page.unroute(pattern, handler);
      },
      open,
    };
  }
  async function switchSaved(p, l) {
    const saved = p.waitForResponse((r) => r.request().method() === "PATCH" && r.url().endsWith("/api/auth/me/"));
    await p.locator(".lang-switch button[title]").filter({ hasText: l.toUpperCase() }).click();
    assert.equal((await saved).status(), 200);
    await p.locator(`html[lang=${l}] .lang-switch button.active:not(:disabled)`).waitFor();
  }
  // In-app navigation: a reload would read the account again and hide the defect.
  async function toProfile(p) {
    await p.locator(".account-name").click();
    await p.locator('#account-panel a[href="/profile"]').click();
    await see(p, ".profile-hero");
  }
  const writes = (p) => {
    const seen = [];
    p.on("request", (r) => {
      if (r.method() !== "GET" && r.url().includes("/api/")) seen.push(`${r.method()} ${new URL(r.url()).pathname}`);
    });
    return seen;
  };
  async function agrees(p, language, what) {
    const server = await me(p);
    same(server.language, language, `${what}: server language`);
    same(await p.evaluate(() => document.documentElement.lang), language, `${what}: document language`);
    same(await p.locator(".profile-account dd").nth(-2).innerText(), labels[language], `${what}: language on the profile`);
    same(await p.locator(".profile-rating").innerText(), String(server.rating), `${what}: rating`);
    same(await p.locator(".profile-level").innerText(), word(language, `levels.${server.level ?? "unknown"}`), `${what}: level`);
    const plan = p.locator('.profile-account a[href="/premium"]').locator("..");
    same((await plan.innerText()).split(" · ")[0], word(language, `premium.plans.${server.access_tier}`), `${what}: plan`);
    return server;
  }
  const wrongMove = (p) =>
    p.evaluate(async () => {
      const { Chess } = await import("/@id/chess.js");
      const id = location.pathname.split("/").pop();
      const { position_fen } = await (await fetch(`/api/puzzles/${id}/`)).json();
      // Not a mate and not a promotion: certainly not a solution, unless it is the listed one.
      return new Chess(position_fen)
        .moves({ verbose: true })
        .filter((m) => !m.san.includes("#") && !m.promotion)
        .map((m) => m.from + m.to);
    });

  // Another tab moves placement on while this one reads it.
  const transitions = {
    skipped: {
      next: "onboarding.takeTest",
      act: async (a) => {
        await btn(a, "onboarding.skip").click();
        await a.waitForURL((url) => url.pathname !== "/onboarding");
      },
    },
    started: {
      next: "home.continueTest",
      act: async (a) => {
        await a.locator("input[value=rules]").check();
        await a.locator("input[value=basics]").check();
        await submit(a);
        await see(a, ".onboarding-steps a");
      },
    },
    completed: {
      next: "home.solvePuzzles",
      act: async (a) => {
        await transitions.started.act(a);
        for (let i = 0; i < 3; i++) {
          await a.locator(".onboarding-steps a").first().click();
          if (i < 2) await solve(a);
          else {
            // One mistake, so that the rating changes as well.
            await see(a, ".puzzle h1");
            const fixtureId = (await a.locator(".puzzle h1").innerText()).split("#").pop();
            const line = require("node:fs")
              .readFileSync(require("node:path").join(__dirname, "../../backend/apps/puzzles/fixtures/lichess_puzzles.csv"), "utf8")
              .split(/\r?\n/)
              .find((row) => row.startsWith(fixtureId + ","));
            const right = line.split(",")[2].split(" ")[1].slice(0, 4);
            const uci = (await wrongMove(a)).find((m) => m !== right);
            await a.locator(`.board [data-square="${uci.slice(0, 2)}"]`).click();
            await a.locator(`.board [data-square="${uci.slice(2, 4)}"]`).click();
            await see(a, ".puzzle-status.failed");
          }
          await a.locator('.actions a[href="/onboarding"]').click();
          await see(a, ".onboarding-steps, .onboarding-result");
        }
      },
    },
    calibrating: {
      next: "home.solvePuzzles",
      act: async (a) => {
        await transitions.skipped.act(a);
        await goto(a, "/puzzles");
        await btn(a, "puzzles.next").first().click();
        await solve(a);
      },
    },
  };
  let n = 0;
  for (const [kind, { act, next }] of Object.entries(transitions)) {
    const a = await register(`${tag}p${n++}`);
    const b = await a.context().newPage();
    b.setDefaultTimeout(12000);
    b.on("pageerror", (e) => wrong.push(`${kind}: ${e.message}`));
    await goto(b, "/leaderboard");
    await see(b, ".ranking tbody tr");
    await act(a);
    const sent = writes(b);
    const read = await hold(b, "**/api/onboarding/");
    try {
      await toProfile(b);
      await read.served;
      await switchSaved(b, other);
      await read.release();
    } finally {
      read.open();
    }
    const nextLink = b.locator(".profile-next a");
    await nextLink.filter({ hasText: word(other, next) }).waitFor();
    const server = await agrees(b, other, kind);
    if (kind === "completed") same(server.rating, 1300, "completed: one mistake");
    same(sent.join(), "PATCH /api/auth/me/", `${kind}: writes`);
    await b.reload();
    await see(b, `html[lang=${other}] .profile-next`);
    await agrees(b, other, `${kind} after reload`);
  }
  step("placement read after a language change");

  // The plan answers arrive late as well.
  const u = await register(`${tag}pay`);
  await btn(u, "onboarding.skip").click();
  await u.waitForURL((url) => url.pathname !== "/onboarding");
  let shown = lang;
  for (const [action, button, tier] of [["upgrade", "premium.upgrade", "premium"], ["cancel", "premium.cancel", "free"]]) {
    const language = shown === lang ? other : lang;
    await goto(u, "/premium");
    await see(u, ".plan-action");
    const sent = writes(u);
    const answer = await hold(u, `**/api/plan/${action}/`);
    try {
      await u.locator(".plan-action button").filter({ hasText: word(shown, button) }).click();
      await answer.served;
      await switchSaved(u, language);
      assert.equal(await u.locator(".plan-action button").isDisabled(), true);
      await answer.release();
    } finally {
      answer.open();
    }
    await see(u, `.plan-${tier}.current`);
    await toProfile(u);
    same((await agrees(u, language, action)).access_tier, tier, `${action}: server plan`);
    same(sent.join(), `POST /api/plan/${action}/,PATCH /api/auth/me/`, `${action}: writes`);
    await u.reload();
    await see(u, `html[lang=${language}] .profile-next`);
    await agrees(u, language, `${action} after reload`);
    shown = language;
  }
  step("upgrade and cancel after a language change");

  // Leaving the page before the answer: the plan still arrives, the person is not moved.
  await goto(u, "/premium?next=" + encodeURIComponent("/classes?tab=private"));
  await see(u, ".plan-action");
  let answer = await hold(u, "**/api/plan/upgrade/");
  try {
    await u.locator(".plan-action button").click();
    await answer.served;
    await toProfile(u);
    await answer.release();
  } finally {
    answer.open();
  }
  same(new URL(u.url()).pathname, "/profile", "left page: address");
  if (new URL(u.url()).pathname !== "/profile") await toProfile(u);
  await agrees(u, shown, "left page");

  // Another account signs in before the answer of the first one arrives.
  const second = await register(`${tag}two`);
  await btn(second, "onboarding.skip").click();
  await second.waitForURL((url) => url.pathname !== "/onboarding");
  const first = await register(`${tag}one`);
  await btn(first, "onboarding.skip").click();
  await first.waitForURL((url) => url.pathname !== "/onboarding");
  await goto(first, "/premium?next=" + encodeURIComponent("/classes?tab=private"));
  await see(first, ".plan-action");
  answer = await hold(first, "**/api/plan/upgrade/");
  try {
    await first.locator(".plan-action button").click();
    await answer.served;
    await first.locator(".account-name").click();
    await btn(first, "auth.logout").click();
    await first.locator('header a[href="/login"]').click();
    await fill(first, { login: `${tag}two`, password });
    await submit(first);
    await see(first, ".account-name");
    await answer.release();
  } finally {
    answer.open();
  }
  await toProfile(first);
  same(await first.locator(".profile-name").innerText(), `${tag}two`, "other session: name");
  await agrees(first, lang, "other session");
  assert.ok(first.url().startsWith(base));
  assert.deepEqual(wrong, []);
  step("late plan answers: left page, another session");
}

// Text against the first solid background behind it.
function ratio(page, selector) {
  return page.locator(selector).first().evaluate((el) => {
    const parse = (value) => {
      // color(srgb r g b) has parts in 0..1; rgb() in 0..255.
      const parts = value.match(/[\d.]+/g).map(Number);
      const scale = value.startsWith("color(") ? 1 : 255;
      return { rgb: parts.slice(0, 3).map((c) => c / scale), alpha: parts[3] ?? 1 };
    };
    const luminance = (rgb) =>
      rgb
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const behind = (node) => {
      for (; node; node = node.parentElement) {
        const colour = parse(getComputedStyle(node).backgroundColor);
        if (colour.alpha !== 0) return colour.rgb;
      }
      return parse(getComputedStyle(document.body).backgroundColor).rgb;
    };
    const [x, y] = [luminance(parse(getComputedStyle(el).color).rgb), luminance(behind(el))].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  });
}
