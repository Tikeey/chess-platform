import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import ClassCard from "../components/ClassCard.jsx";
import FormErrors from "../components/FormErrors.jsx";

// Result types in tab order; the API returns one {count, items} per type (CLAUDE.md 7).
const TYPES = ["classes", "puzzles", "teachers"];
const MIN_QUERY = 2; // same as SEARCH_MIN_QUERY on the server
const DEBOUNCE_MS = 300;

function PuzzleResults({ items }) {
  const { t } = useTranslation();
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>{t("puzzles.puzzle")}</th>
            <th>{t("puzzles.ratingLabel")}</th>
            <th>{t("puzzles.result")}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((task) => (
            <tr key={task.id}>
              <td>
                <Link to={`/puzzles/${task.id}`}>{task.title}</Link>
              </td>
              <td>{task.difficulty}</td>
              <td>
                {task.my_result ? (
                  <span className={`badge result-${task.my_result}`}>
                    {t(`puzzles.result_${task.my_result}`)}
                  </span>
                ) : (
                  <span className="muted">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TeacherResults({ items }) {
  const { t } = useTranslation();
  return (
    <ul className="teacher-list">
      {items.map((teacher) => (
        <li key={teacher.id} className="card teacher-card">
          <div className="teacher-head">
            <strong>{teacher.username}</strong>
            <span className="muted small">
              {t("search.teacherRating", { rating: teacher.rating })}
              {teacher.level && ` · ${t(`levels.${teacher.level}`)}`}
            </span>
          </div>
          {teacher.classes.length > 0 ? (
            <div className="teacher-classes">
              <span className="muted small">{t("search.teacherClasses")}</span>
              {teacher.classes.map((classroom) => (
                <Link key={classroom.id} to={`/classes/${classroom.id}`} className="chip">
                  {classroom.title}
                </Link>
              ))}
            </div>
          ) : (
            <span className="muted small">{t("search.teacherNoClasses")}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function SearchPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const tab = TYPES.includes(params.get("tab")) ? params.get("tab") : null;
  const [text, setText] = useState(query);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  // The header search box changes ?q= while this page is open: follow it.
  useEffect(() => setText(query), [query]);

  // Typing updates ?q= after a short pause, so the URL can be shared and Back works.
  useEffect(() => {
    if (text === query) return undefined;
    const timer = setTimeout(() => {
      setParams(text.trim() ? { q: text } : {}, { replace: true });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, query, setParams]);

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < MIN_QUERY) {
      setData(null);
      setError(null);
      return undefined;
    }
    let cancelled = false;
    setError(null);
    api(`/search/?q=${encodeURIComponent(clean)}`)
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
    };
  }, [query]);

  useEffect(() => inputRef.current?.focus(), []);

  const results = data?.results;
  // Without an explicit tab, open the first type that has matches.
  const active = tab ?? TYPES.find((type) => results?.[type].count > 0) ?? TYPES[0];
  const current = results?.[active];

  function selectTab(type) {
    setParams({ q: query, tab: type }, { replace: true });
  }

  return (
    <section>
      <h1>{t("search.title")}</h1>
      <form className="search-form" role="search" onSubmit={(event) => event.preventDefault()}>
        <input
          ref={inputRef}
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t("search.placeholder")}
          aria-label={t("search.placeholder")}
          maxLength={100}
        />
      </form>

      {query.trim().length < MIN_QUERY ? (
        <p className="muted">{t("search.hint", { count: MIN_QUERY })}</p>
      ) : (
        <>
          <div className="tabs" role="tablist" aria-label={t("search.title")}>
            {TYPES.map((type) => (
              <button
                key={type}
                type="button"
                role="tab"
                aria-selected={active === type}
                className={active === type ? "active" : ""}
                onClick={() => selectTab(type)}
              >
                {t(`search.tabs.${type}`)}
                <span className="tab-count">{results ? results[type].count : "…"}</span>
              </button>
            ))}
          </div>

          <FormErrors messages={error ? describeError(error, t).form : []} />
          {!data && !error && <p className="muted">{t("common.loading")}</p>}
          {current?.count === 0 && (
            <p className="muted">{t(`search.empty.${active}`, { query: data.query })}</p>
          )}
          {current?.count > 0 && (
            <>
              {active === "classes" && (
                <div className="class-grid">
                  {current.items.map((classroom) => (
                    <ClassCard key={classroom.id} classroom={classroom} />
                  ))}
                </div>
              )}
              {active === "puzzles" && <PuzzleResults items={current.items} />}
              {active === "teachers" && <TeacherResults items={current.items} />}
              {current.count > current.items.length && (
                <p className="muted small">
                  {t("search.more", { shown: current.items.length, count: current.count })}
                </p>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
