import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { Pager, confirmDelete, useAdminList } from "../components/AdminParts.jsx";
import FormErrors from "../components/FormErrors.jsx";

// The puzzles a teacher has created: solutions, usage, edit and delete (CLAUDE.md 6.3).
export default function MyPuzzlesPage() {
  const { t } = useTranslation();
  const { data, errors, setErrors, reload, setFilter, page } = useAdminList("/puzzles/mine/");

  async function remove(task) {
    if (await confirmDelete({ t, path: `/puzzles/mine/${task.id}/`, name: task.title, setErrors })) reload();
  }

  return (
    <section>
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
      {!data && <p className="muted">{t("common.loading")}</p>}
      {data?.count === 0 && errors.length === 0 && <p className="muted">{t("puzzles.mineEmpty")}</p>}
      {data?.count > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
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
                    <td>{task.difficulty}</td>
                    <td className="mono small">{task.solution.join(" ")}</td>
                    <td>{task.attempts_count}</td>
                    <td>{task.used_count}</td>
                    <td className="cell-actions">
                      <Link className="button small ghost" to={`/puzzles/mine/${task.id}`}>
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
