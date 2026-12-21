import { Chess } from "chess.js";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import ChessBoard from "../components/ChessBoard.jsx";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import FormField from "../components/FormField.jsx";
import "../puzzles.css";

const EMPTY = { title: "", difficulty: "1200", position_fen: "", solution: "", themes: "" };

// Teacher form (CLAUDE.md 6.3): paste a FEN and the solution moves, see a live preview.
// The server checks the FEN and every move before saving.
// With an :id it is the edit form, for the admin (/admin/puzzles/:id) or for the author
// (/puzzles/mine/:id). Once a puzzle has attempts, its position and solution are locked.
export default function PuzzleCreatePage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const fromAdmin = useLocation().pathname.startsWith("/admin");
  const listPath = fromAdmin ? "/admin/puzzles" : "/puzzles/mine"; // the same path in the API
  const navigate = useNavigate();
  const [form, setForm] = useState(id ? null : EMPTY);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [revision, setRevision] = useState(0); // a repeat of a failed load
  const retry = () => setRevision((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError(null);
    if (!id) return;
    api(`${listPath}/${id}/`, { signal })
      .then((task) => {
        setForm({
          title: task.title,
          difficulty: String(task.difficulty),
          position_fen: task.position_fen,
          solution: task.solution.join(" "),
          themes: task.themes.join(" "),
        });
        setLocked(task.attempts_count > 0);
      })
      .catch((err) => { if (!signal.aborted) setError(err); });
    return () => controller.abort();
  }, [id, listPath, revision]);

  const preview = useMemo(() => {
    try {
      const game = new Chess(form?.position_fen.trim());
      return { fen: game.fen(), color: game.turn() === "w" ? "white" : "black" };
    } catch {
      return null;
    }
  }, [form?.position_fen]);

  const update = (name) => (event) => setForm({ ...form, [name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const body = { ...form, difficulty: Number(form.difficulty) };
      if (locked) {
        delete body.position_fen;
        delete body.solution;
      }
      const task = await api(id ? `${listPath}/${id}/` : "/puzzles/", {
        method: id ? "PATCH" : "POST",
        body,
      });
      navigate(id ? listPath : `/puzzles/${task.id}`);
    } catch (err) {
      setError(err);
      setSubmitting(false);
    }
  }

  const { form: formErrors, fields } = error ? describeError(error, t) : { form: [], fields: {} };
  if (!form) return error ? <LoadError error={error} onRetry={retry} /> : <p className="muted">{t("common.loading")}</p>;

  return (
    <section className="puzzle-editor">
      {id && (
        <p>
          <Link to={listPath}>← {t(fromAdmin ? "admin.nav.puzzles" : "puzzles.mine")}</Link>
        </p>
      )}
      <h1>{id ? t("admin.puzzles.editTitle") : t("puzzleForm.title")}</h1>
      {locked && <p className="notice">{t("admin.puzzles.locked")}</p>}
      <div className="puzzle">
        <form className="form puzzle-side" onSubmit={handleSubmit} noValidate>
          <FormErrors messages={formErrors} />
          <FormField
            id="title"
            label={t("puzzleForm.name")}
            value={form.title}
            onChange={update("title")}
            maxLength={200}
            errors={fields.title}
            required
          />
          <FormField
            id="position_fen"
            label={t("puzzleForm.fen")}
            hint={t("puzzleForm.fenHint")}
            value={form.position_fen}
            onChange={update("position_fen")}
            errors={fields.position_fen}
            spellCheck={false}
            disabled={locked}
            required
          />
          <FormField
            id="solution"
            label={t("puzzleForm.solution")}
            hint={t("puzzleForm.solutionHint")}
            value={form.solution}
            onChange={update("solution")}
            errors={fields.solution}
            spellCheck={false}
            disabled={locked}
            required
          />
          <FormField
            id="difficulty"
            type="number"
            min={400}
            max={3000}
            step={50}
            label={t("puzzleForm.difficulty")}
            hint={t("puzzleForm.difficultyHint")}
            value={form.difficulty}
            onChange={update("difficulty")}
            errors={fields.difficulty}
            required
          />
          <FormField
            id="themes"
            label={t("puzzleForm.themes")}
            hint={t("puzzleForm.themesHint")}
            value={form.themes}
            onChange={update("themes")}
            errors={fields.themes}
            spellCheck={false}
          />
          <button className="button" type="submit" disabled={submitting}>
            {submitting ? t("common.sending") : id ? t("common.save") : t("puzzleForm.submit")}
          </button>
        </form>

        <div className="puzzle-board">
          <h2>{t("puzzleForm.preview")}</h2>
          {preview ? (
            <>
              <ChessBoard fen={preview.fen} orientation={preview.color} />
              <p className="muted">{t("puzzles.yourTurn", { color: t(`puzzles.color.${preview.color}`) })}</p>
            </>
          ) : (
            <p className="board-placeholder muted">
              {form.position_fen.trim() ? t("puzzleForm.badFen") : t("puzzleForm.noFen")}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
