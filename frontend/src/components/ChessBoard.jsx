import { Chess } from "chess.js";
import { useMemo, useState } from "react";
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
    <div className="board">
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
        <div className="promotion" role="dialog" aria-label={t("board.promoteTo")}>
          <p>{t("board.promoteTo")}</p>
          <div className="row-actions">
            {PROMOTION_PIECES.map((piece) => (
              <button
                key={piece}
                type="button"
                className="button small"
                onClick={() => {
                  setPromotion(null);
                  onMove(`${promotion.from}${promotion.to}${piece}`);
                }}
              >
                {t(`board.pieces.${piece}`)}
              </button>
            ))}
            <button type="button" className="button small ghost" onClick={() => setPromotion(null)}>
              {t("common.cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
