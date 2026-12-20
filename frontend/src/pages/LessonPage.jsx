import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { puzzleTitle } from "../utils/format.js";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import NotFoundRecord from "../components/NotFoundRecord.jsx";
import useLoad from "../hooks/useLoad.js";
import Markdown from "../components/Markdown.jsx";

export default function LessonPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [error, setError] = useState(null); // of an action
  const load = useLoad(() => api(`/lessons/${id}/`), id);
  const { data: lesson, setData: setLesson } = load;

  useEffect(() => setError(null), [id]);

  async function markRead() {
    try {
      setLesson(await api(`/lessons/${id}/read/`, { method: "POST" }));
    } catch (err) {
      setError(err);
    }
  }

  async function remove() {
    if (!window.confirm(t("lessons.deleteConfirm", { title: lesson.title }))) return;
    try {
      await api(`/lessons/${id}/`, { method: "DELETE" });
      navigate(`/classes/${lesson.classroom.id}`);
    } catch (err) {
      setError(err);
    }
  }

  const errors = error ? describeError(error, t).form : [];
  if (!lesson) {
    if (load.error?.status === 404) return <NotFoundRecord kind="lesson" />;
    return (
      <section>
        <LoadError error={load.error} onRetry={load.reload} />
        {!load.error && <p className="muted">{t("common.loading")}</p>}
      </section>
    );
  }

  const solved = lesson.tasks.filter((task) => task.my_result === "solved").length;
  const unsolved = lesson.tasks.find((task) => task.my_result !== "solved");

  return (
    <article className="lesson">
      <p className="muted">
        <Link to={`/classes/${lesson.classroom.id}`}>← {lesson.classroom.title}</Link>
      </p>
      <div className="page-head">
        <h1>{lesson.title}</h1>
        {lesson.can_manage && (
          <div className="actions">
            <Link className="button ghost" to={`/lessons/${id}/edit`}>
              {t("common.edit")}
            </Link>
            <button type="button" className="button danger" onClick={remove}>
              {t("common.delete")}
            </button>
          </div>
        )}
      </div>
      {(lesson.level_no || (lesson.tasks.length > 0 && lesson.done && !lesson.can_manage)) && (
        <p className="class-facts">
          {lesson.level_no && <span>{t("lessons.level", { level: lesson.level_no })}</span>}
          {lesson.tasks.length > 0 && lesson.done && !lesson.can_manage && (
            <span className="badge result-solved">{t("lessons.done")}</span>
          )}
        </p>
      )}
      <FormErrors messages={errors} />

      <div className="reading">
        <Markdown>{lesson.content}</Markdown>
      </div>

      {lesson.tasks.length > 0 && (
        <div className="card">
          <h2>{t("lessons.practice")}</h2>
          <p className="muted">{t("lessons.solvedOf", { solved, total: lesson.tasks.length })}</p>
          {unsolved && !lesson.can_manage && (
            <p>
              <Link className="button" to={`/puzzles/${unsolved.id}?lesson=${lesson.id}`}>
                {t("lessons.solveNext")}
              </Link>
            </p>
          )}
          <ol className="lesson-list">
            {lesson.tasks.map((task) => (
              <li key={task.id}>
                <Link to={`/puzzles/${task.id}?lesson=${lesson.id}`}>{puzzleTitle(task, t)}</Link>
                <span className="muted small">
                  {t("puzzles.ratingLabel")}: {task.difficulty}
                </span>
                {task.my_result === "solved" && (
                  <span className="badge result-solved">{t("puzzles.result_solved")}</span>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Without puzzles there is nothing to check, so the student marks the lesson. */}
      {lesson.tasks.length === 0 && !lesson.can_manage && (
        <div className="actions">
          {lesson.done ? (
            <span className="badge result-solved">{t("lessons.done")}</span>
          ) : (
            <button type="button" className="button" onClick={markRead}>
              {t("lessons.markRead")}
            </button>
          )}
        </div>
      )}

      <nav className="pager lesson-nav" aria-label={t("lessons.navigation")}>
        {lesson.previous_id ? (
          <Link className="button ghost small" to={`/lessons/${lesson.previous_id}`}>
            ← {t("lessons.previous")}
          </Link>
        ) : (
          <span />
        )}
        {lesson.next_id ? (
          <Link className="button small" to={`/lessons/${lesson.next_id}`}>
            {t("lessons.next")} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}
