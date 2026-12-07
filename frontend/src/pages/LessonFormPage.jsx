import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import FormErrors from "../components/FormErrors.jsx";
import FormField from "../components/FormField.jsx";
import Markdown from "../components/Markdown.jsx";

const MAX_TASKS = 20;
const SAMPLE_FEN = "```fen\nr1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3\n```";

function PuzzlePicker({ selected, onChange }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return undefined;
    }
    // Small debounce so typing does not send a request per key.
    const timer = setTimeout(() => {
      api(`/puzzles/?q=${encodeURIComponent(q)}`)
        .then((data) => setResults(data.results))
        .catch(setError);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const chosen = new Set(selected.map((task) => task.id));

  function move(index, delta) {
    const next = [...selected];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    onChange(next);
  }

  return (
    <div className="field">
      <label htmlFor="puzzle-search">{t("lessonForm.puzzles")}</label>
      <p className="hint">{t("lessonForm.puzzlesHint", { max: MAX_TASKS })}</p>
      {selected.length > 0 && (
        <ol className="picked">
          {selected.map((task, index) => (
            <li key={task.id}>
              <span>
                {task.title} <span className="muted small">({task.difficulty})</span>
              </span>
              <span className="row-actions">
                <button type="button" className="button small ghost" disabled={index === 0} onClick={() => move(index, -1)} aria-label={t("lessonForm.moveUp")}>
                  ↑
                </button>
                <button type="button" className="button small ghost" disabled={index === selected.length - 1} onClick={() => move(index, 1)} aria-label={t("lessonForm.moveDown")}>
                  ↓
                </button>
                <button type="button" className="button small danger" onClick={() => onChange(selected.filter((item) => item.id !== task.id))}>
                  {t("classes.remove")}
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}
      <input
        id="puzzle-search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t("lessonForm.searchPlaceholder")}
        autoComplete="off"
      />
      <FormErrors messages={error ? describeError(error, t).form : []} />
      {results.length > 0 && (
        <ul className="picker-results">
          {results.map((task) => (
            <li key={task.id}>
              <span>
                {task.title} <span className="muted small">({task.difficulty})</span>
              </span>
              <button
                type="button"
                className="button small ghost"
                disabled={chosen.has(task.id) || selected.length >= MAX_TASKS}
                onClick={() => onChange([...selected, task])}
              >
                {chosen.has(task.id) ? t("lessonForm.added") : t("lessonForm.add")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim() && results.length === 0 && <p className="muted small">{t("lessonForm.noResults")}</p>}
    </div>
  );
}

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

  useEffect(() => {
    if (id) {
      api(`/lessons/${id}/`)
        .then((lesson) => {
          setClassroom(lesson.classroom);
          setForm({ title: lesson.title, content: lesson.content, level_no: lesson.level_no ?? "" });
          setTasks(lesson.tasks);
        })
        .catch(setError);
    } else {
      api(`/classes/${classId}/`)
        .then((data) => {
          setClassroom(data);
          setForm({ title: "", content: "", level_no: data.type === "public" ? "1" : "" });
        })
        .catch(setError);
    }
  }, [classId, id]);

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
        <FormErrors messages={formErrors} />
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
              <p id="content-hint" className="hint">
                {t("lessonForm.contentHint")} <code>{SAMPLE_FEN.split("\n").join(" ⏎ ")}</code>
              </p>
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
