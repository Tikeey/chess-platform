import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { puzzleTitle } from "../utils/format.js";
import { DueDate, Progress, ResultBadge } from "../components/AssignmentParts.jsx";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import NotFoundRecord from "../components/NotFoundRecord.jsx";
import useLoad from "../hooks/useLoad.js";
import Markdown from "../components/Markdown.jsx";

// The teacher's table: students in rows, puzzles in columns (CLAUDE.md demo item 6).
function Results({ assignment }) {
  const { t } = useTranslation();
  const { data, error, reload } = useLoad(
    () => api(`/assignments/${assignment.id}/results/`),
    JSON.stringify([assignment.id, ...assignment.tasks.map((task) => task.id)]),
  );

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data || data.task_ids?.some((task, i) => assignment.tasks[i]?.id !== task) ||
      (data.task_ids && data.task_ids.length !== assignment.tasks.length)) return <p className="muted">{t("common.loading")}</p>;
  if (data.students.length === 0) return <p className="muted">{t("assignments.noStudents")}</p>;

  return (
    <>
      <div className="table-wrap results-wrap">
        <table className="table results-table">
          <thead>
            <tr>
              <th>{t("auth.username")}</th>
              <th>{t("profile.rating")}</th>
              {assignment.tasks.map((task, index) => (
                <th key={task.id} className="center" title={puzzleTitle(task, t)}>
                  <Link to={`/puzzles/${task.id}?assignment=${assignment.id}`}>{index + 1}</Link>
                </th>
              ))}
              <th>{t("assignments.solved")}</th>
            </tr>
          </thead>
          <tbody>
            {data.students.map((row) => (
              <tr key={row.user.id}>
                <td>
                  <span className="row-name">{row.user.username}</span>
                </td>
                <td>{row.rating}</td>
                {row.cells.map((cell, index) => (
                  <td key={assignment.tasks[index].id} className="center">
                    <ResultBadge cell={cell} compact />
                  </td>
                ))}
                <td className="nowrap">
                  {row.progress.solved}/{row.progress.total}
                  {row.progress.done && (
                    <>
                      {" "}
                      <span className="badge result-solved">{t("assignments.result.done")}</span>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">{t("assignments.legend")}</p>
    </>
  );
}

export default function AssignmentPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [error, setError] = useState(null); // of an action
  const load = useLoad(() => api(`/assignments/${id}/`), id);
  const assignment = load.data;

  useEffect(() => setError(null), [id]);

  async function remove() {
    if (!window.confirm(t("assignments.deleteConfirm", { title: assignment.title }))) return;
    try {
      await api(`/assignments/${id}/`, { method: "DELETE" });
      navigate(`/classes/${assignment.classroom.id}?tab=assignments`);
    } catch (err) {
      setError(err);
    }
  }

  const errors = error ? describeError(error, t).form : [];
  if (!assignment) {
    if (load.error?.status === 404) return <NotFoundRecord kind="assignment" />;
    return (
      <section>
        <LoadError error={load.error} onRetry={load.reload} />
        {!load.error && <p className="muted">{t("common.loading")}</p>}
      </section>
    );
  }

  const progress = assignment.my_progress;
  const unsolved = progress && assignment.tasks.find((task) => task.result?.status !== "solved");

  return (
    <article className="assignment">
      <p className="muted">
        <Link to={`/classes/${assignment.classroom.id}?tab=assignments`}>← {assignment.classroom.title}</Link>
      </p>
      <div className="page-head">
        <h1>{assignment.title}</h1>
        {assignment.can_manage && (
          <div className="actions">
            <Link className="button ghost" to={`/assignments/${id}/edit`}>
              {t("common.edit")}
            </Link>
            <button type="button" className="button danger" onClick={remove}>
              {t("common.delete")}
            </button>
          </div>
        )}
      </div>
      <p className="muted">
        <DueDate assignment={assignment} />
      </p>
      <FormErrors messages={errors} />
      {assignment.description && <Markdown>{assignment.description}</Markdown>}

      {progress && (
        <Progress
          done={progress.solved}
          total={progress.total}
          label={t("assignments.solvedOf", { solved: progress.solved, total: progress.total })}
        />
      )}
      {unsolved && (
        <div className="actions">
          <Link className="button" to={`/puzzles/${unsolved.id}?assignment=${assignment.id}`}>
            {t("lessons.solveNext")}
          </Link>
        </div>
      )}
      {progress?.done && (
        <p className="alert success">{t(progress.late ? "assignments.doneLate" : "assignments.doneText")}</p>
      )}

      {assignment.can_manage && (
        <>
          <h2>{t("assignments.results")}</h2>
          <p className="muted">
            {t("assignments.studentsDone", {
              done: assignment.class_progress.done,
              total: assignment.class_progress.students,
            })}
          </p>
          <Results assignment={assignment} />
        </>
      )}

      <div className="card">
        <h2>{t("assignments.puzzles")}</h2>
        <ol className="lesson-list">
          {assignment.tasks.map((task) => (
            <li key={task.id}>
              <Link to={`/puzzles/${task.id}?assignment=${assignment.id}`}>{puzzleTitle(task, t)}</Link>
              <span className="muted small">
                {t("puzzles.ratingLabel")}: {task.difficulty}
              </span>
              {task.result && <ResultBadge cell={task.result} />}
            </li>
          ))}
        </ol>
      </div>
    </article>
  );
}
