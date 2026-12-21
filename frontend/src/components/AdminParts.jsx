import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useSearchParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import useLoad from "../hooks/useLoad.js";
import Icon from "./Icon.jsx";
import "../pages/admin/admin.css";

const PAGE_SIZE = 20; // AdminPagination.page_size on the server

// Icons the shared set does not have; kept here so Icon.jsx stays untouched.
const PATHS = {
  users: "M13 8A4 4 0 1 1 5 8A4 4 0 1 1 13 8M2 21Q2 15 9 15T16 21M16 4.5A4 4 0 0 1 16 11.5M18 15.5Q22 16.5 22 21",
  teacherRequests: "M2 9L12 4 22 9 12 14ZM6 11.5V17Q12 21 18 17V11.5M22 9V15",
};
const SHARED = { overview: "home", classes: "classes", lessons: "assignments", puzzles: "puzzles" };

export function AdminIcon({ name }) {
  if (SHARED[name]) return <Icon name={SHARED[name]} />;
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}

const SECTIONS = [
  ["", "overview"],
  ["users", "users"],
  ["classes", "classes"],
  ["lessons", "lessons"],
  ["puzzles", "puzzles"],
  ["teacher-requests", "teacherRequests"],
];

// Admin panel shell (CLAUDE.md 8): side navigation + the section page.
// Access is checked by RequireAuth here and by IsPlatformAdmin on every API call.
export function AdminLayout() {
  const { t } = useTranslation();
  return (
    <div className="admin">
      <nav className="admin-nav" aria-label={t("admin.title")}>
        <p className="admin-nav-title">{t("admin.title")}</p>
        {SECTIONS.map(([path, key]) => (
          <NavLink key={key} to={`/admin${path ? `/${path}` : ""}`} end={!path}>
            <AdminIcon name={key} />
            <span>{t(`admin.nav.${key}`)}</span>
          </NavLink>
        ))}
      </nav>
      <div className="admin-main">
        <Outlet />
      </div>
    </div>
  );
}

// A paginated admin list whose filters live in the URL (?q=&page=&role=...).
export function useAdminList(path, filterNames = []) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [errors, setErrors] = useState([]); // of a row action; loading errors are apart
  const url = `${path}?${params}`;
  const { data, stale, error: loadError, saved, reload, mutate } = useLoad(() => api(url), url, {
    keepPrevious: true,
  });
  const [typing, setTyping] = useState(false); // the search box is ahead of the address
  const [busy, setBusy] = useState(() => new Set()); // ids being deleted

  useEffect(() => setErrors([]), [url]);

  // Deleting the last row of the last page leaves a page that no longer exists.
  useEffect(() => {
    if (loadError?.status !== 404 || !params.has("page")) return;
    const next = new URLSearchParams(params);
    next.delete("page");
    setParams(next, { replace: true });
  }, [loadError, params, setParams]);

  function setFilter(name, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name !== "page") next.delete("page");
    setParams(next, { replace: true });
  }

  const reset = () => setParams(new URLSearchParams(), { replace: true });

  const filters = Object.fromEntries(
    ["q", ...filterNames].map((name) => [name, params.get(name) ?? ""]),
  );
  const page = Number(params.get("page") ?? 1) || 1;
  // Deletes after a browser confirmation. The row leaves the list as soon as the server
  // agrees, whether or not reading the list again works.
  async function remove(id, deletePath, name) {
    if (!window.confirm(t("admin.confirmDelete", { name }))) return;
    setBusy((ids) => new Set(ids).add(id));
    setErrors([]);
    try {
      await api(deletePath, { method: "DELETE" });
      mutate((list) => {
        const results = list.results.filter((row) => row.id !== id);
        return { ...list, results, count: list.count - (list.results.length - results.length) };
      }, { everywhere: true }); // the list may have been filtered again meanwhile
    } catch (error) {
      setErrors(describeError(error, t).form);
    } finally {
      setBusy((ids) => new Set([...ids].filter((other) => other !== id)));
    }
  }

  return {
    data,
    stale: stale || typing,
    loadError,
    saved,
    errors,
    reload,
    remove,
    busy,
    filters,
    setFilter,
    reset,
    setTyping,
    page,
  };
}

export function AdminSearch({ value, onChange, onPending, placeholder }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => onPending?.(text.trim() !== value.trim()), [text, value, onPending]);
  useEffect(() => {
    if (text === value) return undefined;
    const timer = setTimeout(() => onChange(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text, value, onChange]);
  return (
    <span className="admin-search-box">
      <Icon name="search" />
      <input
        type="search"
        className="admin-search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={100}
      />
    </span>
  );
}

export function FilterTabs({ name, value, options, onChange, labelKey }) {
  const { t } = useTranslation();
  return (
    <div className="tabs compact" role="tablist">
      {["", ...options].map((option) => (
        <button
          key={option || "all"}
          type="button"
          role="tab"
          aria-selected={value === option}
          className={value === option ? "active" : ""}
          onClick={() => onChange(name, option)}
        >
          {option ? t(`${labelKey}.${option}`) : t("admin.all")}
        </button>
      ))}
    </div>
  );
}

// Nothing to show. `onReset` is offered when a search or a filter may be the reason.
export function Empty({ message, onReset }) {
  const { t } = useTranslation();
  return (
    <div className="admin-empty">
      <span aria-hidden="true">♞</span>
      <p>{message ?? t("admin.empty")}</p>
      {onReset && (
        <button type="button" className="button small ghost" onClick={onReset}>
          {t("admin.resetFilters")}
        </button>
      )}
    </div>
  );
}

export function Pager({ data, page, onPage }) {
  const { t } = useTranslation();
  const pages = Math.max(1, Math.ceil(data.count / PAGE_SIZE));
  if (pages === 1) return null;
  return (
    <div className="pager">
      <button type="button" className="button small ghost" disabled={!data.previous} onClick={() => onPage(page - 1)}>
        {t("common.previous")}
      </button>
      <span className="muted">{t("common.pageOf", { page, pages })}</span>
      <button type="button" className="button small ghost" disabled={!data.next} onClick={() => onPage(page + 1)}>
        {t("common.next")}
      </button>
    </div>
  );
}
