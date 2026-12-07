import { useTranslation } from "react-i18next";
import { Link, Outlet } from "react-router-dom";

import LanguageSwitcher from "./LanguageSwitcher.jsx";

export default function Layout() {
  const { t } = useTranslation();

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true" />
          {t("app.name")}
        </Link>
        <LanguageSwitcher />
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
