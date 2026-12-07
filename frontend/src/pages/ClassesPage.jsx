import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";

const SCOPES = ["mine", "public"];

export function ClassCard({ classroom }) {
  const { t } = useTranslation();
  // With a pending or declined request the class is not open yet, so the card is not a link.
  const open = ["owner", "approved", null].includes(classroom.my_status) || classroom.type === "public";
  const Card = open ? Link : "div";
  return (
    <Card className={`class-card${open ? "" : " closed"}`} to={open ? `/classes/${classroom.id}` : undefined}>
      <span className="class-card-head">
        <strong>{classroom.title}</strong>
        <span className={`badge type-${classroom.type}`}>{t(`classes.type.${classroom.type}`)}</span>
      </span>
      {classroom.description && <span className="muted clamp">{classroom.description}</span>}
      <span className="muted small">
        {[
          classroom.level && t(`levels.${classroom.level}`),
          t("classes.lessonsCount", { count: classroom.lessons_count }),
          t("classes.membersCount", { count: classroom.members_count }),
          t("classes.by", { name: classroom.owner.username }),
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {classroom.my_status && classroom.my_status !== "approved" && (
        <span className={`badge status-${classroom.my_status}`}>
          {t(`classes.myStatus.${classroom.my_status}`)}
        </span>
      )}
    </Card>
  );
}

export default function ClassesPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [scope, setScope] = useState("mine");
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [code, setCode] = useState("");

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setError(null);
    api(`/classes/?scope=${scope}`)
      .then((data) => !cancelled && setItems(data))
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
    };
  }, [scope]);

  function handleJoin(event) {
    event.preventDefault();
    const clean = code.trim().toUpperCase();
    if (clean) navigate(`/join/${encodeURIComponent(clean)}`);
  }

  const canCreate = user.role === "teacher" || user.role === "admin";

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
            onClick={() => setScope(value)}
          >
            {t(`classes.scope.${value}`)}
          </button>
        ))}
      </div>

      <FormErrors messages={error ? describeError(error, t).form : []} />
      {!items && !error && <p className="muted">{t("common.loading")}</p>}
      {items?.length === 0 && (
        <p className="muted">{scope === "mine" ? t("classes.emptyMine") : t("classes.emptyPublic")}</p>
      )}
      <div className="class-grid">
        {items?.map((classroom) => (
          <ClassCard key={classroom.id} classroom={classroom} />
        ))}
      </div>
    </section>
  );
}
