import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { AdminSearch, Empty, Pager, useAdminList } from "../../components/AdminParts.jsx";
import FormErrors from "../../components/FormErrors.jsx";
import LoadError from "../../components/LoadError.jsx";
import StaleGuard from "../../components/StaleGuard.jsx";

// Every lesson. A new lesson belongs to a class, so "add" appears once a class is chosen
// (from the classes table); edit and delete reuse the lesson endpoints.
export default function AdminLessonsPage() {
  const { t } = useTranslation();
  const { data, stale, loadError, saved, errors, reload, remove, busy, filters, setFilter, reset, setTyping, page } = useAdminList("/admin/lessons/", ["class"]);
  const classTitle = filters.class && data?.results[0]?.classroom.title;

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
        <AdminSearch value={filters.q} onPending={setTyping} onChange={(value) => setFilter("q", value)} placeholder={t("admin.lessons.search")} />
        {filters.class && (
          <button type="button" className="button small ghost" onClick={() => setFilter("class", "")}>
            {t("admin.lessons.classFilter", { title: classTitle || `#${filters.class}` })} ✕
          </button>
        )}
      </div>
      {!filters.class && <p className="muted small">{t("admin.lessons.createHint")}</p>}
      <FormErrors messages={errors} />
      <LoadError error={loadError} onRetry={reload} saved={saved} />
      {!data && !loadError && <p className="muted">{t("common.loading")}</p>}
      {data?.count === 0 && !stale && !loadError && <Empty onReset={Object.values(filters).some(Boolean) ? reset : undefined} />}
      {data?.count > 0 && (
        <StaleGuard stale={stale}>
          <p className="admin-count">{t("admin.found", { count: data.count })}</p>
          <div className="table-wrap">
            <table className="table stack">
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
                    <td className="cell-name">
                      <Link id={`row-${lesson.id}`} to={`/lessons/${lesson.id}`}>{lesson.title}</Link>
                    </td>
                    <td data-label={t("admin.lessons.class")} className="cell-name">
                      <button type="button" className="link-button" onClick={() => setFilter("class", String(lesson.classroom.id))}>
                        {lesson.classroom.title}
                      </button>
                    </td>
                    <td data-label={t("admin.lessons.level")}>{lesson.level_no ?? "—"}</td>
                    <td data-label={t("admin.nav.puzzles")}>{lesson.tasks_count}</td>
                    <td className="cell-actions">
                      <Link aria-describedby={`row-${lesson.id}`} className="button small ghost" to={`/lessons/${lesson.id}/edit`}>
                        {t("common.edit")}
                      </Link>
                      <button type="button" aria-describedby={`row-${lesson.id}`} className="button small danger" disabled={busy.has(lesson.id)} onClick={() => remove(lesson.id, `/lessons/${lesson.id}/`, lesson.title)}>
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
