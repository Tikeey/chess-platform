import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { useAuth } from "../../auth/AuthContext.jsx";
import { AdminSearch, Empty, FilterTabs, Pager, useAdminList } from "../../components/AdminParts.jsx";
import FormErrors from "../../components/FormErrors.jsx";
import LoadError from "../../components/LoadError.jsx";
import StaleGuard from "../../components/StaleGuard.jsx";
import { formatDate, formatDateTime } from "../../utils/format.js";

const ROLES = ["student", "teacher", "admin"];

export default function AdminUsersPage() {
  const { t, i18n } = useTranslation();
  const { user: me } = useAuth();
  const { data, stale, loadError, saved, errors, reload, remove, busy, filters, setFilter, reset, setTyping, page } = useAdminList("/admin/users/", ["role"]);

  return (
    <section>
      <div className="page-head">
        <h1>{t("admin.nav.users")}</h1>
        <Link className="button" to="/admin/users/new">
          {t("admin.users.create")}
        </Link>
      </div>
      <div className="admin-filters">
        <AdminSearch value={filters.q} onPending={setTyping} onChange={(value) => setFilter("q", value)} placeholder={t("admin.users.search")} />
        <FilterTabs name="role" value={filters.role} options={ROLES} onChange={setFilter} labelKey="roles" />
      </div>
      <FormErrors messages={errors} />
      <LoadError error={loadError} onRetry={reload} saved={saved} />
      {!data && !loadError && <p className="muted">{t("common.loading")}</p>}
      {data?.count === 0 && !stale && !loadError && <Empty onReset={Object.values(filters).some(Boolean) ? reset : undefined} />}
      {data?.count > 0 && (
        <StaleGuard stale={stale}>
          <p className="admin-count">{t("admin.found", { count: data.count })}</p>
          <div className="table-wrap">
            <table className="table users-table stack">
              <thead>
                <tr>
                  <th>
                    {t("auth.username")}
                    <span className="th-sub">{t("auth.email")}</span>
                  </th>
                  <th>{t("profile.role")}</th>
                  <th>{t("profile.rating")}</th>
                  <th>{t("admin.users.joined")}</th>
                  <th>{t("admin.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((user) => (
                  <tr key={user.id} className={user.is_active ? "" : "inactive"}>
                    <td className="cell-name">
                      <strong id={`row-${user.id}`}>{user.username}</strong>
                      {!user.is_active && <span className="badge status-rejected">{t("admin.users.inactive")}</span>}
                      <div className="muted small">{user.email}</div>
                    </td>
                    <td data-label={t("profile.role")}>
                      <span className={`badge role-${user.role}`}>{t(`roles.${user.role}`)}</span>
                      {user.access_tier === "premium" && <span className="badge premium">{t("premium.plans.premium")}</span>}
                    </td>
                    <td data-label={t("profile.rating")}>{user.rating}</td>
                    <td data-label={t("admin.users.joined")} className="muted small nowrap" title={formatDateTime(user.date_joined, i18n.language)}>
                      {formatDate(user.date_joined, i18n.language)}
                    </td>
                    <td className="cell-actions">
                      <Link aria-describedby={`row-${user.id}`} className="button small ghost" to={`/admin/users/${user.id}`}>
                        {t("common.edit")}
                      </Link>
                      {user.id !== me.id && (
                        <button type="button" aria-describedby={`row-${user.id}`} className="button small danger" disabled={busy.has(user.id)} onClick={() => remove(user.id, `/admin/users/${user.id}/`, user.username)}>
                          {t("common.delete")}
                        </button>
                      )}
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
