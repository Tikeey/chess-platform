import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import FormField from "../components/FormField.jsx";
import PuzzlePicker from "../components/PuzzlePicker.jsx";
import { fromLocalInput, toLocalInput } from "../utils/format.js";

function defaultDue() {
  // One week ahead, at 18:00 local time.
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(18, 0, 0, 0);
  return toLocalInput(date);
}

// New assignment: /classes/:classId/assignments/new. Edit: /assignments/:id/edit.
export default function AssignmentFormPage() {
  const { classId, id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [classroom, setClassroom] = useState(null);
  const [form, setForm] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [revision, setRevision] = useState(0); // a repeat of a failed load
  const retry = () => setRevision((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError(null);
    if (id) {
      api(`/assignments/${id}/`, { signal })
        .then((assignment) => {
          setClassroom(assignment.classroom);
          setForm({
            title: assignment.title,
            description: assignment.description,
            due_at: toLocalInput(assignment.due_at),
            original_due: assignment.due_at,
          });
          setTasks(assignment.tasks);
        })
        .catch((err) => { if (!signal.aborted) setError(err); });
    } else {
      api(`/classes/${classId}/`, { signal })
        .then((data) => {
          setClassroom(data);
          setForm({ title: "", description: "", due_at: defaultDue() });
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
    // An unchanged (possibly past) due date is sent back as it was, so it stays valid.
    const unchanged = form.original_due && toLocalInput(form.original_due) === form.due_at;
    const body = {
      title: form.title,
      description: form.description,
      due_at: unchanged ? form.original_due : fromLocalInput(form.due_at),
      task_ids: tasks.map((task) => task.id),
    };
    try {
      const assignment = await api(id ? `/assignments/${id}/` : `/classes/${classId}/assignments/`, {
        method: id ? "PATCH" : "POST",
        body,
      });
      navigate(`/assignments/${assignment.id}`, { replace: Boolean(id) });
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
      <h1>{id ? t("assignmentForm.editTitle") : t("assignmentForm.title")}</h1>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <FormErrors messages={formErrors} />
        <FormField
          id="title"
          label={t("assignmentForm.name")}
          value={form.title}
          onChange={update("title")}
          maxLength={200}
          errors={fields.title}
          required
        />
        <FormField
          id="due_at"
          type="datetime-local"
          label={t("assignmentForm.dueAt")}
          hint={t("assignmentForm.dueAtHint")}
          value={form.due_at}
          onChange={update("due_at")}
          errors={fields.due_at}
          required
        />
        <FormField
          id="description"
          label={t("assignmentForm.description")}
          hint={t("assignmentForm.descriptionHint")}
          value={form.description}
          onChange={update("description")}
          rows={4}
          maxLength={2000}
          errors={fields.description}
        />
        <PuzzlePicker selected={tasks} onChange={setTasks} label={t("assignments.puzzles")} />
        {fields.task_ids && <p className="field-error">{fields.task_ids.join(" ")}</p>}

        <button className="button" type="submit" disabled={submitting}>
          {submitting ? t("common.sending") : id ? t("common.save") : t("assignmentForm.submit")}
        </button>
      </form>
    </section>
  );
}
