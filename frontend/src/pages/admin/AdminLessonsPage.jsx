import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { AdminSearch, Pager, confirmDelete, useAdminList } from "../../components/AdminParts.jsx";
import FormErrors from "../../components/FormErrors.jsx";

// Every lesson. A new lesson belongs to a class, so "add" appears once a class is chosen
// (from the classes table); edit and delete reuse the lesson endpoints.
export default function AdminLessonsPage() {
  const { t } = useTranslation();
  const { data, errors, setErrors, reload, filters, setFilter, page } = useAdminList("/admin/lessons/", ["class"]);
  const classTitle = filters.class && data?.results[0]?.classroom.title;

  async function remove(lesson) {
    if (await confirmDelete({ t, path: `/lessons/${lesson.id}/`, name: lesson.title, setErrors })) reload();
  }

  return (
    <section>
      <div className="page-head">
        <h1>{t("admin.nav.lessons")}</h1>
        {filters.class && (
          <Link className="button" to={`/classes/${filters.class}/lessons/new`}>
            {t("admin.lessons.create")}
          </Link>
        )}
      </div>
      <div className="admin-filters">
        <AdminSearch value={filters.q} onChange={(value) => setFilter("q", value)} placeholder={t("admin.lessons.search")} />
        {filters.class && (
          <button type="button" className="button small ghost" onClick={() => setFilter("class", "")}>
            {t("admin.lessons.classFilter", { title: classTitle || `#${filters.class}` })} ✕
          </button>
        )}
      </div>
      {!filters.class && <p className="muted small">{t("admin.lessons.createHint")}</p>}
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
                  <th>{t("admin.lessons.name")}</th>
                  <th>{t("admin.lessons.class")}</th>
                  <th>{t("admin.lessons.level")}</th>
                  <th>{t("admin.nav.puzzles")}</th>
                  <th>{t("admin.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((lesson) => (
                  <tr key={lesson.id}>
                    <td>
                      <Link to={`/lessons/${lesson.id}`}>{lesson.title}</Link>
                    </td>
                    <td>
                      <button type="button" className="link-button" onClick={() => setFilter("class", String(lesson.classroom.id))}>
                        {lesson.classroom.title}
                      </button>
                    </td>
                    <td>{lesson.level_no ?? "—"}</td>
                    <td>{lesson.tasks_count}</td>
                    <td className="cell-actions">
                      <Link className="button small ghost" to={`/lessons/${lesson.id}/edit`}>
                        {t("common.edit")}
                      </Link>
                      <button type="button" className="button small danger" onClick={() => remove(lesson)}>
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
