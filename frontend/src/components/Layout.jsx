import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";
import LanguageSwitcher from "./LanguageSwitcher.jsx";

export default function Layout() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    // Leave the current page first. Otherwise a protected page (e.g. /admin/...) sees
    // user = null, redirects to /login and remembers itself as "from", so the next
    // account to log in is sent back to a page it may not be allowed to see.
    navigate("/", { replace: true });
    await logout();
  }

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true" />
          {t("app.name")}
        </Link>

        <nav className="nav" aria-label={t("nav.label")}>
          <NavLink to="/" end>
            {t("nav.home")}
          </NavLink>
          {user && <NavLink to="/classes">{t("nav.classes")}</NavLink>}
          {user && <NavLink to="/assignments">{t("nav.assignments")}</NavLink>}
          {user && <NavLink to="/puzzles">{t("nav.puzzles")}</NavLink>}
          {user && <NavLink to="/leaderboard">{t("nav.leaderboard")}</NavLink>}
          {user && <NavLink to="/profile">{t("nav.profile")}</NavLink>}
          {user?.role === "admin" && (
            <NavLink to="/admin/teacher-requests">{t("nav.teacherRequests")}</NavLink>
          )}
        </nav>

        <div className="topbar-right">
          <LanguageSwitcher />
          {user ? (
            <div className="account">
              <span className="account-name">
                {user.username}
                <span className={`badge role-${user.role}`}>{t(`roles.${user.role}`)}</span>
                <span className="rating" title={t("profile.rating")}>
                  {user.rating}
                </span>
              </span>
              <button type="button" className="button ghost" onClick={handleLogout}>
                {t("auth.logout")}
              </button>
            </div>
          ) : (
            user === null && (
              <div className="account">
                <Link className="button ghost" to="/login">
                  {t("auth.login")}
                </Link>
                <Link className="button" to="/register">
                  {t("auth.register")}
                </Link>
              </div>
            )
          )}
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
