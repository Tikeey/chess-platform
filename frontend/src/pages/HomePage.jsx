import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { AssignmentList } from "../components/AssignmentParts.jsx";
import ChessBoard from "../components/ChessBoard.jsx";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import useLoad from "../hooks/useLoad.js";
import useNextPuzzle from "../hooks/useNextPuzzle.js";

const MAX_ASSIGNMENTS = 3;
const FEATURES = ["courses", "puzzles", "rating"];
// A book diagram of a quiet opening (Italian game), only to show what the site is about.
const GUEST_FEN = "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";

function GuestHome() {
  const { t } = useTranslation();
  return (
    <section className="guest-home">
      <div className="guest-intro">
        <h1>{t("home.title")}</h1>
        <p className="lead">{t("app.tagline")}</p>
        <div className="actions">
          <Link className="button" to="/register">
            {t("auth.register")}
          </Link>
          <Link className="button ghost" to="/login">
            {t("auth.login")}
          </Link>
        </div>
      </div>
      {/* Decoration: no focus, no clicks and nothing for a screen reader. */}
      <div className="guest-diagram" inert aria-hidden="true">
        <ChessBoard fen={GUEST_FEN} />
      </div>
      <div className="class-grid">
        {FEATURES.map((key) => (
          <div key={key} className="class-card">
            <strong>{t(`home.features.${key}.title`)}</strong>
            <span className="muted">{t(`home.features.${key}.text`)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

// What to do next: a student's unfinished homework, a teacher's current assignments.
function NextAssignments() {
  const { t } = useTranslation();
  const { data: items, error, reload } = useLoad(() => api("/assignments/"), "mine");

  const todo = items?.filter((a) => (a.my_progress ? !a.my_progress.done : !a.overdue)) ?? [];
  // What can still be done on time first; then the overdue ones, the most recent first.
  const current = [...todo.filter((a) => !a.overdue), ...todo.filter((a) => a.overdue).reverse()];
  return (
    <div className="card">
      <h2>{t("home.assignments")}</h2>
      <LoadError error={error} onRetry={reload} />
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

  if (user === null) return <GuestHome />;

  return (
    <section>
      <h1>{user ? t("home.greeting", { name: user.username }) : t("home.title")}</h1>
      <p className="lead">{t("app.tagline")}</p>
      {user && <UserHome user={user} />}
    </section>
  );
}
