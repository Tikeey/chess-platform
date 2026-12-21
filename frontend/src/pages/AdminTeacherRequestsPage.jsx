import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { Empty } from "../components/AdminParts.jsx";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import useLoad from "../hooks/useLoad.js";
import { formatDateTime } from "../utils/format.js";

const FILTERS = ["pending", "approved", "rejected"];

export default function AdminTeacherRequestsPage() {
  const { t, i18n } = useTranslation();
  const [filter, setFilter] = useState("pending");
  const [error, setError] = useState(null); // of approve / reject
  const [busy, setBusy] = useState(() => new Set()); // several rows can be in flight
  // A refresh after a decision may finish after the admin has switched tabs.
  const {
    data: items,
    error: loadError,
    saved,
    reload,
    mutate,
  } = useLoad(() => api(`/admin/teacher-requests/?status=${filter}`), filter);

  useEffect(() => setError(null), [filter]);

  async function decide(id, action) {
    setBusy((ids) => new Set(ids).add(id));
    setError(null);
    try {
      await api(`/admin/teacher-requests/${id}/${action}/`, { method: "POST" });
      mutate((list) => list.filter((item) => item.id !== id));
    } catch (error) {
      setError(error);
    } finally {
      setBusy((ids) => new Set([...ids].filter((other) => other !== id)));
    }
  }

  const formatDate = (value) => formatDateTime(value, i18n.language);

  return (
    <section>
      <h1>{t("admin.teacherRequests.title")}</h1>

      <div className="admin-filters">
        <div className="tabs compact" role="tablist" aria-label={t("admin.teacherRequests.filter")}>
          {FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              className={filter === value ? "active" : ""}
              onClick={() => setFilter(value)}
            >
              {t(`teacherRequest.status.${value}`)}
            </button>
          ))}
        </div>
      </div>

      <FormErrors messages={error ? describeError(error, t).form : []} />

      <LoadError error={loadError} onRetry={reload} saved={saved} />
      {items === null && !loadError && <p className="muted">{t("common.loading")}</p>}
      {items?.length === 0 && !loadError && <Empty message={t("admin.teacherRequests.empty")} />}
      {items?.length > 0 && (
        <div className="table-wrap">
          <table className="table stack">
            <thead>
              <tr>
                <th>{t("auth.username")}</th>
                <th>{t("auth.email")}</th>
                <th>{t("teacherRequest.message")}</th>
                <th>{t("admin.teacherRequests.sent")}</th>
                <th>{filter === "pending" ? t("admin.actions") : t("admin.teacherRequests.reviewedBy")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td id={`row-${item.id}`} className="cell-name">{item.user.username}</td>
                  <td data-label={t("auth.email")} className="cell-person">{item.user.email}</td>
                  <td data-label={t("teacherRequest.message")} className="wrap-text">{item.message || "—"}</td>
                  <td data-label={t("admin.teacherRequests.sent")} className="nowrap">{formatDate(item.created_at)}</td>
                  <td data-label={filter === "pending" ? undefined : t("admin.teacherRequests.reviewedBy")}>
                    {filter === "pending" ? (
                      <div className="row-actions">
                        <button
                          type="button"
                          className="button small"
                          aria-describedby={`row-${item.id}`}
                          disabled={busy.has(item.id)}
                          onClick={() => decide(item.id, "approve")}
                        >
                          {t("admin.teacherRequests.approve")}
                        </button>
                        <button
                          type="button"
                          className="button small danger"
                          aria-describedby={`row-${item.id}`}
                          disabled={busy.has(item.id)}
                          onClick={() => decide(item.id, "reject")}
                        >
                          {t("admin.teacherRequests.reject")}
                        </button>
                      </div>
                    ) : (
                      item.reviewed_by?.username ?? "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
