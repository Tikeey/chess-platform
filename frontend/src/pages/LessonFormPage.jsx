import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import FormField from "../components/FormField.jsx";
import Markdown from "../components/Markdown.jsx";
import PuzzlePicker from "../components/PuzzlePicker.jsx";

const SAMPLE_FEN = "```fen\nr1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3\n```";

// New lesson: /classes/:classId/lessons/new. Edit: /lessons/:id/edit.
export default function LessonFormPage() {
  const { classId, id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [classroom, setClassroom] = useState(null);
  const [form, setForm] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [mode, setMode] = useState("write");
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [revision, setRevision] = useState(0); // a repeat of a failed load
  const retry = () => setRevision((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError(null);
    if (id) {
      api(`/lessons/${id}/`, { signal })
        .then((lesson) => {
          setClassroom(lesson.classroom);
          setForm({ title: lesson.title, content: lesson.content, level_no: lesson.level_no ?? "" });
          setTasks(lesson.tasks);
        })
        .catch((err) => { if (!signal.aborted) setError(err); });
    } else {
      api(`/classes/${classId}/`, { signal })
        .then((data) => {
          setClassroom(data);
          setForm({ title: "", content: "", level_no: data.type === "public" ? "1" : "" });
        })
        .catch((err) => { if (!signal.aborted) setError(err); });
    }
    return () => controller.abort();
  }, [classId, id, revision]);

  const update = (name) => (event) => setForm({ ...form, [name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const body = {
      title: form.title,
      content: form.content,
      task_ids: tasks.map((task) => task.id),
    };
    if (classroom.type === "public") body.level_no = form.level_no === "" ? null : Number(form.level_no);
    try {
      const lesson = await api(id ? `/lessons/${id}/` : `/classes/${classId}/lessons/`, {
        method: id ? "PATCH" : "POST",
        body,
      });
      navigate(`/lessons/${lesson.id}`, { replace: Boolean(id) });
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
    <section className="lesson-form">
      <p className="muted">{classroom.title}</p>
      <h1>{id ? t("lessonForm.editTitle") : t("lessonForm.title")}</h1>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <FormErrors messages={formErrors} />
        <FormField
          id="title"
          label={t("lessonForm.name")}
          value={form.title}
          onChange={update("title")}
          maxLength={200}
          errors={fields.title}
          required
        />
        {classroom.type === "public" && (
          <FormField
            id="level_no"
            type="number"
            min={1}
            max={20}
            label={t("lessonForm.levelNo")}
            hint={t("lessonForm.levelNoHint")}
            value={form.level_no}
            onChange={update("level_no")}
            errors={fields.level_no}
          />
        )}

        <div className="field">
          <div className="tabs compact" role="tablist">
            {["write", "preview"].map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                className={mode === value ? "active" : ""}
                onClick={() => setMode(value)}
              >
                {t(`lessonForm.${value}`)}
              </button>
            ))}
          </div>
          {mode === "write" ? (
            <>
              <label htmlFor="content" className="visually-hidden">
                {t("lessonForm.content")}
              </label>
              <textarea
                id="content"
                className="content-editor"
                value={form.content}
                onChange={update("content")}
                rows={16}
                maxLength={20000}
                aria-describedby="content-hint"
                aria-invalid={Boolean(fields.content)}
              />
              <div id="content-hint" className="hint">
                <p>{t("lessonForm.contentHint")}</p>
                <pre className="code-sample">
                  <code>{SAMPLE_FEN}</code>
                </pre>
              </div>
              {fields.content && <p className="field-error">{fields.content.join(" ")}</p>}
            </>
          ) : (
            <div className="preview-box">
              {form.content.trim() ? <Markdown>{form.content}</Markdown> : <p className="muted">{t("lessonForm.nothing")}</p>}
            </div>
          )}
        </div>

        <PuzzlePicker selected={tasks} onChange={setTasks} />
        {fields.task_ids && <p className="field-error">{fields.task_ids.join(" ")}</p>}

        <button className="button" type="submit" disabled={submitting}>
          {submitting ? t("common.sending") : id ? t("common.save") : t("lessonForm.submit")}
        </button>
      </form>
    </section>
  );
}
