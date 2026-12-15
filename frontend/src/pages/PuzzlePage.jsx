import { Chess } from "chess.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import ChessBoard from "../components/ChessBoard.jsx";
import FormErrors from "../components/FormErrors.jsx";
import useNextPuzzle from "../hooks/useNextPuzzle.js";

const REPLY_DELAY_MS = 450;

function applyMove(fen, uci) {
  const game = new Chess(fen);
  game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return game.fen();
}

// One puzzle: the student plays, the server checks every move and answers with
// the opponent's reply. The page is keyed by id in App.jsx, so state resets per puzzle.
export default function PuzzlePage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const lessonId = searchParams.get("lesson"); // opened from a lesson: link back to it
  const assignmentId = searchParams.get("assignment"); // or from an assignment
  const onboarding = searchParams.has("onboarding"); // a placement test puzzle (6.1)
  const { t } = useTranslation();
  const { setRating } = useAuth();
  const next = useNextPuzzle();

  const [task, setTask] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [fen, setFen] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const [feedback, setFeedback] = useState(null); // "correct" | "wrong" | null
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null); // kept raw, translated on render
  const timer = useRef(null);

  const loadTask = useCallback(() => api(`/puzzles/${id}/`).then(setTask), [id]);

  const start = useCallback(async () => {
    setError(null);
    setFeedback(null);
    setLastMove(null);
    try {
      // Where the puzzle was opened from tags the attempt with that class (6.4).
      const data = await api(`/puzzles/${id}/attempts/`, {
        method: "POST",
        body: { lesson: lessonId, assignment: assignmentId },
      });
      setAttempt(data);
      setFen(data.fen);
    } catch (err) {
      setError(err);
    }
  }, [id, lessonId, assignmentId]);

  useEffect(() => {
    loadTask()
      .then(start)
      .catch(setError);
    return () => clearTimeout(timer.current);
  }, [loadTask, start]);

  async function handleMove(uci) {
    const before = fen;
    setFen(applyMove(fen, uci));
    setLastMove(uci);
    setBusy(true);
    setError(null);
    try {
      const data = await api(`/attempts/${attempt.id}/moves/`, {
        method: "POST",
        body: { uci },
      });
      setAttempt(data.attempt);
      setRating(data.rating);
      setFeedback(data.correct ? "correct" : "wrong");
      if (data.reply) {
        timer.current = setTimeout(() => {
          setFen(data.attempt.fen);
          setLastMove(data.reply);
          setBusy(false);
        }, REPLY_DELAY_MS);
      } else {
        setBusy(false);
      }
      if (data.attempt.status !== "in_progress") loadTask();
    } catch (err) {
      setFen(before);
      setLastMove(null);
      setBusy(false);
      setError(err);
    }
  }

  const described = error ? describeError(error, t) : null;
  const errors = described ? [...described.form, ...(described.fields.uci ?? [])] : [];

  if (!task || !attempt) {
    return (
      <section>
        <FormErrors messages={errors} />
        {errors.length === 0 && <p className="muted">{t("common.loading")}</p>}
      </section>
    );
  }

  const finished = attempt.status !== "in_progress";
  const color = t(`puzzles.color.${task.player_color}`);

  return (
    <section className="puzzle">
      <div className="puzzle-board">
        <ChessBoard
          fen={fen}
          orientation={task.player_color}
          onMove={finished ? undefined : handleMove}
          disabled={busy}
          lastMove={lastMove}
        />
      </div>

      <aside className="puzzle-side">
        <p className="muted">
          {onboarding ? (
            <Link to="/onboarding">← {t("onboarding.backToTest")}</Link>
          ) : lessonId ? (
            <Link to={`/lessons/${lessonId}`}>← {t("lessons.backToLesson")}</Link>
          ) : assignmentId ? (
            <Link to={`/assignments/${assignmentId}`}>← {t("assignments.backToAssignment")}</Link>
          ) : (
            <Link to="/puzzles">← {t("puzzles.backToList")}</Link>
          )}
        </p>
        <h1>{task.title}</h1>
        <p className="muted">
          {t("puzzles.ratingLabel")}: {task.difficulty} ·{" "}
          {onboarding ? t("onboarding.testPuzzle") : attempt.is_rated ? t("puzzles.rated") : t("puzzles.unrated")}
        </p>

        <div className={`puzzle-status ${attempt.status} ${feedback ?? ""}`} aria-live="polite">
          {attempt.status === "in_progress" && (
            <>
              <strong>{feedback === "correct" ? t("puzzles.correct") : t("puzzles.yourTurn", { color })}</strong>
              <p>{feedback === "correct" ? t("puzzles.keepGoing") : t("puzzles.findBest")}</p>
            </>
          )}
          {attempt.status === "solved" && <strong>{t("puzzles.solved")}</strong>}
          {attempt.status === "failed" && (
            <>
              <strong>{t("puzzles.failed")}</strong>
              <p>{t("puzzles.failedText")}</p>
            </>
          )}
          {finished && attempt.rating_delta !== null && (
            <p>
              {t("puzzles.ratingChange")}:{" "}
              <span className={attempt.rating_delta >= 0 ? "delta-up" : "delta-down"}>
                {attempt.rating_delta >= 0 ? "+" : ""}
                {attempt.rating_delta}
              </span>
            </p>
          )}
          {finished && attempt.rating_delta === null && (
            <p>{onboarding ? t("onboarding.countsForStart") : t("puzzles.retryNotRated")}</p>
          )}
        </div>

        <FormErrors messages={[...errors, ...next.errors]} />
        {next.none && <p className="muted">{t("puzzles.allTried")}</p>}

        {finished && onboarding && (
          <div className="actions">
            <Link className="button" to="/onboarding">
              {t("onboarding.continue")}
            </Link>
          </div>
        )}
        {finished && !onboarding && (
          <div className="actions">
            <button type="button" className="button" onClick={next.goNext} disabled={next.busy}>
              {t("puzzles.next")}
            </button>
            <button type="button" className="button ghost" onClick={start}>
              {t("puzzles.retry")}
            </button>
          </div>
        )}

        {finished && task.themes.length > 0 && (
          <p className="themes">
            {task.themes.map((theme) => (
              <span key={theme} className="badge">
                {t(`themes.${theme}`, { defaultValue: theme })}
              </span>
            ))}
          </p>
        )}
        {finished && task.source_url && (
          <p className="muted small">
            <a href={task.source_url} target="_blank" rel="noreferrer">
              {t("puzzles.source")}
            </a>
          </p>
        )}
      </aside>
    </section>
  );
}
