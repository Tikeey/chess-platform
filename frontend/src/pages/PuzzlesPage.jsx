import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api } from "../api/client.js";
import { puzzleTitle } from "../utils/format.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import useLoad from "../hooks/useLoad.js";
import useNextPuzzle from "../hooks/useNextPuzzle.js";
import "../puzzles.css";

const STATUSES = ["all", "new", "started", "solved", "failed"];
// Same thresholds as the user levels (CLAUDE.md 6.1).
const LEVELS = {
  all: {},
  beginner: { max_rating: 1199 },
  intermediate: { min_rating: 1200, max_rating: 1399 },
  advanced: { min_rating: 1400 },
};

export default function PuzzlesPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const next = useNextPuzzle();
  const [status, setStatus] = useState("all");
  const [level, setLevel] = useState("all");
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page, ...LEVELS[level] });
  if (status !== "all") query.set("status", status);
  const path = `/puzzles/?${query}`;
  const { data, error, reload } = useLoad(() => api(path), path);

  function changeFilter(setter) {
    return (value) => {
      setter(value);
      setPage(1);
    };
  }

  const canCreate = user.role === "teacher" || user.role === "admin";

  return (
    <section className="puzzle-catalog">
      <div className="page-head">
        <h1>{t("puzzles.title")}</h1>
        {canCreate && (
          <div className="actions">
            <Link className="button ghost" to="/puzzles/mine">
              {t("puzzles.mine")}
            </Link>
            <Link className="button ghost" to="/puzzles/new">
              {t("puzzles.create")}
            </Link>
          </div>
        )}
      </div>
      <div className="puzzle-hero">
        <span className="puzzle-emblem" aria-hidden="true">
          {"\u265E\uFE0E"}
        </span>
        <div>
          <h2>{t("puzzles.recommended")}</h2>
          <p>{t("puzzles.intro", { rating: user.rating })}</p>
        </div>
        <button type="button" className="button" onClick={next.goNext} disabled={next.busy}>
          {t("puzzles.next")}
        </button>
      </div>
      {next.message && <p className="muted">{t(next.message)}</p>}

      <div className="filters">
        <div className="tabs" role="tablist" aria-label={t("puzzles.filterStatus")}>
          {STATUSES.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={status === value}
              className={status === value ? "active" : ""}
              onClick={() => changeFilter(setStatus)(value)}
            >
              {t(`puzzles.status.${value}`)}
            </button>
          ))}
        </div>
        <label className="select">
          <span>{t("puzzles.level")}</span>
          <select value={level} onChange={(event) => changeFilter(setLevel)(event.target.value)}>
            {Object.keys(LEVELS).map((value) => (
              <option key={value} value={value}>
                {t(`levels.${value}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <FormErrors messages={next.errors} />
      <LoadError error={error} onRetry={reload} />
      {!data && !error && <p className="muted">{t("common.loading")}</p>}
      {data?.results.length === 0 && <p className="empty-state">{t("puzzles.empty")}</p>}
      {data?.results.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table stack">
              <thead>
                <tr>
                  <th>{t("puzzles.puzzle")}</th>
                  <th>{t("puzzles.ratingLabel")}</th>
                  <th>{t("puzzles.result")}</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((task) => (
                  <tr key={task.id}>
                    <td>
                      <Link to={`/puzzles/${task.id}`}>{puzzleTitle(task, t)}</Link>
                    </td>
                    <td data-label={t("puzzles.ratingLabel")}>{task.difficulty}</td>
                    <td data-label={t("puzzles.result")}>
                      {task.my_result ? (
                        <span className={`badge result-${task.my_result}`}>
                          {t(`puzzles.result_${task.my_result}`)}
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                      {task.can_resume && (
                        <> · <Link to={`/puzzles/${task.id}`}>{t("puzzles.resumeAttempt")}</Link></>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <button
              type="button"
              className="button small ghost"
              disabled={!data.previous}
              onClick={() => setPage(page - 1)}
            >
              {t("common.previous")}
            </button>
            <span className="muted">
              {t("common.pageOf", { page, pages: Math.max(1, Math.ceil(data.count / 20)) })}
            </span>
            <button
              type="button"
              className="button small ghost"
              disabled={!data.next}
              onClick={() => setPage(page + 1)}
            >
              {t("common.next")}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
