import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import useLoad from "../hooks/useLoad.js";
import { formatDate } from "../utils/format.js";
import "../account.css";

const FEATURES = {
  free: ["publicCourses", "puzzles", "rating"],
  premium: ["everythingFree", "privateClasses", "assignments"],
};

// Plans page (CLAUDE.md 6.9). The paid part is a stub: the button switches the plan
// at once and nothing is charged. ?next= returns to where the user came from.
export default function PremiumPage() {
  const { t, i18n } = useTranslation();
  const { updateUser } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const safeNext = next?.startsWith("/") && !next.startsWith("//") ? next : null;
  const load = useLoad(() => api("/plan/"), "plan");
  const { data: plan, setData: setPlan } = load;
  const [error, setError] = useState(null); // of upgrade / cancel
  const [busy, setBusy] = useState(false);
  const onPage = useRef(true);
  useEffect(() => {
    onPage.current = true;
    return () => {
      onPage.current = false;
    };
  }, []);

  async function change(action) {
    setBusy(true);
    setError(null);
    try {
      const data = await api(`/plan/${action}/`, { method: "POST" });
      setPlan(data);
      // Only the plan, and only for the account that asked: the rest of this answer may be
      // older than the account here, and somebody else may have signed in since.
      const { id, access_tier, premium_since } = data.user;
      updateUser((current) => (current?.id === id ? { ...current, access_tier, premium_since } : current));
      // A person who has already left the page is not moved.
      if (action === "upgrade" && safeNext && onPage.current) navigate(safeNext);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const errors = error ? describeError(error, t).form : [];
  if (!plan) {
    if (load.error) return <LoadError error={load.error} onRetry={load.reload} />;
    return <p className="muted">{t("common.loading")}</p>;
  }

  const price = new Intl.NumberFormat(i18n.language, {
    style: "currency",
    currency: plan.currency,
    maximumFractionDigits: 0,
  }).format(plan.price);
  const premium = plan.access_tier === "premium";

  return (
    <section className="plans-page">
      <h1>{t("premium.title")}</h1>
      <p className="lead">{t("premium.intro")}</p>
      {safeNext && !premium && <p className="notice">{t("premium.neededToJoin")}</p>}

      <div className="plan-grid">
        {["free", "premium"].map((tier) => (
          <div
            key={tier}
            className={`plan-card plan-${tier}${plan.access_tier === tier ? " current" : ""}`}
          >
            <div className="plan-head">
              <h2>{t(`premium.plans.${tier}`)}</h2>
              {plan.access_tier === tier && <span className="badge status-approved">{t("premium.current")}</span>}
            </div>
            <p className="plan-price">
              {tier === "free" ? t("premium.freePrice") : t("premium.perMonth", { price })}
            </p>
            <ul>
              {FEATURES[tier].map((feature) => (
                <li key={feature}>{t(`premium.features.${feature}`)}</li>
              ))}
            </ul>
            {/* The one action of the page, with its state and the terms next to it. */}
            {tier === "premium" && (
              <div className="plan-action">
                {premium && plan.premium_since && (
                  <p className="muted small">
                    {t("premium.since", { date: formatDate(plan.premium_since, i18n.language) })}
                  </p>
                )}
                <FormErrors messages={errors} />
                <div className="actions">
                  {premium && safeNext && (
                    <Link className="button" to={safeNext}>
                      {t("premium.back")}
                    </Link>
                  )}
                  <button
                    type="button"
                    className={premium ? "button ghost" : "button"}
                    onClick={() => change(premium ? "cancel" : "upgrade")}
                    disabled={busy}
                  >
                    {busy ? t("common.sending") : t(premium ? "premium.cancel" : "premium.upgrade")}
                  </button>
                </div>
                {premium && <p className="muted small">{t("premium.cancelNote")}</p>}
                <p className="plan-demo small">{t("premium.demoNote")}</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
