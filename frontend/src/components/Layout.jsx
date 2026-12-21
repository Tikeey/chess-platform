import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext.jsx";
import useDisclosure from "../hooks/useDisclosure.js";
import useShell from "../hooks/useShell.js";
import Icon from "./Icon.jsx";
import LanguageSwitcher from "./LanguageSwitcher.jsx";
import Notifications from "./Notifications.jsx";

function Navigation({ user, icons = false }) {
  const { t } = useTranslation();
  const link = (to, key, end = false) => (
    <NavLink to={to} end={end}>
      {icons && <Icon name={key} />}
      {t(`nav.${key}`)}
    </NavLink>
  );
  return (
    <nav className="nav" aria-label={t("nav.label")}>
      {link("/", "home", true)}
      {user && link("/classes", "classes")}
      {user && link("/assignments", "assignments")}
      {user && link("/puzzles", "puzzles")}
      {user && link("/leaderboard", "leaderboard")}
      {user?.role === "admin" && link("/admin", "admin")}
    </nav>
  );
}

// The header box opens the search page; on that page its own field takes over.
function HeaderSearch({ wide = false }) {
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
      {wide && <Icon name="search" />}
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t(wide ? "search.railPlaceholder" : "search.headerPlaceholder")}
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
        {/* The initial is decoration; the name next to it says who is logged in. */}
        <span className="avatar" aria-hidden="true">
          {Array.from(user.username)[0]?.toUpperCase()}
        </span>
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
  const { state } = useLocation();
  // The return destination (a class invite, a protected page) is kept between the two
  // forms, also after the dialog was closed.
  const keep = state?.from ? state : undefined;
  return (
    <div className="account">
      <Link className="button ghost" to="/login" state={keep}>
        {t("auth.login")}
      </Link>
      <Link className="button" to="/register" state={keep}>
        {t("auth.register")}
      </Link>
    </div>
  );
}

export default function Layout() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { compact, rail } = useShell(user);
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
      <span className="brand-mark" aria-hidden="true">
        ♞
      </span>
      <span>{t("app.name")}</span>
    </Link>
  );

  // The three children keep their places, so a resize never remounts the page.
  return (
    <div className={rail ? "app with-rail" : "app"}>
      {rail && (
        <aside className="rail">
          {brand}
          <Navigation user={user} icons />
        </aside>
      )}
      {compact ? (
        <header className="topbar compact">
          {brand}
          <LanguageSwitcher />
          {user && <Notifications key={user.id} userId={user.id} />}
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
        <header className={rail ? "topbar toolbar" : "topbar"}>
          {!rail && brand}
          {!rail && <Navigation user={user} />}
          <div className="topbar-right">
            {user && <HeaderSearch wide={rail} />}
            <LanguageSwitcher />
            {user && <Notifications key={user.id} userId={user.id} />}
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
