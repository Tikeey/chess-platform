import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";
import FormField from "../components/FormField.jsx";
import LoadError from "../components/LoadError.jsx";
import useLoad from "../hooks/useLoad.js";
import PasswordCard from "../components/PasswordCard.jsx";
import { LANGUAGES } from "../i18n";
import { formatDate } from "../utils/format.js";

function TeacherRequestCard() {
  const { t, i18n } = useTranslation();
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState({ form: [], fields: {} });
  const [submitting, setSubmitting] = useState(false);

  const mine = useLoad(() => api("/teacher-requests/mine/"), "mine");
  const request = mine.data?.request;

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrors({ form: [], fields: {} });
    try {
      const data = await api("/teacher-requests/mine/", {
        method: "POST",
        body: { message: message.trim() },
      });
      mine.setData(data);
      setMessage("");
    } catch (error) {
      setErrors(describeError(error, t));
    } finally {
      setSubmitting(false);
    }
  }

  if (!mine.data) {
    if (!mine.error) return <p className="muted">{t("common.loading")}</p>;
    return (
      <div className="card">
        <h2>{t("teacherRequest.title")}</h2>
        <LoadError error={mine.error} onRetry={mine.reload} />
      </div>
    );
  }

  const canApply = !request || request.status === "rejected";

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

export default function ProfilePage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const languageLabel = LANGUAGES.find((l) => l.code === user.language)?.label ?? user.language;

  return (
    <section>
      <h1>{t("profile.title")}</h1>
      <div className="card">
        <dl className="details">
          <dt>{t("auth.username")}</dt>
          <dd>{user.username}</dd>
          <dt>{t("auth.email")}</dt>
          <dd>{user.email}</dd>
          <dt>{t("profile.role")}</dt>
          <dd>
            <span className={`badge role-${user.role}`}>{t(`roles.${user.role}`)}</span>
          </dd>
          <dt>{t("profile.rating")}</dt>
          <dd>{user.rating}</dd>
          <dt>{t("profile.level")}</dt>
          <dd>
            {t(`levels.${user.level ?? "unknown"}`)}
            {user.onboarding === "calibrating" && <p className="hint">{t("profile.calibrating")}</p>}
            {["pending", "skipped"].includes(user.onboarding) && (
              <>
                {" · "}
                <Link to="/onboarding">{t("onboarding.takeTest")}</Link>
              </>
            )}
          </dd>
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

      {user.role === "student" && <TeacherRequestCard />}
      {user.role === "teacher" && (
        <div className="card">
          <h2>{t("teacherRequest.title")}</h2>
          <p>{t("teacherRequest.alreadyTeacher")}</p>
        </div>
      )}
      <PasswordCard />
    </section>
  );
}
