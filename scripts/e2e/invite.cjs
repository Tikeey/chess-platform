// D02-01: a class invitation survives every way of switching between the two forms.
// CLUB2026 is the seeded private class. Part of the layout suite.
const assert = require("node:assert/strict");

const CODE = "/join/CLUB2026";
const CLASS = "Chess club: group A";

module.exports = async ({ fresh, base, lang, tag, language, fill, password }) => {
  const url = (p) => base + p;
  const path = (p) => new URL(p.url()).pathname;

  async function guest(width, start) {
    const p = await fresh();
    await p.goto(url("/"));
    await language(p);
    await p.setViewportSize({ width, height: width < 900 ? 844 : 768 });
    await p.goto(url(start));
    await p.locator(".auth, .guest-home").first().waitFor();
    return p;
  }
  // A link in the top bar; on a narrow screen it is inside the menu.
  async function top(p, href) {
    // The header is behind the dialog: close it first. The invitation must survive that.
    if (await p.locator("dialog[open]").count()) {
      await p.locator(".auth-close").click();
      await p.waitForURL(url("/"));
      await p.locator("dialog").waitFor({ state: "detached" });
    }
    const toggle = p.locator("header .menu-toggle");
    if (await toggle.isVisible()) await toggle.click();
    await p.locator(`header .account a[href="${href}"]`).click();
    await p.waitForURL(url(href));
    await p.locator(".auth").waitFor();
  }
  async function form(p, href) {
    await p.locator(`.auth-switch a[href="${href}"]`).click();
    await p.waitForURL(url(href));
  }
  async function register(p, name) {
    await fill(p, { username: name, email: `${name}@example.com`, password });
    await p.locator(".auth button[type=submit]").click();
  }
  async function arrives(p, where) {
    await p.waitForURL((u) => u.pathname !== "/register" && u.pathname !== "/login");
    assert.equal(path(p), CODE, `${lang}: ${where}`);
    await p.getByRole("heading", { name: CLASS }).waitFor();
  }

  // Sign up through the top bar (1366) and the mobile menu (390), after going back and
  // forth, clicking the page already open and reloading.
  for (const [width, id] of [[1366, "d"], [390, "m"]]) {
    const p = await guest(width, CODE);
    for (const href of ["/register", "/login", "/login", "/register", "/register"]) await top(p, href);
    await p.reload();
    await p.locator(".auth-note").waitFor();
    await register(p, `${tag}iv${id}`);
    await arrives(p, `sign up from the header at ${width}`);
  }
  // Log in, with the links of the header and of the form mixed.
  for (const width of [1366, 390]) {
    const p = await guest(width, CODE);
    await top(p, "/register");
    await form(p, "/login");
    await top(p, "/register");
    await top(p, "/login");
    await p.reload();
    await fill(p, { login: "alex", password: "demo-student-2026" });
    await p.locator(".auth button[type=submit]").click();
    await arrives(p, `log in after switching at ${width}`);
  }
  // Without an invitation nothing changes.
  const ordinary = await guest(1366, "/");
  await top(ordinary, "/register");
  await register(ordinary, `${tag}ivo`);
  await ordinary.waitForURL(url("/onboarding"));
  const back = await guest(390, "/");
  await top(back, "/register");
  await top(back, "/login");
  await fill(back, { login: "alex", password: "demo-student-2026" });
  await back.locator(".auth button[type=submit]").click();
  await back.waitForURL(url("/"));
};
