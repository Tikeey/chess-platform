import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import AuthCard from "../components/AuthCard.jsx";
import FormErrors from "../components/FormErrors.jsx";
import FormField from "../components/FormField.jsx";

export default function LoginPage() {
  const { t } = useTranslation();
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ login: "", password: "" });
  // The refused answer itself is kept, so its messages follow a change of language.
  const [failure, setFailure] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={location.state?.from ?? "/"} replace />;

  const errors = failure ? describeError(failure, t) : { form: [], fields: {} };
  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setFailure(null);
    try {
      await login(form.login.trim(), form.password);
      navigate(location.state?.from ?? "/", { replace: true });
    } catch (error) {
      setFailure(error);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title={t("auth.loginTitle")}
      note={location.state?.from?.startsWith("/join/") ? t("auth.inviteNote") : null}
      failure={failure}
      footer={
        <>
          {t("auth.noAccount")} <Link to="/register" state={location.state}>{t("auth.register")}</Link>
        </>
      }
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        <FormErrors messages={errors.form} />
        <FormField
          id="login"
          label={t("auth.loginField")}
          value={form.login}
          onChange={update}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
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
    </AuthCard>
  );
}
