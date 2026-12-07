import { Chess } from "chess.js";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import ChessBoard from "../components/ChessBoard.jsx";
import FormErrors from "../components/FormErrors.jsx";
import FormField from "../components/FormField.jsx";

const EMPTY = { title: "", difficulty: "1200", position_fen: "", solution: "", themes: "" };

// Teacher form (CLAUDE.md 6.3): paste a FEN and the solution moves, see a live preview.
// The server checks the FEN and every move before saving.
export default function PuzzleCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const preview = useMemo(() => {
    try {
      const game = new Chess(form.position_fen.trim());
      return { fen: game.fen(), color: game.turn() === "w" ? "white" : "black" };
    } catch {
      return null;
    }
  }, [form.position_fen]);

  const update = (name) => (event) => setForm({ ...form, [name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const task = await api("/puzzles/", {
        method: "POST",
        body: { ...form, difficulty: Number(form.difficulty) },
      });
      navigate(`/puzzles/${task.id}`);
    } catch (err) {
      setError(err);
      setSubmitting(false);
    }
  }

  const { form: formErrors, fields } = error ? describeError(error, t) : { form: [], fields: {} };

  return (
    <section>
      <h1>{t("puzzleForm.title")}</h1>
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
            {submitting ? t("common.sending") : t("puzzleForm.submit")}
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
