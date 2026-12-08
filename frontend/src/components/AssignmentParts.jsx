import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { formatDateTime } from "../utils/format.js";

export function DueDate({ assignment }) {
  const { t, i18n } = useTranslation();
  const done = assignment.my_progress?.done;
  return (
    <span className="due">
      {t("assignments.due", { date: formatDateTime(assignment.due_at, i18n.language) })}
      {assignment.overdue && !done && (
        <>
          {" "}
          <span className="badge result-failed">{t("assignments.overdue")}</span>
        </>
      )}
    </span>
  );
}

// One student's result for one puzzle (see apps/assignments/services.py `results`).
export function ResultBadge({ cell, compact = false }) {
  const { t } = useTranslation();
  const text = (key) => t(`assignments.result.${key}`);
  if (cell.status === "not_started") {
    return <span className="muted">{compact ? "—" : text("not_started")}</span>;
  }
  const label = cell.status === "solved" && !cell.first_try ? "solved_retry" : cell.status;
  const symbol = { solved: "✓", solved_retry: "✓", failed: "✗", in_progress: "…" }[label];
  return (
    <span className="result-cell" title={compact ? text(label) + (cell.late ? ` · ${text("late")}` : "") : undefined}>
      <span className={`badge result-${cell.status}${label === "solved_retry" ? " retry" : ""}`}>
        {compact ? symbol : text(label)}
      </span>
      {cell.late && <span className="badge result-in_progress">{compact ? "!" : text("late")}</span>}
    </span>
  );
}

export function Progress({ done, total, label }) {
  if (!total) return null;
  return (
    <div className="progress" aria-label={label}>
      <div className="progress-bar">
        <span style={{ width: `${(100 * done) / total}%` }} />
      </div>
      <span className="muted small">{label}</span>
    </div>
  );
}

function progressText(assignment, t) {
  if (assignment.my_progress) {
    const { solved, total, done, late } = assignment.my_progress;
    if (done) return t(late ? "assignments.doneLate" : "assignments.done");
    return t("assignments.solvedOf", { solved, total });
  }
  const { done, students } = assignment.class_progress;
  return t("assignments.studentsDone", { done, total: students });
}

// Assignments as a list; `showClass` adds the class name (the "my assignments" page).
export function AssignmentList({ assignments, showClass = false }) {
  const { t } = useTranslation();
  return (
    <ul className="assignment-list">
      {assignments.map((assignment) => (
        <li key={assignment.id} className={assignment.my_progress?.done ? "is-done" : ""}>
          <div>
            <Link to={`/assignments/${assignment.id}`}>{assignment.title}</Link>
            {showClass && <span className="muted small"> · {assignment.classroom.title}</span>}
          </div>
          <div className="muted small">
            <DueDate assignment={assignment} /> · {t("lessons.puzzlesCount", { count: assignment.tasks_count })} ·{" "}
            {progressText(assignment, t)}
          </div>
        </li>
      ))}
    </ul>
  );
}
