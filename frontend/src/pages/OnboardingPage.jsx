import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";
import LoadError from "../components/LoadError.jsx";
import useLoad from "../hooks/useLoad.js";

const EXPERIENCE = ["new", "rules", "regular", "club"];
const GOALS = ["basics", "tactics", "endgame", "tournaments"];

// One answer (radio) or several (checkboxes); `value` is then a list.
function Choice({ name, group = name, options, value, onChange, legend, multiple = false }) {
  const { t } = useTranslation();
  const chosen = (option) => (multiple ? value.includes(option) : value === option);
  const pick = (option) =>
    onChange(!multiple ? option : chosen(option) ? value.filter((v) => v !== option) : [...value, option]);
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      {options.map((option) => (
        <label key={option} className={chosen(option) ? "selected" : ""}>
          <input type={multiple ? "checkbox" : "radio"} name={name} value={option} checked={chosen(option)} onChange={() => pick(option)} />
          {t(`onboarding.${group}.${option}`)}
        </label>
      ))}
    </fieldset>
  );
}

function Questionnaire({ state, onState }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [answers, setAnswers] = useState({ experience: "", goals: [] });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function send(path, body) {
    setBusy(true);
    setError(null);
    try {
      const next = await api(path, { method: "POST", body });
      if (!active.current) return;
      onState(next);
      if (next.status === "skipped" && !next.test) navigate("/", { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const { form, fields } = error ? describeError(error, t) : { form: [], fields: {} };
  const ready = answers.experience && answers.goals.length > 0;

  return (
    <form
      className="form onboarding-form"
      onSubmit={(event) => {
        event.preventDefault();
        send("/onboarding/", answers);
      }}
    >
      <p className="lead">{t("onboarding.intro")}</p>
      <FormErrors messages={[...form, ...(fields.experience ?? []), ...(fields.goals ?? [])]} />
      <Choice
        name="experience"
        legend={t("onboarding.experienceQuestion")}
        options={EXPERIENCE}
        value={answers.experience}
        onChange={(experience) => setAnswers({ ...answers, experience })}
      />
      <Choice
        multiple
        name="goals"
        group="goal"
        legend={t("onboarding.goalQuestion")}
        options={GOALS}
        value={answers.goals}
        onChange={(goals) => setAnswers({ ...answers, goals })}
      />
      <p className="onboarding-rules">{t("onboarding.rules")}</p>
      <div className="actions">
        <button className="button" type="submit" disabled={!ready || busy}>
          {t("onboarding.start")}
        </button>
        {state.status === "pending" && (
          <button type="button" className="button ghost" disabled={busy} onClick={() => send("/onboarding/skip/")}>
            {t("onboarding.skip")}
          </button>
        )}
      </div>
    </form>
  );
}

// Where the student is: the questions, the three puzzles, the result.
function Stages({ current }) {
  const { t } = useTranslation();
  return (
    <ol className="stages" aria-label={t("onboarding.stepsLabel")}>
      {["stepQuestions", "stepPuzzles", "stepResult"].map((key, index) => (
        <li
          key={key}
          className={index < current ? "done" : index === current ? "current" : ""}
          aria-current={index === current ? "step" : undefined}
        >
          <span className="step-mark" aria-hidden="true">
            {index < current ? "✓" : index + 1}
          </span>
          {t(`onboarding.${key}`)}
          {index < current && <span className="visually-hidden"> — {t("onboarding.stepDone")}</span>}
        </li>
      ))}
    </ol>
  );
}

const finished = (task) => task.result === "solved" || task.result === "failed";

// The three puzzles, one per difficulty band (easiest first), solved in any order.
const BANDS = ["easy", "medium", "hard"];

function TestSteps({ test }) {
  const { t } = useTranslation();
  return (
    <>
      <p className="lead">{t("onboarding.testIntro")}</p>
      <p className="onboarding-progress">
        {t("onboarding.progress", { done: test.tasks.filter(finished).length })}
      </p>
      <ol className="onboarding-steps">
        {test.tasks.map((task, index) => {
          const started = task.result === "in_progress";
          return (
            <li key={task.id} className={finished(task) ? "done" : started ? "current" : "upcoming"}>
              <span className="step-mark" aria-hidden="true">
                {index + 1}
              </span>
              <span className="step-name">
                <strong id={`placement-${task.id}`}>{t("onboarding.puzzleN", { n: index + 1 })}</strong>
                <span className="muted small">
                  {t(`onboarding.band.${BANDS[index]}`)} · {t("puzzles.ratingLabel")}: {task.difficulty}
                </span>
              </span>
              <span className={`badge result-${task.result ?? "new"}`}>
                {t(finished(task) || started ? `puzzles.result_${task.result}` : "onboarding.notStarted")}
              </span>
              {!finished(task) && (
                <Link className="button" to={`/puzzles/${task.id}?onboarding=1`} aria-describedby={`placement-${task.id}`}>
                  {started ? t("onboarding.resume") : t("onboarding.solve")}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

function Result({ state }) {
  const { t } = useTranslation();
  const test = state.test;
  return (
    <>
      {test && (
        <div className="onboarding-result">
          <p className="big-number">{test.initial_rating}</p>
          <p className="result-level">
            {t("onboarding.resultLevel")}: <strong>{t(`levels.${test.level}`)}</strong>
          </p>
          <p>{t("onboarding.resultMistakes", { count: test.mistakes })}</p>
        </div>
      )}
      <div className="actions">
        <Link className="button" to="/puzzles">
          {t("home.solvePuzzles")}
        </Link>
        <Link className="button ghost" to="/">
          {t("nav.home")}
        </Link>
      </div>
      {state.recommended.length > 0 && (
        <>
          <h2>{t("onboarding.recommended")}</h2>
          <ul className="onboarding-courses">
            {state.recommended.map((course) => (
              <li key={course.id}>
                <Link to={`/classes/${course.id}`}>{course.title}</Link>
                {course.level && <span className="muted small">{t(`levels.${course.level}`)}</span>}
                {course.description && <p className="muted small">{course.description}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

// Placement test after registration (CLAUDE.md 6.1): questionnaire → 3 puzzles → result.
export default function OnboardingPage() {
  const { t } = useTranslation();
  const { updatePlacement } = useAuth();
  const load = useLoad(async (isCurrent) => {
    const data = await api("/onboarding/");
    if (isCurrent()) updatePlacement(data.user);
    return data;
  }, "onboarding", { poll: false });
  const state = load.data;

  function apply(data) {
    load.setData(data);
    updatePlacement(data.user);
  }

  if (!state) {
    return (
      <section>
        <LoadError error={load.error} onRetry={load.reload} />
        {!load.error && <p className="muted">{t("common.loading")}</p>}
      </section>
    );
  }

  const test = state.test;
  let body;
  let stage = null; // unknown: the test is not on offer
  if (test?.status === "in_progress") [stage, body] = [1, <TestSteps test={test} />];
  else if (test?.status === "completed") [stage, body] = [2, <Result state={state} />];
  else if (state.can_start) [stage, body] = [0, <Questionnaire state={state} onState={apply} />];
  else
    body = (
      <>
        <p className="lead">{t("onboarding.unavailable")}</p>
        <Result state={state} />
      </>
    );

  return (
    <section className="onboarding">
      <h1>{test?.status === "completed" ? t("onboarding.resultTitle") : t("onboarding.title")}</h1>
      {stage !== null && <Stages current={stage} />}
      {body}
    </section>
  );
}
