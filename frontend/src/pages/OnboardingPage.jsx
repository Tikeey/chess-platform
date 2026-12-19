import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";
import { useAuth } from "../auth/AuthContext.jsx";
import FormErrors from "../components/FormErrors.jsx";

const EXPERIENCE = ["new", "rules", "regular", "club"];
const GOALS = ["basics", "tactics", "endgame", "tournaments"];

function Choice({ name, options, value, onChange, legend }) {
  const { t } = useTranslation();
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      {options.map((option) => (
        <label key={option} className={value === option ? "selected" : ""}>
          <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} />
          {t(`onboarding.${name}.${option}`)}
        </label>
      ))}
    </fieldset>
  );
}

function Questionnaire({ state, onState }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [answers, setAnswers] = useState({ experience: "", goal: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function send(path, body) {
    setBusy(true);
    setError(null);
    try {
      const next = await api(path, { method: "POST", body });
      onState(next);
      if (next.status === "skipped" && !next.test) navigate("/", { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const { form, fields } = error ? describeError(error, t) : { form: [], fields: {} };
  const ready = answers.experience && answers.goal;

  return (
    <form
      className="form onboarding-form"
      onSubmit={(event) => {
        event.preventDefault();
        send("/onboarding/", answers);
      }}
    >
      <p className="lead">{t("onboarding.intro")}</p>
      <FormErrors messages={[...form, ...(fields.experience ?? []), ...(fields.goal ?? [])]} />
      <Choice
        name="experience"
        legend={t("onboarding.experienceQuestion")}
        options={EXPERIENCE}
        value={answers.experience}
        onChange={(experience) => setAnswers({ ...answers, experience })}
      />
      <Choice
        name="goal"
        legend={t("onboarding.goalQuestion")}
        options={GOALS}
        value={answers.goal}
        onChange={(goal) => setAnswers({ ...answers, goal })}
      />
      <p className="muted">{t("onboarding.rules")}</p>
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

function TestSteps({ test }) {
  const { t } = useTranslation();
  const current = test.tasks.findIndex((task) => task.result === null || task.result === "in_progress");
  return (
    <>
      <p className="lead">{t("onboarding.testIntro")}</p>
      <ol className="onboarding-steps">
        {test.tasks.map((task, index) => (
          <li key={task.id} className={index === current ? "current" : ""}>
            <span>{t("onboarding.puzzleN", { n: index + 1 })}</span>
            <span className="muted small">
              {t("puzzles.ratingLabel")}: {task.difficulty}
            </span>
            {task.result === "solved" && <span className="badge result-solved">{t("puzzles.result_solved")}</span>}
            {task.result === "failed" && <span className="badge result-failed">{t("puzzles.result_failed")}</span>}
            {index === current && (
              <Link className="button small" to={`/puzzles/${task.id}?onboarding=1`}>
                {task.result === "in_progress" ? t("onboarding.resume") : t("onboarding.solve")}
              </Link>
            )}
          </li>
        ))}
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
        <div className="card onboarding-result">
          <p className="muted">{t("onboarding.resultMistakes", { count: test.mistakes })}</p>
          <p className="big-number">{test.initial_rating}</p>
          <p>
            {t("onboarding.resultLevel")}: <strong>{t(`levels.${test.level}`)}</strong>
          </p>
        </div>
      )}
      {state.recommended.length > 0 && (
        <>
          <h2>{t("onboarding.recommended")}</h2>
          <ul className="assignment-list">
            {state.recommended.map((course) => (
              <li key={course.id}>
                <Link to={`/classes/${course.id}`}>{course.title}</Link>
                {course.level && <span className="muted small"> · {t(`levels.${course.level}`)}</span>}
                {course.description && <div className="muted small">{course.description}</div>}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="actions">
        <Link className="button" to="/puzzles">
          {t("home.solvePuzzles")}
        </Link>
      </div>
    </>
  );
}

// Placement test after registration (CLAUDE.md 6.1): questionnaire → 3 puzzles → result.
export default function OnboardingPage() {
  const { t } = useTranslation();
  const { updateUser } = useAuth();
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);

  function apply(data) {
    setState(data);
    updateUser(data.user);
  }

  useEffect(() => {
    let active = true;
    api("/onboarding/")
      .then((data) => active && apply(data))
      .catch((err) => active && setError(err));
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!state) {
    return (
      <section>
        <FormErrors messages={error ? describeError(error, t).form : []} />
        {!error && <p className="muted">{t("common.loading")}</p>}
      </section>
    );
  }

  const test = state.test;
  let body;
  if (test?.status === "in_progress") body = <TestSteps test={test} />;
  else if (test?.status === "completed") body = <Result state={state} />;
  else if (state.can_start) body = <Questionnaire state={state} onState={apply} />;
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
      {body}
    </section>
  );
}
