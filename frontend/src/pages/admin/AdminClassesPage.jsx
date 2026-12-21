import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { AdminSearch, Empty, FilterTabs, Pager, useAdminList } from "../../components/AdminParts.jsx";
import FormErrors from "../../components/FormErrors.jsx";
import LoadError from "../../components/LoadError.jsx";
import StaleGuard from "../../components/StaleGuard.jsx";

// Every class, private ones included. Create and edit reuse the class form
// (an admin may create public courses there); delete uses DELETE /api/classes/<id>/.
export default function AdminClassesPage() {
  const { t } = useTranslation();
  const { data, stale, loadError, saved, errors, reload, remove, busy, filters, setFilter, reset, setTyping, page } = useAdminList("/admin/classes/", ["type"]);

  return (
    <section>
      <div className="page-head">
        <h1>{t("admin.nav.classes")}</h1>
        <Link className="button" to="/classes/new">
          {t("classes.create")}
        </Link>
      </div>
      <div className="admin-filters">
        <AdminSearch value={filters.q} onPending={setTyping} onChange={(value) => setFilter("q", value)} placeholder={t("admin.classes.search")} />
        <FilterTabs name="type" value={filters.type} options={["public", "private"]} onChange={setFilter} labelKey="classes.type" />
      </div>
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
                  <th>{t("admin.classes.name")}</th>
                  <th>{t("admin.classes.owner")}</th>
                  <th>{t("admin.classes.members")}</th>
                  <th>{t("admin.nav.lessons")}</th>
                  <th>{t("admin.classes.code")}</th>
                  <th>{t("admin.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((classroom) => (
                  <tr key={classroom.id}>
                    <td className="cell-name">
                      <Link id={`row-${classroom.id}`} to={`/classes/${classroom.id}`}>{classroom.title}</Link>{" "}
                      <span className={`badge type-${classroom.type}`}>{t(`classes.type.${classroom.type}`)}</span>
                    </td>
                    <td data-label={t("admin.classes.owner")} className="cell-person">{classroom.owner}</td>
                    <td data-label={t("admin.classes.members")}>
                      {classroom.members_count}
                      {classroom.pending_count > 0 && (
                        <span className="badge status-pending">
                          {t("admin.classes.pending", { count: classroom.pending_count })}
                        </span>
                      )}
                    </td>
                    <td data-label={t("admin.nav.lessons")}>
                      <Link className="count-link" to={`/admin/lessons?class=${classroom.id}`}>{classroom.lessons_count}</Link>
                    </td>
                    <td data-label={t("admin.classes.code")} className="mono">{classroom.join_code ?? "—"}</td>
                    <td className="cell-actions">
                      <Link aria-describedby={`row-${classroom.id}`} className="button small ghost" to={`/classes/${classroom.id}/edit`}>
                        {t("common.edit")}
                      </Link>
                      <button type="button" aria-describedby={`row-${classroom.id}`} className="button small danger" disabled={busy.has(classroom.id)} onClick={() => remove(classroom.id, `/classes/${classroom.id}/`, classroom.title)}>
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
