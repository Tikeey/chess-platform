const assert = require("node:assert/strict");

// Delay delivery of an actual response, leaving the server free to process newer actions.
async function delay(page, path, method, trigger, pending) {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const match = (r) => new URL(r.url()).pathname === path && r.method() === method;
  const pattern = "**" + path;
  let served;
  const ready = new Promise((resolve) => { served = resolve; });
  const handler = async (route) => {
    if (!match(route.request())) return route.continue();
    const response = await route.fetch({ timeout: 10000 }).catch(() => null);
    if (!response) {
      served(null);
      return route.abort();
    }
    served(response.status());
    await gate;
    await route.fulfill({ response });
  };
  await page.route(pattern, handler);
  try {
    const sent = page.waitForRequest(match);
    await trigger();
    const request = await sent;
    assert.equal(await ready, 200);
    await pending();
    const finished = page.waitForResponse((r) => r.request() === request);
    release();
    await (await finished).finished();
  } finally {
    release();
    await page.unroute(pattern, handler);
  }
}

module.exports = async ({ register, tag, lang, btn, goto, fill, submit, password, step }) => {
  const labels = { en: "English", ru: "Русский", kk: "Қазақша" };
  const [other, last] = Object.keys(labels).filter((l) => l !== lang);
  const a = await register(tag + "a");
  const p = await a.context().newPage();
  p.setDefaultTimeout(12000);
  const choose = (l) => p.locator("header .lang-switch button").filter({ hasText: l.toUpperCase() }).click();
  const save = async (l) => {
    await choose(l);
    await p.waitForSelector('html[lang=' + l + '] header .lang-switch[aria-busy=false]');
  };
  const profile = async (l) => {
    await p.click(".account-name");
    await p.click('.account-actions a[href="/profile"]');
    await p.waitForSelector(".profile-next");
    const user = await p.evaluate(async () => (await (await fetch("/api/auth/me/")).json()).user);
    assert.equal(user.language, l);
    assert.equal(await p.getAttribute("html", "lang"), l);
    assert.equal(await p.locator(".profile-account dd").nth(1).innerText(), labels[l]);
  };
  await goto(p, "/leaderboard");
  await p.waitForSelector(".ranking tbody tr");
  await btn(a, "onboarding.skip").click();
  await a.waitForURL((url) => url.pathname === "/");
  await delay(p, "/api/onboarding/", "GET", () => p.click('nav a[href="/"]'), () => save(other));
  await p.waitForSelector(".club-cta");
  await profile(other);
  const enter = () => p.click('.profile-next a[href="/onboarding"]');
  await delay(p, "/api/onboarding/", "GET", enter, () => save(lang));
  await p.waitForSelector(".onboarding-form");
  await profile(lang);
  await enter();
  await p.check("input[value=rules]");
  await p.check("input[value=tactics]");
  await delay(p, "/api/onboarding/", "POST", () => submit(p), () => save(other));
  await p.waitForSelector(".onboarding-steps");
  await profile(other);
  step("late home, questionnaire and placement responses preserve language");

  const second = await register(tag + "b");
  await delay(second, "/api/onboarding/skip/", "POST", () => btn(second, "onboarding.skip").click(), async () => {
    await second.click('nav a[href="/leaderboard"]');
    await second.waitForSelector(".ranking tbody tr");
  });
  await second.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(new URL(second.url()).pathname, "/leaderboard");
  const writes = [];
  p.on("request", (r) => {
    if (r.method() === "PATCH" && r.url().endsWith("/api/auth/me/")) writes.push(r.postDataJSON().language);
  });
  await delay(p, "/api/auth/me/", "PATCH", () => choose(lang), async () => {
    await choose(last);
    await p.click(".account-name");
    await p.click(".account-actions button");
    await p.click('header a[href="/login"]');
    await fill(p, { login: tag + "b", password });
    await submit(p);
    await p.waitForSelector(".account-name");
  });
  await profile(lang);
  assert.equal(await p.locator(".profile-name").innerText(), tag + "b");
  assert.deepEqual(writes, [lang]);
  await p.reload();
  await p.waitForSelector("html[lang=" + lang + "] .profile-next");
  step("queued language writes stop at logout");

  // The old tab still displays account A, but the browser now sends account B's cookie.
  const refused = a.waitForResponse((r) => r.request().method() === "PATCH" && r.url().endsWith("/api/auth/me/"));
  await a.locator("header .lang-switch button").filter({ hasText: last.toUpperCase() }).click();
  assert.equal((await refused).status(), 409);
  await a.waitForSelector(".lang-switch [role=alert]");
  await p.reload();
  await p.waitForSelector("html[lang=" + lang + "] .profile-next");
  step("the previous tab cannot change the new account language");
};
