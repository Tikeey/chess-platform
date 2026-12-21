import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { Pager, useAdminList } from "../components/AdminParts.jsx";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import StaleGuard from "../components/StaleGuard.jsx";
import "../puzzles.css";

// The puzzles a teacher has created: solutions, usage, edit and delete (CLAUDE.md 6.3).
export default function MyPuzzlesPage() {
  const { t } = useTranslation();
  const { data, stale, loadError, saved, errors, reload, remove, busy, setFilter, page } = useAdminList("/puzzles/mine/");

  return (
    <section className="puzzle-author">
      <p className="muted">
        <Link to="/puzzles">← {t("puzzles.backToList")}</Link>
      </p>
      <div className="page-head">
        <h1>{t("puzzles.mine")}</h1>
        <Link className="button" to="/puzzles/new">
          {t("puzzles.create")}
        </Link>
      </div>
      <p className="muted small">{t("puzzles.mineHint")}</p>
      <FormErrors messages={errors} />
      <LoadError error={loadError} onRetry={reload} saved={saved} />
      {!data && !loadError && <p className="muted">{t("common.loading")}</p>}
      {data?.count === 0 && !stale && !loadError && <p className="empty-state">{t("puzzles.mineEmpty")}</p>}
      {data?.count > 0 && (
        <StaleGuard stale={stale}>
          <div className="table-wrap">
            <table className="table stack">
              <thead>
                <tr>
                  <th>{t("puzzles.puzzle")}</th>
                  <th>{t("puzzles.ratingLabel")}</th>
                  <th>{t("admin.puzzles.solution")}</th>
                  <th>{t("admin.puzzles.attempts")}</th>
                  <th>{t("puzzles.usedIn")}</th>
                  <th>{t("admin.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((task) => (
                  <tr key={task.id}>
                    <td>
                      <Link to={`/puzzles/${task.id}`}>{task.title}</Link>
                    </td>
                    <td data-label={t("puzzles.ratingLabel")}>{task.difficulty}</td>
                    <td data-label={t("admin.puzzles.solution")} className="mono small">{task.solution.join(" ")}</td>
                    <td data-label={t("admin.puzzles.attempts")}>{task.attempts_count}</td>
                    <td data-label={t("puzzles.usedIn")}>{task.used_count}</td>
                    <td className="cell-actions">
                      <Link className="button small ghost" to={`/puzzles/mine/${task.id}`}>
                        {t("common.edit")}
                      </Link>
                      <button type="button" className="button small danger" disabled={busy.has(task.id)} onClick={() => remove(task.id, `/puzzles/mine/${task.id}/`, task.title)}>
                        {t("common.delete")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager data={data} page={page} onPage={(value) => setFilter("page", String(value))} />
        </StaleGuard>
      )}
    </section>
  );
}
