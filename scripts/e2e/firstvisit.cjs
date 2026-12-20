// Log in and sign up (Design 02 and 02.1). Part of the layout suite; creates three students.
const assert = require("node:assert/strict");

module.exports = async ({ fresh, base, t, lang, tag, step, language, fill, password }) => {
  const url = (p) => base + p;
  const p = await fresh();
  const posts = [];
  p.on("request", (r) => r.method() === "POST" && posts.push(new URL(r.url()).pathname));
  await p.goto(url("/login"));
  await language(p);
  await p.reload();
  await p.locator(`html[lang=${lang}] .auth`).waitFor(); // the language stays
  const submit = p.locator(".auth button[type=submit]");
  const attributes = (id) => p.locator("#" + id).evaluate((el) => [el.labels[0]?.textContent, el.autocomplete, el.type]);
  const noOverflow = async (where) =>
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, `${lang}: overflow, ${where}`);

  for (const scheme of ["light", "dark"]) {
    await p.emulateMedia({ colorScheme: scheme });
    for (const path of ["/login", "/register"]) {
      for (const [width, height] of [[320, 700], [359, 740], [360, 800], [390, 844], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]]) {
        await p.setViewportSize({ width, height });
        await p.goto(url(path));
        await submit.waitFor();
        const where = `${path} ${width} ${scheme}`;
        await noOverflow(where);
        const art = p.locator(".auth-art");
        assert.equal(await art.isVisible(), width >= 900, `${lang}: the picture, ${where}`);
        const card = await p.locator(".auth-card").boundingBox();
        if (width >= 900) assert.ok(card.x + card.width <= (await art.boundingBox()).x, `${lang}: the picture covers the form, ${where}`);
        if (path === "/login" && width === 1366) {
          const button = await submit.boundingBox();
          assert.ok(button.y + button.height <= height, `${lang}: the log in button needs scrolling`);
        }
      }
    }
  }
  await p.emulateMedia({ colorScheme: "light" });
  await p.setViewportSize({ width: 1366, height: 768 });

  await p.goto(url("/login"));
  assert.deepEqual(await attributes("login"), [t("auth.loginField"), "username", "text"]);
  assert.deepEqual(await attributes("password"), [t("auth.password"), "current-password", "password"]);
  assert.equal(await p.locator(".auth-note").count(), 0);
  // Keyboard order: the two fields, the button, the other form; each shows its focus.
  await p.locator("#login").focus();
  const order = ["password", "BUTTON", "/register"];
  for (const expected of order) {
    await p.keyboard.press("Tab");
    const [name, outline] = await p.evaluate(() => {
      const el = document.activeElement;
      return [el.id || el.getAttribute("href") || el.tagName, getComputedStyle(el).outlineStyle];
    });
    assert.equal(name, expected);
    assert.notEqual(outline, "none", `${lang}: no focus ring on ${expected}`);
  }

  // Enter sends once, also when pressed again while the answer is on its way (delayed here).
  const api = "**/api/auth/login/";
  await p.route(api, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await fill(p, { login: "nobody-here", password: "wrong-password" });
  await p.locator("#password").press("Enter");
  await p.locator(".auth button[type=submit]:disabled").waitFor();
  assert.equal(await submit.innerText(), t("common.sending"));
  await p.locator("#password").press("Enter");
  await p.getByText(t("errors.invalid_credentials"), { exact: true }).waitFor();
  await p.unroute(api);
  assert.equal(posts.filter((path) => path === "/api/auth/login/").length, 1, "sent twice");
  assert.equal(await p.locator("#login").inputValue(), "nobody-here");

  // A taken username: the error is on its field, which takes the focus.
  await p.goto(url("/register"));
  assert.deepEqual(await attributes("username"), [t("auth.username"), "username", "text"]);
  assert.deepEqual(await attributes("email"), [t("auth.email"), "email", "email"]);
  assert.equal((await attributes("password"))[1], "new-password");
  assert.equal(await p.locator(".auth-note").innerText(), t("auth.nextTest"));
  await fill(p, { username: "dmitry", email: "someone@example.com", password: "Test-only-45821!" });
  await submit.click();
  await p.locator("#username-error").waitFor();
  assert.equal(await p.evaluate(() => document.activeElement.id), "username");
  assert.equal(new URL(p.url()).pathname, "/register");

  // An invitation stays through both forms.
  await p.goto(url("/join/ABCDEFGH"));
  await p.locator(".auth-note").waitFor();
  for (const [href, note] of [["/register", "auth.inviteNote"], ["/login", "auth.inviteNote"]]) {
    await p.locator(`.auth-switch a[href="${href}"]`).click();
    await p.waitForURL(url(href));
    assert.equal(await p.locator(".auth-note").innerText(), t(note));
  }
  step("log in and sign up: sizes, keyboard, one submit, errors, invitation");

  const context = { fresh, base, lang, tag, language, fill, password };
  await require("./invite.cjs")(context);
  step("invitation through header, menu and form links, to the class card");
  await require("./error-language.cjs")(context);
  step("refused forms follow the language");
};
