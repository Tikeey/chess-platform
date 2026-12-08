import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import FormErrors from "./FormErrors.jsx";

const MAX_TASKS = 20;

// Search puzzles by title or theme and build an ordered list (lessons and assignments).
export default function PuzzlePicker({ selected, onChange, label }) {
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
      <label htmlFor="puzzle-search">{label ?? t("lessonForm.puzzles")}</label>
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
