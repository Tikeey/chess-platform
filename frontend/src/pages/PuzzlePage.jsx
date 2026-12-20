import { Chess } from "chess.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { timedApi as api } from "../api/client.js";
import { recoverMove } from "../api/recoverMove.js";
import { describeError } from "../api/errors.js";
import { puzzleTitle } from "../utils/format.js";
import { useAuth } from "../auth/AuthContext.jsx";
import ChessBoard from "../components/ChessBoard.jsx";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import NotFoundRecord from "../components/NotFoundRecord.jsx";
import Solution from "../components/Solution.jsx";
import useBoardRoom from "../hooks/useBoardRoom.js";
import useMediaQuery, { COMPACT } from "../hooks/useMediaQuery.js";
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
  const { t, i18n } = useTranslation();
  const boardRef = useBoardRoom(i18n.language);
  const { updateProgress } = useAuth();
  const next = useNextPuzzle({ lesson: lessonId, assignment: assignmentId, after: id });

  const [task, setTask] = useState(null);
  const [attempt, setAttempt] = useState(null); // null until the first move
  const [isRated, setIsRated] = useState(false); // would the next attempt count?
  const [fen, setFen] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const [feedback, setFeedback] = useState(null); // "correct" | "wrong" | null
  const [steps, setSteps] = useState(null); // the solution, when it is shown
  const [busy, setBusy] = useState(false);
  const [interrupted, setInterrupted] = useState(null);
  const [restored, setRestored] = useState(false);
  const [boardVersion, setBoardVersion] = useState(0);
  const [error, setError] = useState(null); // kept raw, translated on render
  const [loadRevision, setLoadRevision] = useState(0); // Retry of the first load
  const timer = useRef(null);
  const resultRef = useRef(null);
  const compact = useMediaQuery(COMPACT);

  const loadTask = useCallback(
    () =>
      api(`/puzzles/${id}/`).then((data) => {
        setTask(data);
        setIsRated(data.is_rated);
        return data;
      }),
    [id],
  );

  // Opening a puzzle is not an attempt: it starts with the first move (see handleMove).
  // An attempt left open earlier continues from where it stopped.
  useEffect(() => {
    let cancelled = false;
    loadTask()
      .then((data) => {
        if (cancelled) return;
        setAttempt(data.attempt);
        setFen(data.attempt?.fen ?? data.position_fen);
      })
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
    };
  }, [loadTask, loadRevision]);

  // On a phone the result is below the board: bring it on screen if it is not.
  const attemptStatus = attempt?.status;
  useEffect(() => {
    if (compact && feedback) resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [compact, feedback, attemptStatus]);

  async function showSolution() {
    setError(null);
    try {
      setSteps((await api(`/puzzles/${id}/solution/`)).steps);
    } catch (err) {
      setError(err);
    }
  }

  const showPosition = useCallback((position, move) => {
    setFen(position);
    setLastMove(move);
  }, []);

  function retry() {
    // Reset the board immediately instead of animating the previous position backwards.
    setBoardVersion((version) => version + 1);
    setIsRated(false);
    setRestored(false);
    setSteps(null);
    setError(null);
    setFeedback(null);
    setLastMove(null);
    setAttempt(null);
    setFen(task.position_fen);
  }

  async function restorePosition(attemptId) {
    setBusy(true);
    setInterrupted({ attemptId });
    setFeedback(null);
    setLastMove(null);
    try {
      const state = await recoverMove(api, id, attemptId);
      setTask(state.task);
      setIsRated(state.task.is_rated);
      setAttempt(state.attempt);
      setFen(state.fen);
      setBoardVersion((version) => version + 1);
      updateProgress(state.progress);
      setError(null);
      setRestored(true);
      setInterrupted(null);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleMove(uci) {
    setRestored(false);
    let current = attempt;
    const before = fen;
    setFen(applyMove(fen, uci));
    setLastMove(uci);
    setBusy(true);
    setError(null);
    try {
      if (!current) {
        // Where the puzzle was opened from tags the attempt with that class (6.4).
        current = await api(`/puzzles/${id}/attempts/`, {
          method: "POST",
          body: { lesson: lessonId, assignment: assignmentId },
        });
        setAttempt(current);
        if (current.onboarding) updateProgress({ onboarding: current.onboarding });
      }
      const data = await api(`/attempts/${current.id}/moves/`, {
        method: "POST",
        body: { uci, expected_ply: attempt?.ply ?? 0 },
      });
      setAttempt(data.attempt);
      updateProgress({ rating: data.rating, level: data.level, onboarding: data.onboarding });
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
      if (data.attempt.status !== "in_progress") {
        setBusy(true);
        try {
          await loadTask();
          setBusy(false);
        } catch {
          await restorePosition(data.attempt.id);
        }
      }
    } catch (err) {
      setFen(before);
      if (!err.status || err.status >= 500 || ["attempt_finished", "position_changed"].includes(err.data?.code)) {
        await restorePosition(current?.id ?? null);
        return;
      }
      setLastMove(null);
      setBusy(false);
      setError(err);
    }
  }

  const described = error ? describeError(error, t) : null;
  const errors = described ? [...described.form, ...(described.fields.uci ?? [])] : [];

  if (!task || !fen) {
    if (error?.status === 404) return <NotFoundRecord kind="puzzle" />;
    const again = () => {
      setError(null);
      setLoadRevision((value) => value + 1);
    };
    return (
      <section>
        <LoadError error={error} onRetry={again} />
        {!error && <p className="muted">{t("common.loading")}</p>}
      </section>
    );
  }

  const status = attempt?.status ?? "in_progress";
  const finished = status !== "in_progress";
  // After a finished attempt, also when the puzzle is opened again later; not in the middle
  // of a new try.
  const canSeeSolution = !busy && !interrupted && task.solution === "available" && (finished || !attempt);
  const rated = attempt ? attempt.is_rated : isRated;
  const unratedLabel = task.source === "teacher" ? t("puzzles.unratedTeacher") : t("puzzles.unrated");
  const color = t(`puzzles.color.${task.player_color}`);

  return (
    <section className="puzzle puzzle-play">
      <div className="puzzle-head">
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
        <h1>{puzzleTitle(task, t)}</h1>
        <p className="muted">
          {t("puzzles.ratingLabel")}: {task.difficulty} ·{" "}
          {onboarding ? t("onboarding.testPuzzle") : rated ? t("puzzles.rated") : unratedLabel}
        </p>
      </div>

      <div className="puzzle-board" aria-busy={busy} ref={boardRef}>
        {!attempt && rated && task.placement_available && (
          <p role="note" className="rated-warning">
            {t("onboarding.ratedWarning")} <Link to="/onboarding">{t("onboarding.takeTest")}</Link>
          </p>
        )}
        <ChessBoard
          key={boardVersion}
          fen={fen}
          orientation={task.player_color}
          onMove={finished || steps ? undefined : handleMove}
          disabled={busy || !!interrupted}
          lastMove={lastMove}
        />
      </div>

      <div className="puzzle-result" ref={resultRef}>
        <div className={`puzzle-status ${status} ${feedback ?? ""}`} aria-live="polite">
          {interrupted && (
            <button type="button" className="button" disabled={busy}
              onClick={() => restorePosition(interrupted.attemptId)}>
              {t(busy ? "common.loading" : "puzzles.syncBoard")}
            </button>
          )}
          {restored && <p>{t("puzzles.synced")}</p>}
          {!interrupted && status === "in_progress" && !steps && (
            <>
              <strong>{feedback === "correct" ? t("puzzles.correct") : t("puzzles.yourTurn", { color })}</strong>
              <p>{feedback === "correct" ? t("puzzles.keepGoing") : t("puzzles.findBest")}</p>
            </>
          )}
          {steps && <Solution startFen={task.position_fen} steps={steps} onShow={showPosition} />}
          {status === "solved" && !steps && <strong>{t("puzzles.solved")}</strong>}
          {status === "failed" && !steps && (
            <>
              <strong>{t("puzzles.failed")}</strong>
              {!onboarding && <p>{t("puzzles.failedText")}</p>}
              {task.solution === "in_assignment" && <p>{t("puzzles.solutionLater")}</p>}
            </>
          )}
          {finished && !steps && attempt.rating_delta !== null && (
            <p>
              {t("puzzles.ratingChange")}:{" "}
              <span className={attempt.rating_delta >= 0 ? "delta-up" : "delta-down"}>
                {attempt.rating_delta >= 0 ? "+" : ""}
                {attempt.rating_delta}
              </span>
            </p>
          )}
          {finished && !steps && attempt.rating_delta === null && (
            <p>{onboarding ? t("onboarding.countsForStart") : t("puzzles.retryNotRated")}</p>
          )}
        </div>

        <FormErrors messages={[...errors, ...next.errors]} />
        {/* A tab opened before the test was started: say where to finish it. */}
        {error?.data?.code === "onboarding_in_progress" && (
          <p>
            <Link className="button" to="/onboarding">
              {t("home.continueTest")}
            </Link>
          </p>
        )}
        {next.message && <p className="muted">{t(next.message)}</p>}

        {finished && onboarding && (
          <div className="actions">
            <Link className="button" to="/onboarding">
              {t("onboarding.continue")}
            </Link>
          </div>
        )}
        {!onboarding && !busy && !interrupted && (finished || steps || canSeeSolution) && (
          <div className="actions">
            {(finished || steps) && (
              <>
                <button type="button" className="button" onClick={next.goNext} disabled={next.busy}>
                  {t("puzzles.next")}
                </button>
                <button type="button" className="button ghost" onClick={retry}>
                  {t("puzzles.retry")}
                </button>
              </>
            )}
            {canSeeSolution && !steps && (
              <button type="button" className="button ghost" onClick={showSolution}>
                {t("puzzles.showSolution")}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="puzzle-extra">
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
      </div>
    </section>
  );
}
