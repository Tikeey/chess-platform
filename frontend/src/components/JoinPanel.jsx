import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { formatDateTime } from "../utils/format.js";
import FormErrors from "./FormErrors.jsx";

// What an outsider can do with a private class: upgrade, ask to join, wait or withdraw
// (CLAUDE.md 6.2, 6.9). Used by the class page and by the invite page.
export default function JoinPanel({ classroom, onSaved, onRefresh }) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function act(action) {
    setBusy(true);
    setError(null);
    try {
      await api(`/classes/${classroom.id}/${action}/`, { method: "POST" });
      onSaved((old) => ({ ...old, my_status: action === "join" ? "pending" : null, retry_at: null }));
    } catch (err) {
      setError(err);
      onRefresh(); // the teacher may have answered in the meantime
    }
    setBusy(false);
  }

  function content() {
    if (classroom.can_open) {
      return (
        <Link className="button" to={`/classes/${classroom.id}`}>
          {t("join.open")}
        </Link>
      );
    }
    if (classroom.my_status === "pending") {
      return (
        <>
          <p>{t("join.pendingText")}</p>
          <div className="actions">
            {user.onboarding === "pending" && (
              <Link className="button" to="/onboarding">
                {t("onboarding.takeTest")}
              </Link>
            )}
            <button type="button" className="button ghost" onClick={() => act("leave")} disabled={busy}>
              {t("join.withdraw")}
            </button>
          </div>
        </>
      );
    }
    if (classroom.retry_at) {
      return <p>{t("join.retryLater", { date: formatDateTime(classroom.retry_at, i18n.language) })}</p>;
    }
    return (
      <>
        {classroom.my_status === "rejected" && <p>{t("join.rejectedText")}</p>}
        {classroom.premium_required ? (
          <>
            <p>{t("join.premiumText")}</p>
            <Link className="button" to={`/premium?next=${encodeURIComponent(pathname)}`}>
              {t("join.getPremium")}
            </Link>
          </>
        ) : (
          <>
            <p className="muted">{t("join.explain")}</p>
            <button type="button" className="button" onClick={() => act("join")} disabled={busy}>
              {t("join.request")}
            </button>
          </>
        )}
      </>
    );
  }

  return (
    <div className="card join-panel">
      <FormErrors messages={error ? describeError(error, t).form : []} />
      {content()}
    </div>
  );
}
