import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import ClassCard from "../components/ClassCard.jsx";
import FormErrors from "../components/FormErrors.jsx";

const SCOPES = ["mine", "public", "private"];

// Courses of the student's level first; nobody's level is known before the test, and
// then beginner courses are the safe choice (same rule as after onboarding, 6.1).
function isRecommended(classroom, user) {
  return (
    user.role === "student" &&
    classroom.type === "public" &&
    !classroom.my_status &&
    classroom.level === (user.level ?? "beginner")
  );
}

export default function ClassesPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const scope = SCOPES.includes(params.get("tab")) ? params.get("tab") : null;
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [code, setCode] = useState("");

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setError(null);
    api(`/classes/?scope=${scope ?? "mine"}`)
      .then((data) => {
        if (cancelled) return;
        // Somebody without classes starts at the catalog, not at an empty list.
        if (!scope) setParams({ tab: data.length ? "mine" : "public" }, { replace: true });
        else setItems(data);
      })
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
    };
  }, [scope, setParams]);

  function handleJoin(event) {
    event.preventDefault();
    const clean = code.trim().toUpperCase();
    if (clean) navigate(`/join/${encodeURIComponent(clean)}`);
  }

  const canCreate = user.role === "teacher" || user.role === "admin";
  const showPremium = scope === "private" && user.role === "student" && user.access_tier !== "premium";
  const sorted = items && [
    ...items.filter((item) => isRecommended(item, user)),
    ...items.filter((item) => !isRecommended(item, user)),
  ];

  return (
    <section>
      <div className="page-head">
        <h1>{t("classes.title")}</h1>
        {canCreate && (
          <Link className="button" to="/classes/new">
            {t("classes.create")}
          </Link>
        )}
      </div>

      <form className="inline-form" onSubmit={handleJoin}>
        <label htmlFor="join-code">{t("classes.joinByCode")}</label>
        <input
          id="join-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="ABCD2345"
          maxLength={16}
          autoComplete="off"
          spellCheck={false}
        />
        <button className="button ghost" type="submit">
          {t("classes.find")}
        </button>
      </form>

      <div className="tabs" role="tablist">
        {SCOPES.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={scope === value}
            className={scope === value ? "active" : ""}
            onClick={() => setParams({ tab: value }, { replace: true })}
          >
            {t(`classes.scope.${value}`)}
          </button>
        ))}
      </div>

      {showPremium && (
        <div className="card premium-banner">
          <h2>{t("classes.premiumBanner.title")}</h2>
          <p>{t("classes.premiumBanner.text")}</p>
          <Link className="button" to={`/premium?next=${encodeURIComponent("/classes?tab=private")}`}>
            {t("join.getPremium")}
          </Link>
        </div>
      )}

      <FormErrors messages={error ? describeError(error, t).form : []} />
      {!items && !error && <p className="muted">{t("common.loading")}</p>}
      {items?.length === 0 && (
        <p className="muted">{t(`classes.empty.${scope}`)}</p>
      )}
      <div className="class-grid">
        {sorted?.map((classroom) => (
          <ClassCard key={classroom.id} classroom={classroom} recommended={isRecommended(classroom, user)} />
        ))}
      </div>
    </section>
  );
}
