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
import "../puzzles.css";

const REPLY_DELAY_MS = 450;

function applyMove(fen, uci) {
  const game = new Chess(fen);
  game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return game.fen();
}

// What the placement test says about this puzzle (6.1). `mine` answers for the attempt the
// student has on it now, or for the one the next move would start. A test attempt is the one
// the test is still waiting for; a later retry of the same puzzle leaves its result finished.
async function readTest(puzzleId, attempt) {
  const { test } = await api("/onboarding/");
  const running = test?.status === "in_progress";
  const item = running && test.tasks.find((entry) => String(entry.id) === String(puzzleId));
  const mine = Boolean(item) && (attempt ? item.result === "in_progress" : !item.result || item.result === "in_progress");
  return { exists: Boolean(test), running, mine };
}

// One puzzle: the student plays, the server checks every move and answers with
// the opponent's reply. The page is keyed by id in App.jsx, so state resets per puzzle.
export default function PuzzlePage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const lessonId = searchParams.get("lesson"); // opened from a lesson: link back to it
  const assignmentId = searchParams.get("assignment"); // or from an assignment
  // Where the student came from. It never decides how the attempt is scored (see isTest).
  const fromTest = searchParams.has("onboarding");
  const { t, i18n } = useTranslation();
  const boardRef = useBoardRoom(i18n.language);
  const { user, updateProgress } = useAuth();
  const progress = useRef(user.onboarding);
  progress.current = user.onboarding;
  const next = useNextPuzzle({ lesson: lessonId, assignment: assignmentId, after: id });

  const [task, setTask] = useState(null);
  const [attempt, setAttempt] = useState(null); // null until the first move
  const [isRated, setIsRated] = useState(false); // would the next attempt count?
  const [fen, setFen] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const [feedback, setFeedback] = useState(null); // "correct" | "wrong" | null
  const [checking, setChecking] = useState(false); // a move is sent and not yet judged
  // Whether the attempt on the board belongs to the placement test; null while it is unknown.
  const [isTest, setIsTest] = useState(false);
  const [test, setTest] = useState({ exists: false, running: false }); // the last read
  const knownMode = useRef(null); // { id, isTest } of the attempt the mode was read for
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

  // A test can only be running while the status is pending or skipped, so ordinary puzzles
  // cost no extra request.
  const mayBeRunning = (status) => ["pending", "skipped"].includes(status);

  // The mode of the attempt the server has just started or restored. Teacher puzzles and
  // rated attempts are never a test; a page that believes it is one is always checked,
  // because the puzzle may have been finished in another tab.
  async function readMode(data, current, status) {
    if (current && knownMode.current?.id === current.id) return knownMode.current.isTest;
    if (data.source === "teacher" || current?.is_rated) return false;
    // A finished attempt that was never identified: the test result cannot tell it apart.
    if (current && current.status !== "in_progress") return null;
    if (isTest === false && !mayBeRunning(status)) return false;
    setIsTest(null);
    const state = await readTest(id, current);
    setTest(state);
    return state.mine;
  }

  function applyMode(current, mode) {
    setIsTest(mode);
    if (current && mode !== null) knownMode.current = { id: current.id, isTest: mode };
  }

  // Opening a puzzle is not an attempt: it starts with the first move (see handleMove).
  // An attempt left open earlier continues from where it stopped.
  useEffect(() => {
    let cancelled = false;
    // Nothing is shown until the mode is known: a move must not be made under a wrong label.
    api(`/puzzles/${id}/`)
      .then(async (data) => {
        const lichess = data.source !== "teacher";
        const needsMode =
          lichess && !data.attempt?.is_rated && !data.placement_available && mayBeRunning(progress.current);
        // A test link also needs to know whether there is a test to go back to.
        const needsLink = lichess && fromTest && !data.placement_available && !needsMode;
        let state = { exists: false, running: false, mine: false };
        if (needsMode) state = await readTest(id, data.attempt);
        else if (needsLink) state = await readTest(id, data.attempt).catch(() => state);
        if (cancelled) return;
        setTest(state);
        applyMode(data.attempt, needsMode && state.mine);
        setTask(data);
        setIsRated(data.is_rated);
        setAttempt(data.attempt);
        setFen(data.attempt?.fen ?? data.position_fen);
      })
      .catch((err) => !cancelled && setError(err));
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
    };
  }, [id, loadRevision]);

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
    setIsTest(false);
    knownMode.current = null;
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
    setChecking(false);
    setBusy(true);
    setInterrupted({ attemptId });
    setFeedback(null);
    setLastMove(null);
    try {
      const state = await recoverMove(api, id, attemptId);
      applyMode(state.attempt, await readMode(state.task, state.attempt, state.progress.onboarding));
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
    // The verdict on the previous move says nothing about this one.
    setFeedback(null);
    setChecking(true);
    try {
      if (!current) {
        // Where the puzzle was opened from tags the attempt with that class (6.4).
        current = await api(`/puzzles/${id}/attempts/`, {
          method: "POST",
          body: { lesson: lessonId, assignment: assignmentId },
        });
        setAttempt(current);
        if (current.onboarding) updateProgress({ onboarding: current.onboarding });
        // Another tab may have started the test, or finished this puzzle, since the page
        // was opened: read the mode of the attempt the server actually gave.
        applyMode(current, await readMode(task, current, progress.current));
      }
      const data = await api(`/attempts/${current.id}/moves/`, {
        method: "POST",
        body: { uci, expected_ply: attempt?.ply ?? 0 },
      });
      setAttempt(data.attempt);
      setChecking(false);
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
      setChecking(false);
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
  // The move was right and the opponent's reply is not on the board yet.
  const waiting = busy && feedback === "correct" && status === "in_progress";

  return (
    <section className="puzzle puzzle-play">
      <div className="puzzle-head">
        <p className="muted">
          {lessonId ? (
            <Link to={`/lessons/${lessonId}`}>← {t("lessons.backToLesson")}</Link>
          ) : assignmentId ? (
            <Link to={`/assignments/${assignmentId}`}>← {t("assignments.backToAssignment")}</Link>
          ) : isTest || (fromTest && test.exists) ? (
            <Link to="/onboarding">← {t("onboarding.backToTest")}</Link>
          ) : (
            <Link to="/puzzles">← {t("puzzles.backToList")}</Link>
          )}
        </p>
        <h1>{puzzleTitle(task, t)}</h1>
        <p className="puzzle-facts">
          <span className="puzzle-fact">
            {t("puzzles.ratingLabel")}: {task.difficulty}
          </span>
          {isTest !== null && (
            <span className={`puzzle-fact ${isTest ? "is-test" : rated ? "is-rated" : "is-unrated"}`}>
              {isTest ? t("onboarding.testPuzzle") : rated ? t("puzzles.rated") : unratedLabel}
            </span>
          )}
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
        <div
          className={`puzzle-status ${status} ${feedback ?? ""}${interrupted ? " interrupted" : ""}${steps ? " playback" : ""}`}
          aria-live="polite"
        >
          {interrupted && !busy && <p>{t("puzzles.interrupted")}</p>}
          {interrupted && (
            <button type="button" className="button" disabled={busy}
              onClick={() => restorePosition(interrupted.attemptId)}>
              {t(busy ? "common.loading" : "puzzles.syncBoard")}
            </button>
          )}
          {restored && <p>{t("puzzles.synced")}</p>}
          {checking && <strong>{t("puzzles.checking")}</strong>}
          {!checking && !interrupted && status === "in_progress" && !steps && (
            <>
              <strong>
                {feedback !== "correct" && <span className={`side-mark ${task.player_color}`} aria-hidden="true" />}
                {feedback === "correct" ? t("puzzles.correct") : t("puzzles.yourTurn", { color })}
              </strong>
              <p>
                {waiting ? t("puzzles.waiting") : feedback === "correct" ? t("puzzles.keepGoing") : t("puzzles.findBest")}
              </p>
            </>
          )}
          {steps && <Solution startFen={task.position_fen} steps={steps} onShow={showPosition} />}
          {status === "solved" && !steps && <strong>{t("puzzles.solved")}</strong>}
          {status === "failed" && !steps && (
            <>
              <strong>{t("puzzles.failed")}</strong>
              {!isTest && <p>{t("puzzles.failedText")}</p>}
              {task.solution === "in_assignment" && <p>{t("puzzles.solutionLater")}</p>}
            </>
          )}
          {finished && !steps && attempt.rating_delta !== null && (
            <p className="puzzle-delta">
              {t("puzzles.ratingChange")}:{" "}
              <span className={attempt.rating_delta >= 0 ? "delta-up" : "delta-down"}>
                {attempt.rating_delta >= 0 ? "+" : ""}
                {attempt.rating_delta}
              </span>
            </p>
          )}
          {finished && !steps && attempt.rating_delta === null && isTest !== null && (
            <p>{isTest ? t("onboarding.countsForStart") : t("puzzles.retryNotRated")}</p>
          )}
        </div>

        {/* A rated puzzle outside the running test: the server will refuse the move. */}
        {test.running && isTest === false && !attempt && rated && !error && (
          <p role="note">
            {t("errors.onboarding_in_progress")} <Link to="/onboarding">{t("home.continueTest")}</Link>
          </p>
        )}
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

        {finished && isTest && (
          <div className="actions">
            <Link className="button" to="/onboarding">
              {t("onboarding.continue")}
            </Link>
          </div>
        )}
        {!isTest && !busy && !interrupted && (finished || steps || canSeeSolution) && (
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
