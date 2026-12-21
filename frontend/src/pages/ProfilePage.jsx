import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api, timedApi } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";
import FormField from "../components/FormField.jsx";
import Icon from "../components/Icon.jsx";
import LoadError from "../components/LoadError.jsx";
import PasswordCard from "../components/PasswordCard.jsx";
import useLoad from "../hooks/useLoad.js";
import { LANGUAGES } from "../i18n";
import { formatDate } from "../utils/format.js";
import "../account.css";

function TeacherRequestCard() {
  const { t, i18n } = useTranslation();
  const [message, setMessage] = useState("");
  // The failure itself, so that its messages follow the language.
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const mine = useLoad(() => api("/teacher-requests/mine/"), "mine");
  const request = mine.data?.request;

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data = await api("/teacher-requests/mine/", {
        method: "POST",
        body: { message: message.trim() },
      });
      mine.setData(data);
      setMessage("");
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  if (!mine.data) {
    return (
      <div className="card">
        <h2>{t("teacherRequest.title")}</h2>
        {mine.error ? (
          <LoadError error={mine.error} onRetry={mine.reload} />
        ) : (
          <p className="muted">{t("common.loading")}</p>
        )}
      </div>
    );
  }

  const canApply = !request || request.status === "rejected";
  const errors = error ? describeError(error, t) : { form: [], fields: {} };

  return (
    <div className="card">
      <h2>{t("teacherRequest.title")}</h2>
      {request && (
        <p>
          <span className={`badge status-${request.status}`}>
            {t(`teacherRequest.status.${request.status}`)}
          </span>{" "}
          <span className="muted">
            {t("teacherRequest.sentOn", { date: formatDate(request.created_at, i18n.language) })}
          </span>
        </p>
      )}
      {request?.status === "pending" && <p>{t("teacherRequest.pendingText")}</p>}
      {request?.status === "rejected" && <p>{t("teacherRequest.rejectedText")}</p>}

      {canApply && (
        <form className="form" onSubmit={handleSubmit} noValidate>
          {!request && <p>{t("teacherRequest.intro")}</p>}
          <FormErrors messages={errors.form} />
          <FormField
            id="message"
            label={t("teacherRequest.message")}
            hint={t("teacherRequest.messageHint")}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={4}
            maxLength={1000}
            errors={errors.fields.message}
          />
          <button className="button" type="submit" disabled={submitting}>
            {submitting ? t("common.sending") : t("teacherRequest.submit")}
          </button>
        </form>
      )}
    </div>
  );
}

// What comes next for this account. Only the server knows whether the placement test is
// running or may still be taken, so those states are read, never guessed from the rating.
function NextStep({ user }) {
  const { t } = useTranslation();
  const { updateUser } = useAuth();
  const unfinished = ["pending", "skipped"].includes(user.onboarding);
  const onboarding = useLoad(
    async (isCurrent) => {
      const data = await timedApi("/onboarding/");
      // Another tab may have moved the account on; the header card follows.
      if (isCurrent() && data.status !== user.onboarding) {
        // Only what placement decides: the rest of this answer may be older than the
        // account here (a language saved while the read was on its way).
        const { id, onboarding, rating, level } = data.user;
        updateUser((current) => (current?.id === id ? { ...current, onboarding, rating, level } : current));
      }
      return data;
    },
    unfinished ? `${user.id}:${user.onboarding}` : null,
  );
  const state = onboarding.data;

  if (unfinished && !state) {
    if (!onboarding.error) return <p className="muted profile-next-wait">{t("common.loading")}</p>;
    return <LoadError error={onboarding.error} onRetry={onboarding.reload} />;
  }

  const running = unfinished && state.test?.status === "in_progress";
  const offered = unfinished && !running && state.can_start;
  let title = "home.yourTurn";
  let text = "home.turnText";
  let link = "home.solvePuzzles";
  let to = "/puzzles";
  if (running) [title, text, link, to] = ["home.continueTitle", "home.continueText", "home.continueTest", "/onboarding"];
  else if (offered)
    [title, text, link, to] = ["onboarding.bannerTitle", "onboarding.bannerText", "onboarding.takeTest", "/onboarding"];
  else if (user.onboarding === "calibrating") text = "profile.calibrating";

  return (
    <div className={`next-step profile-next${running || offered ? " is-waiting" : ""}`}>
      <p>
        <strong>{t(title)}</strong>
        <span>{t(text)}</span>
        {running && (
          <span className="muted small">
            {t("onboarding.progress", {
              done: state.test.tasks.filter((task) => ["solved", "failed"].includes(task.result)).length,
            })}
          </span>
        )}
      </p>
      <Link className="button" to={to}>
        {t(link)}
        <Icon name="arrow" />
      </Link>
    </div>
  );
}

export default function ProfilePage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const languageLabel = LANGUAGES.find((l) => l.code === user.language)?.label ?? user.language;

  return (
    <section className="profile-page">
      <h1>{t("profile.title")}</h1>

      <div className="profile-hero">
        <span className="profile-initial" aria-hidden="true">
          {Array.from(user.username)[0]?.toUpperCase()}
        </span>
        <dl className="profile-identity">
          <dt className="visually-hidden">{t("auth.username")}</dt>
          <dd className="profile-name">{user.username}</dd>
          <dt className="visually-hidden">{t("auth.email")}</dt>
          <dd>{user.email}</dd>
          <dt className="visually-hidden">{t("profile.role")}</dt>
          <dd>
            <span className="badge profile-role">{t(`roles.${user.role}`)}</span>
          </dd>
        </dl>
        <dl className="profile-standing">
          <dt>{t("profile.rating")}</dt>
          <dd className="profile-rating">{user.rating}</dd>
          <dt>{t("profile.level")}</dt>
          <dd className="profile-level">{t(`levels.${user.level ?? "unknown"}`)}</dd>
        </dl>
      </div>

      <NextStep user={user} />

      <div className="card profile-account">
        <h2>{t("profile.account")}</h2>
        <dl className="details">
          {/* Teachers and admins join any class without Premium (6.9). */}
          {(user.role === "student" || user.access_tier === "premium") && (
            <>
              <dt>{t("premium.planLabel")}</dt>
              <dd>
                {t(`premium.plans.${user.access_tier}`)}
                {" · "}
                <Link to="/premium">
                  {user.access_tier === "premium" ? t("premium.manage") : t("premium.upgradeShort")}
                </Link>
              </dd>
            </>
          )}
          <dt>{t("language.label")}</dt>
          <dd>{languageLabel}</dd>
          <dt>{t("profile.memberSince")}</dt>
          <dd>{formatDate(user.date_joined, i18n.language)}</dd>
        </dl>
      </div>

      <div className="profile-forms">
        {user.role === "student" && <TeacherRequestCard />}
        {user.role === "teacher" && (
          <div className="card">
            <h2>{t("teacherRequest.title")}</h2>
            <p>{t("teacherRequest.alreadyTeacher")}</p>
          </div>
        )}
        <PasswordCard />
      </div>
    </section>
  );
}
