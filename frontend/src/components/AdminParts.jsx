import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useSearchParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";

const PAGE_SIZE = 20; // AdminPagination.page_size on the server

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
            {t(`admin.nav.${key}`)}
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
  const [data, setData] = useState(null);
  const [errors, setErrors] = useState([]);
  const key = params.toString();

  const load = useCallback(() => {
    let cancelled = false;
    setErrors([]);
    api(`${path}?${key}`)
      .then((result) => !cancelled && setData(result))
      .catch((error) => {
        if (cancelled) return;
        setData({ count: 0, results: [] });
        setErrors(describeError(error, t).form);
      });
    return () => {
      cancelled = true;
    };
  }, [path, key, t]);

  useEffect(load, [load]);

  function setFilter(name, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name !== "page") next.delete("page");
    setParams(next, { replace: true });
  }

  const filters = Object.fromEntries(
    ["q", ...filterNames].map((name) => [name, params.get(name) ?? ""]),
  );
  const page = Number(params.get("page") ?? 1) || 1;
  return { data, errors, setErrors, reload: load, filters, setFilter, page };
}

export function AdminSearch({ value, onChange, placeholder }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return undefined;
    const timer = setTimeout(() => onChange(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text, value, onChange]);
  return (
    <input
      type="search"
      className="admin-search"
      value={text}
      onChange={(event) => setText(event.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      maxLength={100}
    />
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

// Deletes after a browser confirmation; returns true when something was deleted.
export async function confirmDelete({ t, path, name, setErrors }) {
  if (!window.confirm(t("admin.confirmDelete", { name }))) return false;
  try {
    await api(path, { method: "DELETE" });
    return true;
  } catch (error) {
    setErrors(describeError(error, t).form);
    return false;
  }
}
