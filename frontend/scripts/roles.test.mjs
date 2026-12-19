import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("localized header and admin navigation for every role", async (t) => {
  globalThis.document = { documentElement: {} };
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [{
      name: "role-fixtures",
      enforce: "pre",
      load(id) {
        if (id.endsWith("/auth/AuthContext.jsx")) {
          return "export const useAuth = () => ({ user: globalThis.fixtureUser })";
        }
      },
    }],
  });
  t.after(async () => {
    await vite.close();
    delete globalThis.document;
    delete globalThis.fixtureUser;
  });
  const { default: i18n, changeLanguage } = await vite.ssrLoadModule("/src/i18n/index.js");
  const { default: Layout } = await vite.ssrLoadModule("/src/components/Layout.jsx");
  for (const code of ["ru", "kk", "en"]) {
    await changeLanguage(code);
    assert.equal(document.title, i18n.t("app.name"));
    assert.equal(document.documentElement.lang, code);
    for (const role of ["student", "teacher", "admin"]) {
      globalThis.fixtureUser = { role, username: "Demo", rating: 1500 };
      const html = renderToStaticMarkup(h(MemoryRouter, null, h(Layout)));
      assert.ok(html.includes(i18n.t(`roles.${role}`)));
      assert.ok(html.includes(i18n.t("nav.assignments")));
      assert.equal(html.includes('href="/admin"'), role === "admin");
    }
  }
});
