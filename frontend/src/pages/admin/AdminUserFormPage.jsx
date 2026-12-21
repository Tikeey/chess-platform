import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";

import { api } from "../../api/client.js";
import { describeError } from "../../api/errors.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import FormErrors from "../../components/FormErrors.jsx";
import LoadError from "../../components/LoadError.jsx";
import FormField from "../../components/FormField.jsx";
import { formatDateTime } from "../../utils/format.js";

const EMPTY = { username: "", email: "", role: "student", language: "ru", access_tier: "free", is_active: true, password: "" };
const ROLES = ["student", "teacher", "admin"];
const LANGUAGES = { ru: "Русский", kk: "Қазақша", en: "English" };

export default function AdminUserFormPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const { user: me } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(id ? null : EMPTY);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [revision, setRevision] = useState(0); // a repeat of a failed load
  const retry = () => setRevision((value) => value + 1);
  const isSelf = Number(id) === me.id;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError(null);
    if (!id) return;
    api(`/admin/users/${id}/`, { signal })
      .then((user) => {
        setInfo(user);
        setForm({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, user[k] ?? EMPTY[k]])), password: "" });
      })
      .catch((err) => { if (!signal.aborted) setError(err); });
    return () => controller.abort();
  }, [id, revision]);

  const update = (name) => (event) =>
    setForm({ ...form, [name]: event.target.type === "checkbox" ? event.target.checked : event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const body = { ...form };
    if (id && !body.password) delete body.password; // empty = keep the old password
    try {
      await api(id ? `/admin/users/${id}/` : "/admin/users/", { method: id ? "PATCH" : "POST", body });
      navigate("/admin/users");
    } catch (err) {
      setError(err);
      setSubmitting(false);
    }
  }

  const { form: formErrors, fields } = error ? describeError(error, t) : { form: [], fields: {} };
  if (!form) return error ? <LoadError error={error} onRetry={retry} /> : <p className="muted">{t("common.loading")}</p>;

  return (
    <section>
      <p>
        <Link className="admin-back" to="/admin/users">← {t("admin.nav.users")}</Link>
      </p>
      <h1>{id ? t("admin.users.editTitle", { name: info?.username }) : t("admin.users.create")}</h1>
      {info && (
        <p className="muted small">
          {[
            t("admin.users.ratingInfo", { rating: info.rating }),
            t("admin.users.attemptsInfo", { count: info.attempts_count }),
            t("admin.users.classesInfo", { count: info.owned_classes_count }),
            `${t("admin.users.joined")}: ${formatDateTime(info.date_joined, i18n.language)}`,
          ].join(" · ")}
        </p>
      )}
      <form className="form admin-form" onSubmit={handleSubmit} noValidate>
        <FormErrors messages={formErrors} />
        <fieldset>
          <legend>{t("admin.users.account")}</legend>
          <FormField id="username" label={t("auth.username")} value={form.username} onChange={update("username")} errors={fields.username} maxLength={150} required />
          <FormField id="email" type="email" label={t("auth.email")} value={form.email} onChange={update("email")} errors={fields.email} required />
          <FormField
            id="password"
            type="password"
            autoComplete="new-password"
            label={id ? t("admin.users.newPassword") : t("auth.password")}
            hint={id ? t("admin.users.newPasswordHint") : t("auth.passwordHint")}
            value={form.password}
            onChange={update("password")}
            errors={fields.password}
            required={!id}
          />
        </fieldset>
        <fieldset>
          <legend>{t("admin.users.access")}</legend>
          <div className="field">
            <label htmlFor="role">{t("profile.role")}</label>
            <select id="role" value={form.role} onChange={update("role")} disabled={isSelf}>
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {t(`roles.${role}`)}
                </option>
              ))}
            </select>
            {isSelf && <p className="hint">{t("admin.users.selfHint")}</p>}
            {fields.role && <p className="field-error">{fields.role.join(" ")}</p>}
          </div>
          <div className="field">
            <label htmlFor="language">{t("admin.users.language")}</label>
            <select id="language" value={form.language} onChange={update("language")}>
              {Object.entries(LANGUAGES).map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="access_tier">{t("premium.planLabel")}</label>
            <select id="access_tier" value={form.access_tier} onChange={update("access_tier")}>
              {["free", "premium"].map((tier) => (
                <option key={tier} value={tier}>
                  {t(`premium.plans.${tier}`)}
                </option>
              ))}
            </select>
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={form.is_active} onChange={update("is_active")} disabled={isSelf} />
            {t("admin.users.active")}
          </label>
        </fieldset>
        <div className="actions">
          <button className="button" type="submit" disabled={submitting}>
            {submitting ? t("common.sending") : t("common.save")}
          </button>
          <Link className="button ghost" to="/admin/users">
            {t("common.cancel")}
          </Link>
        </div>
      </form>
    </section>
  );
}
