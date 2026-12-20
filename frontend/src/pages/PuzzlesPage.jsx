import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { puzzleTitle } from "../utils/format.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";
import useNextPuzzle from "../hooks/useNextPuzzle.js";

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
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams({ page, ...LEVELS[level] });
    if (status !== "all") params.set("status", status);
    let cancelled = false;
    setData(null);
    setError(null);
    api(`/puzzles/?${params}`)
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
    };
  }, [status, level, page]);

  function changeFilter(setter) {
    return (value) => {
      setter(value);
      setPage(1);
    };
  }

  const canCreate = user.role === "teacher" || user.role === "admin";
  const errors = [...(error ? describeError(error, t).form : []), ...next.errors];

  return (
    <section>
      <div className="page-head">
        <h1>{t("puzzles.title")}</h1>
        <div className="actions">
          <button type="button" className="button" onClick={next.goNext} disabled={next.busy}>
            {t("puzzles.next")}
          </button>
          {canCreate && (
            <>
              <Link className="button ghost" to="/puzzles/mine">
                {t("puzzles.mine")}
              </Link>
              <Link className="button ghost" to="/puzzles/new">
                {t("puzzles.create")}
              </Link>
            </>
          )}
        </div>
      </div>
      <p className="lead">{t("puzzles.intro", { rating: user.rating })}</p>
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

      <FormErrors messages={errors} />
      {!data && !error && <p className="muted">{t("common.loading")}</p>}
      {data?.results.length === 0 && <p className="muted">{t("puzzles.empty")}</p>}
      {data?.results.length > 0 && (
        <>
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
                {data.results.map((task) => (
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
