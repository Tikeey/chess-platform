import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";

import { timedApi } from "../api/client.js";
import ClassCard from "../components/ClassCard.jsx";
import LoadError from "../components/LoadError.jsx";
import StaleGuard from "../components/StaleGuard.jsx";
import useLoad from "../hooks/useLoad.js";
import { puzzleTitle } from "../utils/format.js";
import "../search.css";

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
                <Link to={`/puzzles/${task.id}`}>{puzzleTitle(task, t)}</Link>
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
                  {classroom.type === "private" && <span> · {t("classes.type.private")}</span>}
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
  const query = Array.from(params.get("q") ?? "").slice(0, 100).join("");
  const tab = TYPES.includes(params.get("tab")) ? params.get("tab") : null;
  const [text, setText] = useState(query);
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

  // The previous results stay on screen while the next query is loading.
  const clean = query.trim().replace(/\s+/g, " ");
  const enough = Array.from(clean).length >= MIN_QUERY;
  const { data, stale: loading, error, reload } = useLoad(
    () => timedApi(`/search/?q=${encodeURIComponent(clean)}`),
    enough ? clean : null,
    { keepPrevious: true },
  );

  useEffect(() => inputRef.current?.focus(), []);

  const stale = loading || text.trim().replace(/\s+/g, " ") !== clean;
  const results = data?.results;
  // Without an explicit tab, open the first type that has matches.
  const active = tab ?? TYPES.find((type) => results?.[type].count > 0) ?? TYPES[0];
  const current = results?.[active];

  function selectTab(type) {
    // A tab click during the debounce also submits the text currently in the field.
    setParams({ q: text, tab: type }, { replace: true });
  }

  function moveTab(event, index) {
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TYPES.length - 1 };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    const next = TYPES[(keys[event.key] + TYPES.length) % TYPES.length];
    selectTab(next);
    document.getElementById(`search-${next}`).focus();
  }

  return (
    <section className="search-page">
      <h1>{t("search.title")}</h1>
      <form className="search-form" role="search" onSubmit={(event) => {
        event.preventDefault();
        if (text !== query) setParams(text.trim() ? { q: text } : {}, { replace: true });
      }}>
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

      {!enough ? (
        <p className="muted">{t("search.hint", { count: MIN_QUERY })}</p>
      ) : (
        <>
          <div className="tabs" role="tablist" aria-label={t("search.title")}>
            {TYPES.map((type, index) => (
              <button
                key={type}
                type="button"
                role="tab"
                id={`search-${type}`}
                aria-controls="search-results"
                tabIndex={active === type ? 0 : -1}
                onKeyDown={(event) => moveTab(event, index)}
                aria-selected={active === type}
                className={active === type ? "active" : ""}
                onClick={() => selectTab(type)}
              >
                {t(`search.tabs.${type}`)}
                <span className="tab-count">{results && !stale ? results[type].count : error ? "–" : "…"}</span>
              </button>
            ))}
          </div>

          <div id="search-results" role="tabpanel" aria-labelledby={`search-${active}`} aria-busy={stale || (!data && !error)}>
            <LoadError error={error} onRetry={reload} />
            {!data && !error && <p className="muted">{t("common.loading")}</p>}
            {current?.count === 0 && !stale && (
              <p className="muted" role="status">{t(`search.empty.${active}`, { query: data.query })}</p>
            )}
            {current?.count > 0 && (
              <StaleGuard stale={stale}>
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
              </StaleGuard>
            )}
          </div>
        </>
      )}
    </section>
  );
}
