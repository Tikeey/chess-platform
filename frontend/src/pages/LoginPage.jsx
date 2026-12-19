import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";
import FormField from "../components/FormField.jsx";

export default function LoginPage() {
  const { t } = useTranslation();
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ login: "", password: "" });
  const [errors, setErrors] = useState({ form: [], fields: {} });
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={location.state?.from ?? "/"} replace />;

  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setErrors({ form: [], fields: {} });
    try {
      await login(form.login.trim(), form.password);
      navigate(location.state?.from ?? "/", { replace: true });
    } catch (error) {
      setErrors(describeError(error, t));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="narrow">
      <h1>{t("auth.loginTitle")}</h1>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <FormErrors messages={errors.form} />
        <FormField
          id="login"
          label={t("auth.loginField")}
          value={form.login}
          onChange={update}
          autoComplete="username"
          required
          errors={errors.fields.login}
        />
        <FormField
          id="password"
          type="password"
          label={t("auth.password")}
          value={form.password}
          onChange={update}
          autoComplete="current-password"
          required
          errors={errors.fields.password}
        />
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? t("common.sending") : t("auth.login")}
        </button>
      </form>
      <p className="muted">
        {t("auth.noAccount")} <Link to="/register" state={location.state}>{t("auth.register")}</Link>
      </p>
    </section>
  );
}
