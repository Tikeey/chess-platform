import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { useAuth } from "../../auth/AuthContext.jsx";
import { AdminSearch, FilterTabs, Pager, confirmDelete, useAdminList } from "../../components/AdminParts.jsx";
import FormErrors from "../../components/FormErrors.jsx";
import { formatDateTime } from "../../utils/format.js";

const ROLES = ["student", "teacher", "admin"];

export default function AdminUsersPage() {
  const { t, i18n } = useTranslation();
  const { user: me } = useAuth();
  const { data, errors, setErrors, reload, filters, setFilter, page } = useAdminList("/admin/users/", ["role"]);

  async function remove(user) {
    if (await confirmDelete({ t, path: `/admin/users/${user.id}/`, name: user.username, setErrors })) reload();
  }

  return (
    <section>
      <div className="page-head">
        <h1>{t("admin.nav.users")}</h1>
        <Link className="button" to="/admin/users/new">
          {t("admin.users.create")}
        </Link>
      </div>
      <div className="admin-filters">
        <AdminSearch value={filters.q} onChange={(value) => setFilter("q", value)} placeholder={t("admin.users.search")} />
        <FilterTabs name="role" value={filters.role} options={ROLES} onChange={setFilter} labelKey="roles" />
      </div>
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
                  <th>{t("auth.username")}</th>
                  <th>{t("auth.email")}</th>
                  <th>{t("profile.role")}</th>
                  <th>{t("profile.rating")}</th>
                  <th>{t("admin.users.joined")}</th>
                  <th>{t("admin.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((user) => (
                  <tr key={user.id} className={user.is_active ? "" : "inactive"}>
                    <td>
                      <strong>{user.username}</strong>
                      {!user.is_active && <span className="badge status-rejected">{t("admin.users.inactive")}</span>}
                    </td>
                    <td>{user.email}</td>
                    <td>
                      <span className={`badge role-${user.role}`}>{t(`roles.${user.role}`)}</span>
                      {user.access_tier === "premium" && <span className="badge premium">{t("premium.plans.premium")}</span>}
                    </td>
                    <td>{user.rating}</td>
                    <td className="muted small">{formatDateTime(user.date_joined, i18n.language)}</td>
                    <td className="cell-actions">
                      <Link className="button small ghost" to={`/admin/users/${user.id}`}>
                        {t("common.edit")}
                      </Link>
                      {user.id !== me.id && (
                        <button type="button" className="button small danger" onClick={() => remove(user)}>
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
        </>
      )}
    </section>
  );
}
