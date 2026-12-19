import { useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import FormErrors from "./FormErrors.jsx";
import FormField from "./FormField.jsx";

const EMPTY = { current_password: "", new_password: "" };

export default function PasswordCard() {
  const { t } = useTranslation();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const update = (event) => {
    setDone(false);
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      await api("/auth/password/", { method: "POST", body: form });
      setForm(EMPTY);
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const errors = error ? describeError(error, t) : { form: [], fields: {} };
  return (
    <div className="card">
      <h2>{t("password.title")}</h2>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <FormErrors messages={errors.form} />
        {done && <p className="alert success">{t("password.done")}</p>}
        <FormField
          id="current_password"
          type="password"
          label={t("password.current")}
          value={form.current_password}
          onChange={update}
          autoComplete="current-password"
          errors={errors.fields.current_password}
          required
        />
        <FormField
          id="new_password"
          type="password"
          label={t("password.new")}
          hint={t("auth.passwordHint")}
          value={form.new_password}
          onChange={update}
          autoComplete="new-password"
          errors={errors.fields.new_password}
          required
        />
        <button className="button" type="submit" disabled={busy}>
          {busy ? t("common.sending") : t("password.submit")}
        </button>
      </form>
    </div>
  );
}
