import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { AdminSearch, FilterTabs, Pager, confirmDelete, useAdminList } from "../../components/AdminParts.jsx";
import FormErrors from "../../components/FormErrors.jsx";

export default function AdminPuzzlesPage() {
  const { t } = useTranslation();
  const { data, errors, setErrors, reload, filters, setFilter, page } = useAdminList("/admin/puzzles/", ["source"]);

  async function remove(task) {
    if (await confirmDelete({ t, path: `/admin/puzzles/${task.id}/`, name: task.title, setErrors })) reload();
  }

  return (
    <section>
      <div className="page-head">
        <h1>{t("admin.nav.puzzles")}</h1>
        <Link className="button" to="/puzzles/new">
          {t("admin.puzzles.create")}
        </Link>
      </div>
      <div className="admin-filters">
        <AdminSearch value={filters.q} onChange={(value) => setFilter("q", value)} placeholder={t("admin.puzzles.search")} />
        <FilterTabs name="source" value={filters.source} options={["lichess", "teacher"]} onChange={setFilter} labelKey="admin.puzzles.source" />
      </div>
      <p className="muted small">{t("admin.puzzles.deleteHint")}</p>
      <FormErrors messages={errors} />
      {!data && <p className="muted">{t("common.loading")}</p>}
      {data?.count === 0 && <p className="muted">{t("admin.empty")}</p>}
      {data?.count > 0 && (
        <>
          <p className="muted small">{t("admin.found", { count: data.count })}</p>
          <div className="table-wrap">
            <table className="table">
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
                    <td>
                      <Link to={`/puzzles/${task.id}`}>{task.title}</Link>
                    </td>
                    <td>{task.difficulty}</td>
                    <td>
                      {t(`admin.puzzles.source.${task.source}`)}
                      {task.created_by && <span className="muted small"> · {task.created_by}</span>}
                    </td>
                    <td className="mono small">{task.solution.join(" ")}</td>
                    <td>{task.attempts_count}</td>
                    <td className="cell-actions">
                      <Link className="button small ghost" to={`/admin/puzzles/${task.id}`}>
                        {t("common.edit")}
                      </Link>
                      <button type="button" className="button small danger" onClick={() => remove(task)}>
                        {t("common.delete")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager data={data} page={page} onPage={(value) => setFilter("page", String(value))} />
        </>
      )}
    </section>
  );
}
