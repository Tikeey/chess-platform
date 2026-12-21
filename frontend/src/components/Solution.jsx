import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

const STEP_MS = 900;

// The solution move by move. The page draws the board: `onShow(fen, lastMove)` is called
// for every position; it plays by itself once, then the buttons take over.
export default function Solution({ startFen, steps, onShow }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0); // how many moves are played
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    onShow(index ? steps[index - 1].fen : startFen, index ? steps[index - 1].uci : null);
  }, [index, steps, startFen, onShow]);

  useEffect(() => {
    if (!playing) return undefined;
    if (index >= steps.length) {
      setPlaying(false);
      return undefined;
    }
    const timer = setTimeout(() => setIndex(index + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, index, steps.length]);

  function go(next) {
    setPlaying(false);
    setIndex(next);
  }

  return (
    <div className="solution">
      <strong>{t("puzzles.solution")}</strong>
      <div className="solution-moves">
        {steps.map((step, position) => (
          <button
            key={position}
            type="button"
            className={`chip${index === position + 1 ? " active" : ""}`}
            aria-current={index === position + 1 ? "step" : undefined}
            onClick={() => go(position + 1)}
          >
            {step.san}
          </button>
        ))}
      </div>
      <div className="row-actions">
        <button type="button" className="button small ghost" disabled={index === 0} onClick={() => go(index - 1)}>
          ← {t("puzzles.stepBack")}
        </button>
        <button
          type="button"
          className="button small ghost"
          disabled={index === steps.length}
          onClick={() => go(index + 1)}
        >
          {t("puzzles.stepForward")} →
        </button>
      </div>
    </div>
  );
}
