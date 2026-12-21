import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { AdminSearch, Empty, FilterTabs, Pager, useAdminList } from "../../components/AdminParts.jsx";
import FormErrors from "../../components/FormErrors.jsx";
import LoadError from "../../components/LoadError.jsx";
import StaleGuard from "../../components/StaleGuard.jsx";

export default function AdminPuzzlesPage() {
  const { t } = useTranslation();
  const { data, stale, loadError, saved, errors, reload, remove, busy, filters, setFilter, reset, setTyping, page } = useAdminList("/admin/puzzles/", ["source"]);

  return (
    <section>
      <div className="page-head">
        <h1>{t("admin.nav.puzzles")}</h1>
        <Link className="button" to="/puzzles/new">
          {t("admin.puzzles.create")}
        </Link>
      </div>
      <div className="admin-filters">
        <AdminSearch value={filters.q} onPending={setTyping} onChange={(value) => setFilter("q", value)} placeholder={t("admin.puzzles.search")} />
        <FilterTabs name="source" value={filters.source} options={["lichess", "teacher"]} onChange={setFilter} labelKey="admin.puzzles.source" />
      </div>
      <p className="muted small">{t("admin.puzzles.deleteHint")}</p>
      <FormErrors messages={errors} />
      <LoadError error={loadError} onRetry={reload} saved={saved} />
      {!data && !loadError && <p className="muted">{t("common.loading")}</p>}
      {data?.count === 0 && !stale && !loadError && <Empty onReset={Object.values(filters).some(Boolean) ? reset : undefined} />}
      {data?.count > 0 && (
        <StaleGuard stale={stale}>
          <p className="admin-count">{t("admin.found", { count: data.count })}</p>
          <div className="table-wrap">
            <table className="table stack puzzles-table">
              <thead>
                <tr>
                  <th>{t("puzzles.puzzle")}</th>
                  <th>{t("puzzles.ratingLabel")}</th>
                  <th>{t("admin.puzzles.sourceLabel")}</th>
                  <th>{t("admin.puzzles.solution")}</th>
                  <th>{t("admin.puzzles.attempts")}</th>
                  <th>{t("admin.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((task) => (
                  <tr key={task.id}>
                    <td className="cell-name">
                      <Link id={`row-${task.id}`} to={`/puzzles/${task.id}`}>{task.title}</Link>
                    </td>
                    <td data-label={t("puzzles.ratingLabel")}>{task.difficulty}</td>
                    <td data-label={t("admin.puzzles.sourceLabel")} className="cell-person">
                      {t(`admin.puzzles.source.${task.source}`)}
                      {task.created_by && <span className="muted small"> · {task.created_by}</span>}
                    </td>
                    <td data-label={t("admin.puzzles.solution")} className="mono small">{task.solution.join(" ")}</td>
                    <td data-label={t("admin.puzzles.attempts")}>{task.attempts_count}</td>
                    <td className="cell-actions">
                      <Link aria-describedby={`row-${task.id}`} className="button small ghost" to={`/admin/puzzles/${task.id}`}>
                        {t("common.edit")}
                      </Link>
                      <button type="button" aria-describedby={`row-${task.id}`} className="button small danger" disabled={busy.has(task.id)} onClick={() => remove(task.id, `/admin/puzzles/${task.id}/`, task.title)}>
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
