import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";
import useDisclosure from "../hooks/useDisclosure.js";
import useMediaQuery, { COMPACT } from "../hooks/useMediaQuery.js";
import LanguageSwitcher from "./LanguageSwitcher.jsx";

function Navigation({ user }) {
  const { t } = useTranslation();
  return (
    <nav className="nav" aria-label={t("nav.label")}>
      <NavLink to="/" end>
        {t("nav.home")}
      </NavLink>
      {user && <NavLink to="/classes">{t("nav.classes")}</NavLink>}
      {user && <NavLink to="/assignments">{t("nav.assignments")}</NavLink>}
      {user && <NavLink to="/puzzles">{t("nav.puzzles")}</NavLink>}
      {user && <NavLink to="/leaderboard">{t("nav.leaderboard")}</NavLink>}
      {user?.role === "admin" && <NavLink to="/admin">{t("nav.admin")}</NavLink>}
    </nav>
  );
}

// The header box opens the search page; on that page its own field takes over.
function HeaderSearch() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState("");
  if (location.pathname === "/search") return null;

  function handleSearch(event) {
    event.preventDefault();
    const clean = query.trim();
    if (!clean) return;
    navigate(`/search?q=${encodeURIComponent(clean)}`);
    setQuery("");
  }

  return (
    <form className="header-search" role="search" onSubmit={handleSearch}>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t("search.headerPlaceholder")}
        aria-label={t("search.title")}
        maxLength={100}
      />
    </form>
  );
}

// Who is logged in, the profile and log out: a dropdown on wide screens, a part of the
// main menu on narrow ones.
function AccountDetails({ user, onLogout }) {
  const { t } = useTranslation();
  return (
    <>
      <p className="account-full">{user.username}</p>
      <p className="account-badges">
        <span className={`badge role-${user.role}`}>{t(`roles.${user.role}`)}</span>
        {user.access_tier === "premium" && <span className="badge premium">{t("premium.plans.premium")}</span>}
        <span className="rating">
          {t("profile.rating")}: {user.rating}
        </span>
      </p>
      <div className="account-actions">
        <NavLink to="/profile">{t("nav.profile")}</NavLink>
        <button type="button" className="button ghost" onClick={onLogout}>
          {t("auth.logout")}
        </button>
      </div>
    </>
  );
}

function AccountMenu({ user, onLogout }) {
  const { t } = useTranslation();
  const { open, toggle, buttonRef, panelRef } = useDisclosure();
  return (
    <div className="account">
      <button
        ref={buttonRef}
        type="button"
        className="account-name"
        aria-expanded={open}
        aria-controls="account-panel"
        onClick={toggle}
      >
        <span className="account-user" title={user.username}>
          {user.username}
        </span>
        <span className="rating" title={t("profile.rating")}>
          {user.rating}
        </span>
        <span className="caret" aria-hidden="true" />
      </button>
      <div ref={panelRef} id="account-panel" className="account-panel" hidden={!open}>
        <AccountDetails user={user} onLogout={onLogout} />
      </div>
    </div>
  );
}

function GuestLinks() {
  const { t } = useTranslation();
  return (
    <div className="account">
      <Link className="button ghost" to="/login">
        {t("auth.login")}
      </Link>
      <Link className="button" to="/register">
        {t("auth.register")}
      </Link>
    </div>
  );
}

export default function Layout() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const compact = useMediaQuery(COMPACT);
  const menu = useDisclosure();

  useEffect(() => menu.close(), [compact, menu.close]);

  async function handleLogout() {
    // Leave the current page first. Otherwise a protected page (e.g. /admin/...) sees
    // user = null, redirects to /login and remembers itself as "from", so the next
    // account to log in is sent back to a page it may not be allowed to see.
    navigate("/", { replace: true });
    await logout();
  }

  const brand = (
    <Link to="/" className="brand">
      <span className="brand-mark" aria-hidden="true" />
      <span>{t("app.name")}</span>
    </Link>
  );

  return (
    <div className="app">
      {compact ? (
        <header className="topbar compact">
          {brand}
          <LanguageSwitcher />
          <button
            ref={menu.buttonRef}
            type="button"
            className="menu-toggle"
            aria-expanded={menu.open}
            aria-controls="site-menu"
            aria-label={t("nav.menu")}
            onClick={menu.toggle}
          >
            <span aria-hidden="true" />
          </button>
          {/* `hidden` keeps the closed menu out of the tab order. */}
          <div ref={menu.panelRef} id="site-menu" className="site-menu" hidden={!menu.open}>
            {user && <HeaderSearch />}
            <Navigation user={user} />
            {user ? (
              <div className="account-section">
                <AccountDetails user={user} onLogout={handleLogout} />
              </div>
            ) : (
              user === null && <GuestLinks />
            )}
          </div>
        </header>
      ) : (
        <header className="topbar">
          {brand}
          <Navigation user={user} />
          <div className="topbar-right">
            {user && <HeaderSearch />}
            <LanguageSwitcher />
            {user ? <AccountMenu user={user} onLogout={handleLogout} /> : user === null && <GuestLinks />}
          </div>
        </header>
      )}
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
