import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import FormField from "../components/FormField.jsx";

const LEVELS = ["", "beginner", "intermediate", "advanced"];

// Create (/classes/new) or edit (/classes/:id/edit) a class.
// Only admins may create public courses (OQ-13); the type cannot change later.
export default function ClassFormPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(
    id ? null : { title: "", description: "", type: "private", level: "" },
  );
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [revision, setRevision] = useState(0); // a repeat of a failed load
  const retry = () => setRevision((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError(null);
    if (!id) return;
    api(`/classes/${id}/`, { signal })
      .then((data) =>
        setForm({ title: data.title, description: data.description, type: data.type, level: data.level }),
      )
      .catch((err) => { if (!signal.aborted) setError(err); });
    return () => controller.abort();
  }, [id, revision]);

  const update = (name) => (event) => setForm({ ...form, [name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const body = id ? { title: form.title, description: form.description, level: form.level } : form;
      const data = await api(id ? `/classes/${id}/` : "/classes/", {
        method: id ? "PATCH" : "POST",
        body,
      });
      navigate(`/classes/${data.id}`, { replace: Boolean(id) });
    } catch (err) {
      setError(err);
      setSubmitting(false);
    }
  }

  const { form: formErrors, fields } = error ? describeError(error, t) : { form: [], fields: {} };
  if (!form) {
    return (
      <section>
        <LoadError error={error} onRetry={retry} />
        {!error && <p className="muted">{t("common.loading")}</p>}
      </section>
    );
  }

  return (
    <section className="narrow">
      <h1>{id ? t("classForm.editTitle") : t("classForm.title")}</h1>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <FormErrors messages={formErrors} />
        <FormField
          id="title"
          label={t("classForm.name")}
          value={form.title}
          onChange={update("title")}
          maxLength={200}
          errors={fields.title}
          required
        />
        <FormField
          id="description"
          label={t("classForm.description")}
          value={form.description}
          onChange={update("description")}
          rows={4}
          maxLength={2000}
          errors={fields.description}
        />
        {!id && user.role === "admin" && (
          <fieldset className="field radio-group">
            <legend>{t("classForm.type")}</legend>
            {["private", "public"].map((value) => (
              <label key={value}>
                <input
                  type="radio"
                  name="type"
                  value={value}
                  checked={form.type === value}
                  onChange={update("type")}
                />
                {t(`classes.type.${value}`)}
              </label>
            ))}
            <p className="hint">{t("classForm.typeHint")}</p>
          </fieldset>
        )}
        <div className="field">
          <label htmlFor="level">{t("classForm.level")}</label>
          <select id="level" value={form.level} onChange={update("level")}>
            {LEVELS.map((value) => (
              <option key={value} value={value}>
                {value ? t(`levels.${value}`) : t("classForm.noLevel")}
              </option>
            ))}
          </select>
          {fields.level && <p className="field-error">{fields.level.join(" ")}</p>}
        </div>
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? t("common.sending") : id ? t("common.save") : t("classForm.submit")}
        </button>
      </form>
    </section>
  );
}
