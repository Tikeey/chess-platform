import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import FormErrors from "../components/FormErrors.jsx";
import { formatDateTime } from "../utils/format.js";

const FILTERS = ["pending", "approved", "rejected"];

export default function AdminTeacherRequestsPage() {
  const { t, i18n } = useTranslation();
  const [filter, setFilter] = useState("pending");
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [revision, setRevision] = useState(0);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    // A refresh after a decision may finish after the admin has switched tabs.
    let current = true;
    setItems(null);
    setError(null);
    api(`/admin/teacher-requests/?status=${filter}`)
      .then((rows) => {
        if (current) setItems(rows);
      })
      .catch((error) => {
        if (!current) return;
        setItems([]);
        setError(error);
      });
    return () => {
      current = false;
    };
  }, [filter, revision]);

  async function decide(id, action) {
    setBusyId(id);
    setError(null);
    try {
      await api(`/admin/teacher-requests/${id}/${action}/`, { method: "POST" });
      setRevision((value) => value + 1);
    } catch (error) {
      setError(error);
    } finally {
      setBusyId(null);
    }
  }

  const formatDate = (value) => formatDateTime(value, i18n.language);

  return (
    <section>
      <h1>{t("admin.teacherRequests.title")}</h1>

      <div className="tabs" role="tablist" aria-label={t("admin.teacherRequests.filter")}>
        {FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            className={filter === value ? "active" : ""}
            onClick={() => {
              if (value !== filter) {
                setItems(null);
                setFilter(value);
              }
            }}
          >
            {t(`teacherRequest.status.${value}`)}
          </button>
        ))}
      </div>

      <FormErrors messages={error ? describeError(error, t).form : []} />

      {items === null && <p className="muted">{t("common.loading")}</p>}
      {!error && items?.length === 0 && <p className="muted">{t("admin.teacherRequests.empty")}</p>}
      {items?.length > 0 && (
        <div className="table-wrap">
          <table className="table">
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
                  <td>{item.user.username}</td>
                  <td>{item.user.email}</td>
                  <td className="wrap-text">{item.message || "—"}</td>
                  <td className="nowrap">{formatDate(item.created_at)}</td>
                  <td>
                    {filter === "pending" ? (
                      <div className="row-actions">
                        <button
                          type="button"
                          className="button small"
                          disabled={busyId === item.id}
                          onClick={() => decide(item.id, "approve")}
                        >
                          {t("admin.teacherRequests.approve")}
                        </button>
                        <button
                          type="button"
                          className="button small danger"
                          disabled={busyId === item.id}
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
