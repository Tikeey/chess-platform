import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";

// /join/:code — the invite link of a private class. Joining creates a request
// that the class owner accepts or rejects (CLAUDE.md 6.2).
export default function JoinPage() {
  const { code } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/join/${encodeURIComponent(code)}/`).then(setPreview).catch(setError);
  }, [code]);

  async function request() {
    setBusy(true);
    setError(null);
    try {
      setPreview(await api(`/join/${encodeURIComponent(code)}/`, { method: "POST" }));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const errors = error ? describeError(error, t).form : [];
  const status = preview?.my_status;

  return (
    <section className="narrow">
      <h1>{t("join.title")}</h1>
      <FormErrors messages={errors} />
      {!preview && !error && <p className="muted">{t("common.loading")}</p>}
      {!preview && error && (
        <p>
          <Link to="/classes">{t("classes.backToList")}</Link>
        </p>
      )}
      {preview && (
        <div className="card">
          <h2>{preview.title}</h2>
          <p className="muted">{t("classes.by", { name: preview.owner.username })}</p>
          {preview.description && <p>{preview.description}</p>}

          {(status === null || status === "rejected") && (
            <>
              {status === "rejected" && <p>{t("join.rejectedText")}</p>}
              {preview.premium_required ? (
                // Private classes are the paid part (6.9 stub): a free student upgrades first.
                <>
                  <p className="notice">{t("join.premiumText")}</p>
                  <Link className="button" to={`/premium?next=${encodeURIComponent(`/join/${code}`)}`}>
                    {t("join.getPremium")}
                  </Link>
                </>
              ) : (
                <>
                  <p className="muted">{t("join.explain")}</p>
                  <button type="button" className="button" onClick={request} disabled={busy}>
                    {t("join.request")}
                  </button>
                </>
              )}
            </>
          )}
          {status === "pending" && (
            <>
              <p>{t("join.pendingText")}</p>
              {user.onboarding === "pending" && (
                <Link className="button" to="/onboarding">
                  {t("onboarding.takeTest")}
                </Link>
              )}
            </>
          )}
          {(status === "approved" || status === "owner") && (
            <Link className="button" to={`/classes/${preview.id}`}>
              {t("join.open")}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
