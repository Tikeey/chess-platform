import { Chess } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Chessboard } from "react-chessboard";

const PROMOTION_PIECES = ["q", "r", "b", "n"];
const LAST_MOVE = { background: "rgba(255, 210, 60, 0.45)" };
const SELECTED = { background: "rgba(31, 111, 67, 0.45)" };
const TARGET = {
  background: "radial-gradient(circle, rgba(0, 0, 0, 0.22) 22%, transparent 24%)",
};

// Board with drag-and-drop and click-to-move. chess.js only helps the UX
// (legal-move hints, promotion); the server is the authority (CLAUDE.md 6.3).
// Without `onMove` the board is read-only.
export default function ChessBoard({ fen, orientation = "white", onMove, lastMove, disabled }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(null);
  const [promotion, setPromotion] = useState(null);
  const rootRef = useRef(null);
  const dialogRef = useRef(null);
  const returnFocus = useRef(null);

  // Focus goes back to where it was, or to the board after a mouse or touch move.
  function closePromotion() {
    setPromotion(null);
    const back = returnFocus.current;
    (back?.isConnected && back !== document.body ? back : rootRef.current)?.focus({ preventScroll: true });
  }

  useEffect(() => setPromotion(null), [fen]);

  useEffect(() => {
    if (!promotion) return undefined;
    dialogRef.current.querySelector("button").focus({ preventScroll: true });
    const onKey = (event) => {
      if (event.key === "Escape") closePromotion(); // nothing is sent
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      const buttons = [...dialogRef.current.querySelectorAll("button")];
      const next = buttons.indexOf(document.activeElement) + step;
      buttons[(next + buttons.length) % buttons.length].focus();
      event.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [promotion]);

  const game = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return null;
    }
  }, [fen]);

  const interactive = Boolean(onMove && game && !disabled && !promotion);
  const turn = game?.turn();

  function legalMoves(from, to) {
    return game.moves({ square: from, verbose: true }).filter((move) => !to || move.to === to);
  }

  function tryMove(from, to) {
    const moves = legalMoves(from, to);
    if (moves.length === 0) return false;
    setSelected(null);
    if (moves.some((move) => move.promotion)) {
      returnFocus.current = document.activeElement;
      setPromotion({ from, to });
      return false;
    }
    onMove(`${from}${to}`);
    return true;
  }

  function handleSquareClick({ piece, square }) {
    if (!interactive) return;
    if (selected && selected !== square && tryMove(selected, square)) return;
    if (promotion) return;
    const own = piece && piece.pieceType[0] === turn;
    setSelected(own && selected !== square ? square : null);
  }

  const squareStyles = {};
  if (lastMove) {
    squareStyles[lastMove.slice(0, 2)] = LAST_MOVE;
    squareStyles[lastMove.slice(2, 4)] = LAST_MOVE;
  }
  if (selected && interactive) {
    squareStyles[selected] = SELECTED;
    for (const move of legalMoves(selected)) squareStyles[move.to] = TARGET;
  }

  return (
    <div className="board" ref={rootRef} tabIndex={-1}>
      <Chessboard
        options={{
          position: fen,
          boardOrientation: orientation,
          allowDragging: interactive,
          allowDrawingArrows: true,
          squareStyles,
          canDragPiece: ({ piece }) => interactive && piece.pieceType[0] === turn,
          onPieceDrop: ({ sourceSquare, targetSquare }) =>
            interactive && targetSquare ? tryMove(sourceSquare, targetSquare) : false,
          onSquareClick: handleSquareClick,
        }}
      />
      {promotion && (
        <div ref={dialogRef} className="promotion" role="dialog" aria-label={t("board.promoteTo")}>
          <p>{t("board.promoteTo")}</p>
          <div className="row-actions">
            {PROMOTION_PIECES.map((piece) => (
              <button
                key={piece}
                type="button"
                className="button small"
                data-piece={piece}
                onClick={() => {
                  closePromotion();
                  onMove(`${promotion.from}${promotion.to}${piece}`);
                }}
              >
                {t(`board.pieces.${piece}`)}
              </button>
            ))}
            <button type="button" className="button small ghost" onClick={closePromotion}>
              {t("common.cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
