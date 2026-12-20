import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { AdminSearch, FilterTabs, Pager, useAdminList } from "../../components/AdminParts.jsx";
import FormErrors from "../../components/FormErrors.jsx";
import LoadError from "../../components/LoadError.jsx";
import StaleGuard from "../../components/StaleGuard.jsx";

// Every class, private ones included. Create and edit reuse the class form
// (an admin may create public courses there); delete uses DELETE /api/classes/<id>/.
export default function AdminClassesPage() {
  const { t } = useTranslation();
  const { data, stale, loadError, saved, errors, reload, remove, busy, filters, setFilter, setTyping, page } = useAdminList("/admin/classes/", ["type"]);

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
      {data?.count === 0 && !stale && !loadError && <p className="muted">{t("admin.empty")}</p>}
      {data?.count > 0 && (
        <StaleGuard stale={stale}>
          <p className="muted small">{t("admin.found", { count: data.count })}</p>
          <div className="table-wrap">
            <table className="table">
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
                      <Link to={`/classes/${classroom.id}`}>{classroom.title}</Link>{" "}
                      <span className={`badge type-${classroom.type}`}>{t(`classes.type.${classroom.type}`)}</span>
                    </td>
                    <td className="cell-person">{classroom.owner}</td>
                    <td>
                      {classroom.members_count}
                      {classroom.pending_count > 0 && (
                        <span className="badge status-pending">
                          {t("admin.classes.pending", { count: classroom.pending_count })}
                        </span>
                      )}
                    </td>
                    <td>
                      <Link to={`/admin/lessons?class=${classroom.id}`}>{classroom.lessons_count}</Link>
                    </td>
                    <td className="mono">{classroom.join_code ?? "—"}</td>
                    <td className="cell-actions">
                      <Link className="button small ghost" to={`/classes/${classroom.id}/edit`}>
                        {t("common.edit")}
                      </Link>
                      <button type="button" className="button small danger" disabled={busy.has(classroom.id)} onClick={() => remove(classroom.id, `/classes/${classroom.id}/`, classroom.title)}>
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
