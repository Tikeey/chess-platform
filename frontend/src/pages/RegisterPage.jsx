import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";
import FormField from "../components/FormField.jsx";

export default function RegisterPage() {
  const { t, i18n } = useTranslation();
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [errors, setErrors] = useState({ form: [], fields: {} });
  const [submitting, setSubmitting] = useState(false);

  // A new account lands on the placement test (6.1). Somebody who came by a class invite
  // sees the invite first; the join page and the home page offer the test later.
  const from = location.state?.from;
  const landing = from?.startsWith("/join/") ? from : "/onboarding";
  // Right after registering, the user is set before navigate() runs, so this redirect decides.
  if (user) return <Navigate to={user.onboarding === "pending" ? landing : "/profile"} replace />;

  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrors({ form: [], fields: {} });
    try {
      // The language picked in the switcher becomes the profile language.
      await register({
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        language: i18n.resolvedLanguage,
      });
      navigate(landing, { replace: true });
    } catch (error) {
      setErrors(describeError(error, t));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="narrow">
      <h1>{t("auth.registerTitle")}</h1>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <FormErrors messages={errors.form} />
        <FormField
          id="username"
          label={t("auth.username")}
          value={form.username}
          onChange={update}
          autoComplete="username"
          hint={t("auth.usernameHint")}
          required
          errors={errors.fields.username}
        />
        <FormField
          id="email"
          type="email"
          label={t("auth.email")}
          value={form.email}
          onChange={update}
          autoComplete="email"
          required
          errors={errors.fields.email}
        />
        <FormField
          id="password"
          type="password"
          label={t("auth.password")}
          value={form.password}
          onChange={update}
          autoComplete="new-password"
          hint={t("auth.passwordHint")}
          required
          errors={errors.fields.password}
        />
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? t("common.sending") : t("auth.register")}
        </button>
      </form>
      <p className="muted">
        {t("auth.haveAccount")} <Link to="/login" state={location.state}>{t("auth.login")}</Link>
      </p>
    </section>
  );
}
