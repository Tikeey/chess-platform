// D02-02: the messages of a refused form follow the language, without a new submit.
// Part of the layout suite.
const assert = require("node:assert/strict");

const DICTIONARY = Object.fromEntries(
  ["ru", "kk", "en"].map((code) => [code, require(`../../frontend/src/i18n/locales/${code}.json`)]),
);

module.exports = async ({ fresh, base, lang, language, fill }) => {
  const url = (p) => base + p;
  // Both other languages, then back to the suite's own.
  const others = [...["ru", "kk", "en"].filter((code) => code !== lang), lang];
  const p = await fresh();
  const posts = [];
  p.on("request", (r) => r.method() === "POST" && posts.push(new URL(r.url()).pathname));
  await p.goto(url("/register"));
  await language(p);

  async function pick(code) {
    await p.locator("dialog[open] .lang-switch button[title]").filter({ hasText: code.toUpperCase() }).click();
    await p.locator(`html[lang=${code}] dialog[open] .lang-switch[aria-busy="false"] button.active`).waitFor();
  }
  const focused = () => p.evaluate(() => document.activeElement.id);
  const values = () => p.locator(".auth input").evaluateAll((inputs) => inputs.map((input) => input.value));
  const submit = p.locator(".auth button[type=submit]");

  // Field errors on sign up.
  await fill(p, { username: "dmitry", email: "not-an-email", password: "1" });
  const reply = p.waitForResponse((r) => r.url().endsWith("/api/auth/register/"));
  await submit.click();
  const { fields } = await (await reply).json();
  await p.locator("#username-error").waitFor();
  assert.equal(await focused(), "username");
  const before = await values();
  const count = posts.length;
  await p.locator("#password").focus();
  await p.keyboard.type("2");
  assert.equal(await focused(), "password", "typing moved the focus");
  await p.locator("#password").fill("1");
  for (const code of others) {
    await pick(code);
    for (const [name, codes] of Object.entries(fields)) {
      const expected = codes.map((c) => DICTIONARY[code].errors[c]).join(" ");
      assert.equal(await p.locator(`#${name}-error`).innerText(), expected, `${code}: ${name}`);
      const field = p.locator(`#${name}`);
      assert.equal(await field.getAttribute("aria-invalid"), "true");
      assert.ok((await field.getAttribute("aria-describedby")).includes(`${name}-error`));
    }
    assert.notEqual(await focused(), "username", `${code}: the language switch moved the focus`);
    assert.deepEqual(await values(), before);
  }
  assert.equal(posts.length, count, "a language switch sent something");
  assert.equal(new URL(p.url()).pathname, "/register");
  // The same answer again takes the focus again.
  await p.locator("#password").press("Enter");
  await p.waitForFunction(() => document.activeElement.id === "username");

  // A form message without an answer from the server (the failure is simulated).
  const alert = p.locator(".auth .alert.error");
  await p.route("**/api/auth/register/", (route) => route.abort());
  await submit.click();
  await alert.waitFor();
  for (const code of others) {
    await pick(code);
    assert.equal(await alert.innerText(), DICTIONARY[code].errors.network, `${code}: sign up alert`);
  }
  await p.unroute("**/api/auth/register/");

  // A form error on log in, then the same while the answer is delayed (simulated).
  await p.goto(url("/login"));
  await fill(p, { login: "nobody-here", password: "wrong-password" });
  await submit.click();
  await alert.waitFor();
  const typed = await values();
  for (const code of others) {
    await pick(code);
    assert.equal(await alert.innerText(), DICTIONARY[code].errors.invalid_credentials, `${code}: log in alert`);
    assert.equal(await alert.getAttribute("role"), "alert");
    assert.deepEqual(await values(), typed);
  }
  const api = "**/api/auth/login/";
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await p.route(api, async (route) => {
    await held;
    await route.continue();
  });
  const sent = posts.length;
  await submit.click();
  await p.locator(".auth button[type=submit]:disabled").waitFor();
  await pick(others[0]);
  release();
  await alert.waitFor();
  assert.equal(await alert.innerText(), DICTIONARY[others[0]].errors.invalid_credentials, "delayed reply");
  assert.equal(posts.length, sent + 1);
  assert.equal(new URL(p.url()).pathname, "/login");
  await p.unroute(api);
};
