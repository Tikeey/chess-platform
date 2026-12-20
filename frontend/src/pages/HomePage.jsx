import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api, timedApi } from "../api/client.js";
import { useAuth } from "../auth/AuthContext.jsx";
import knight from "../assets/club-knight.svg";
import { DueDate, progressText } from "../components/AssignmentParts.jsx";
import Icon from "../components/Icon.jsx";
import ChessBoard from "../components/ChessBoard.jsx";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import useLoad from "../hooks/useLoad.js";
import useNextPuzzle from "../hooks/useNextPuzzle.js";

const MAX_ASSIGNMENTS = 3;
const FEATURES = ["courses", "puzzles", "rating"];
// A book diagram of a quiet opening (Italian game), only to show what the site is about.
const GUEST_FEN = "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";

const FEATURE_ICONS = { courses: "classes", puzzles: "puzzles", rating: "leaderboard" };

function GuestHome() {
  const { t } = useTranslation();
  return (
    <section className="guest-home">
      <div className="guest-hero">
        <div className="guest-intro">
          <p className="guest-eyebrow">{t("home.guestEyebrow")}</p>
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
      </div>
      <ul className="guest-features">
        {FEATURES.map((key) => (
          <li key={key}>
            <span className="feature-icon">
              <Icon name={FEATURE_ICONS[key]} />
            </span>
            <h2>{t(`home.features.${key}.title`)}</h2>
            <p>{t(`home.features.${key}.text`)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

const GLYPHS = ["♞", "♛", "♜"];

// One assignment on the home page. The title link covers the whole row.
function HomeAssignment({ assignment, index }) {
  const { t } = useTranslation();
  const mine = assignment.my_progress;
  const count = mine ? mine.solved : assignment.class_progress.done;
  const total = mine ? mine.total : assignment.class_progress.students;
  const label =
    !mine && total === 0 ? t("assignments.noStudents") : progressText(assignment, t);
  return (
    <li className="club-task">
      <span className="club-task-symbol" aria-hidden="true">
        {GLYPHS[index % GLYPHS.length]}
      </span>
      <div className="club-task-name">
        <Link to={`/assignments/${assignment.id}`}>{assignment.title}</Link>
        <span>{assignment.classroom.title}</span>
      </div>
      <div className="club-task-due">
        <Icon name="clock" />
        <DueDate assignment={assignment} />
      </div>
      <div className="club-task-progress">
        {total > 0 && (
          <div
            className="progress-bar"
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={count}
          >
            <span style={{ width: `${(100 * count) / total}%` }} />
          </div>
        )}
        {/* A student's open work needs only the numbers; anything else is said in words. */}
        {mine && !mine.done && total > 0 ? (
          <span title={label}>
            {count} / {total}
          </span>
        ) : (
          <span>{label}</span>
        )}
      </div>
      <Icon name="right" />
    </li>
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
    <section className="card club-tasks">
      <div className="club-card-head">
        <h2>{t("home.assignments")}</h2>
        {items?.length > 0 && (
          <Link className="club-link" to="/assignments">
            {t("home.allAssignments")}
            <Icon name="arrow" />
          </Link>
        )}
      </div>
      <LoadError error={error} onRetry={reload} />
      {!items && !error && <p className="muted">{t("common.loading")}</p>}
      {items && current.length === 0 && <p className="muted">{t("home.noAssignments")}</p>}
      {current.length > 0 && (
        <ul className="club-task-list">
          {current.slice(0, MAX_ASSIGNMENTS).map((assignment, index) => (
            <HomeAssignment key={assignment.id} assignment={assignment} index={index} />
          ))}
        </ul>
      )}
    </section>
  );
}

// The next step: the placement test while it can still be taken or finished, otherwise
// practice. The account flag cannot tell a test that is running from one not started, so
// for those accounts the hero reads the test itself.
function Hero({ user }) {
  const { t } = useTranslation();
  const { updateUser } = useAuth();
  const next = useNextPuzzle();
  const unfinished = ["pending", "skipped"].includes(user.onboarding);
  const onboarding = useLoad(
    async (isCurrent) => {
      const data = await timedApi("/onboarding/");
      // Another tab may have moved the account on; the rating card follows.
      if (isCurrent() && data.status !== user.onboarding) updateUser(data.user);
      return data;
    },
    unfinished ? `${user.id}:${user.onboarding}` : null,
  );
  const state = onboarding.data;
  const running = state?.test?.status === "in_progress";
  // Until the answer is here nothing may be offered: practice is blocked during the test.
  const unknown = unfinished && !state;
  const placement = unfinished && (unknown || running || state.can_start);

  let title = "home.yourTurn";
  let text = "home.turnText";
  if (unknown) [title, text] = ["onboarding.title", null];
  else if (running) [title, text] = ["home.continueTitle", "home.continueText"];
  else if (placement) [title, text] = ["onboarding.bannerTitle", "onboarding.bannerText"];

  const testLink = (label) => (
    <Link className="club-cta" to="/onboarding">
      {t(label)}
      <Icon name="arrow" />
    </Link>
  );

  return (
    <section className={placement ? "club-hero is-placement" : "club-hero"}>
      <div className="club-hero-copy">
        <p className="club-eyebrow">
          <Icon name="puzzles" />
          {t(placement ? "home.placementEyebrow" : "home.training")}
        </p>
        <h2>{t(title)}</h2>
        {text && <p>{t(text)}</p>}
        {unknown ? (
          <>
            <LoadError error={onboarding.error} onRetry={onboarding.reload} />
            {onboarding.error ? (
              testLink("home.openTest")
            ) : (
              <p className="club-hero-note">{t("common.loading")}</p>
            )}
          </>
        ) : running ? (
          testLink("home.continueTest")
        ) : placement ? (
          <>
            {testLink("onboarding.takeTest")}
            <button type="button" className="club-secondary" onClick={next.goNext} disabled={next.busy}>
              {t("home.practice")}
            </button>
          </>
        ) : (
          <button type="button" className="club-cta" onClick={next.goNext} disabled={next.busy}>
            {t("puzzles.next")}
            <Icon name="arrow" />
          </button>
        )}
        <FormErrors messages={next.errors} />
        {next.message && <p className="club-hero-note">{t(next.message)}</p>}
      </div>
      {/* A picture, not a board: nothing to play and no solution in it. */}
      <div className="club-art" aria-hidden="true">
        <span className="club-ring" />
        <span className="club-floor" />
        <img src={knight} alt="" />
      </div>
    </section>
  );
}

function UserHome({ user }) {
  const { t } = useTranslation();
  return (
    <section className="club-home">
      <div className="club-head">
        <h1>{t("home.greeting", { name: user.username })}</h1>
        <Link className="club-link" to="/classes">
          <Icon name="classes" />
          {t("home.myClasses")}
          <Icon name="arrow" />
        </Link>
      </div>
      <div className="club-grid">
        <Hero user={user} />
        <section className="card club-rating">
          <div className="club-card-head">
            <h2>{t("home.yourRating")}</h2>
            <Icon name="leaderboard" />
          </div>
          <p className="club-elo">
            <strong className="big-number">{user.rating}</strong> Elo
          </p>
          <p className="club-level">
            <span aria-hidden="true">♜</span>
            <span className="visually-hidden">{t("profile.level")}: </span>
            <span>{t(`levels.${user.level ?? "unknown"}`)}</span>
          </p>
          {user.onboarding === "calibrating" && <p className="hint">{t("profile.calibrating")}</p>}
          <Link className="club-link" to="/profile">
            {t("home.myProfile")}
            <Icon name="arrow" />
          </Link>
        </section>
      </div>
      <NextAssignments />
    </section>
  );
}

export default function HomePage() {
  const { user } = useAuth();

  if (user === null) return <GuestHome />;
  return user ? <UserHome user={user} /> : null;
}
