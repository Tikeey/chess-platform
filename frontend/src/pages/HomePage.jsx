import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { AssignmentList } from "../components/AssignmentParts.jsx";
import FormErrors from "../components/FormErrors.jsx";
import useNextPuzzle from "../hooks/useNextPuzzle.js";

const MAX_ASSIGNMENTS = 3;
const FEATURES = ["courses", "puzzles", "rating"];

function GuestHome() {
  const { t } = useTranslation();
  return (
    <>
      <div className="actions">
        <Link className="button" to="/register">
          {t("auth.register")}
        </Link>
        <Link className="button ghost" to="/login">
          {t("auth.login")}
        </Link>
      </div>
      <div className="class-grid">
        {FEATURES.map((key) => (
          <div key={key} className="class-card">
            <strong>{t(`home.features.${key}.title`)}</strong>
            <span className="muted">{t(`home.features.${key}.text`)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

// What to do next: a student's unfinished homework, a teacher's current assignments.
function NextAssignments() {
  const { t } = useTranslation();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api("/assignments/").then(setItems).catch(setError);
  }, []);

  const todo = items?.filter((a) => (a.my_progress ? !a.my_progress.done : !a.overdue)) ?? [];
  // What can still be done on time first; then the overdue ones, the most recent first.
  const current = [...todo.filter((a) => !a.overdue), ...todo.filter((a) => a.overdue).reverse()];
  return (
    <div className="card">
      <h2>{t("home.assignments")}</h2>
      <FormErrors messages={error ? describeError(error, t).form : []} />
      {!items && !error && <p className="muted">{t("common.loading")}</p>}
      {items && current.length === 0 && <p className="muted">{t("home.noAssignments")}</p>}
      {current.length > 0 && <AssignmentList assignments={current.slice(0, MAX_ASSIGNMENTS)} showClass />}
      {items?.length > 0 && <Link to="/assignments">{t("home.allAssignments")}</Link>}
    </div>
  );
}

function UserHome({ user }) {
  const { t } = useTranslation();
  const next = useNextPuzzle();
  return (
    <>
      {["pending", "skipped"].includes(user.onboarding) && (
        <div className="card onboarding-banner">
          <h2>{t("onboarding.bannerTitle")}</h2>
          <p>{t("onboarding.bannerText")}</p>
          <Link className="button" to="/onboarding">
            {t("onboarding.takeTest")}
          </Link>
        </div>
      )}

      <div className="card">
        <h2>{t("home.progress")}</h2>
        <p className="big-number">{user.rating}</p>
        <p>
          {t("profile.level")}: <strong>{t(`levels.${user.level ?? "unknown"}`)}</strong>
        </p>
        <FormErrors messages={next.errors} />
        {next.message && <p className="muted">{t(next.message)}</p>}
        <div className="actions">
          <button type="button" className="button" onClick={next.goNext} disabled={next.busy}>
            {t("puzzles.next")}
          </button>
          <Link className="button ghost" to="/classes">
            {t("home.myClasses")}
          </Link>
        </div>
      </div>

      <NextAssignments />
    </>
  );
}

export default function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <section>
      <h1>{user ? t("home.greeting", { name: user.username }) : t("home.title")}</h1>
      <p className="lead">{t("app.tagline")}</p>
      {user === null && <GuestHome />}
      {user && <UserHome user={user} />}
    </section>
  );
}
