import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("localized header and admin navigation for every role", async (t) => {
  globalThis.document = { documentElement: {} };
  // A cache of its own: in the shared one this server replaces the optimized dependencies
  // of a running dev server, which then answers 504 "Outdated Optimize Dep".
  const cacheDir = await mkdtemp(join(tmpdir(), "vite-test-"));
  const vite = await createServer({
    cacheDir,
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
    await rm(cacheDir, { recursive: true, force: true });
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
      // The home page of a signed-in user has the side rail with the current page marked.
      assert.ok(html.includes('class="rail"') && html.includes('aria-current="page"'));
    }
  }
});
