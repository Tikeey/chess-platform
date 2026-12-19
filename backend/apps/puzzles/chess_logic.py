"""Authoritative chess checks with python-chess (CLAUDE.md 6.3). No database access."""
import chess


class PuzzleError(ValueError):
    """Invalid puzzle data. `code` is an API error code, `index` the bad move (if any)."""

    def __init__(self, code, index=None):
        super().__init__(code)
        self.code = code
        self.index = index


def parse_fen(fen):
    try:
        board = chess.Board(fen.strip())
    except ValueError:
        raise PuzzleError("invalid_fen") from None
    if not board.is_valid() or board.is_game_over():
        raise PuzzleError("invalid_fen")
    return board


def validate_puzzle(fen, moves):
    """Check a puzzle and return (normalized FEN, normalized UCI list).

    `moves` starts with the student's move and must end with one, so its length is odd.
    """
    board = parse_fen(fen)
    normalized_fen = board.fen()
    if not moves:
        raise PuzzleError("solution_empty")
    if len(moves) % 2 == 0:
        raise PuzzleError("solution_must_end_with_student_move")
    normalized = []
    for index, uci in enumerate(moves):
        try:
            move = board.parse_uci(uci.strip().lower())
        except ValueError:
            raise PuzzleError("illegal_solution_move", index) from None
        normalized.append(move.uci())
        board.push(move)
        if board.is_game_over() and index != len(moves) - 1:
            raise PuzzleError("solution_continues_after_game_end", index)
    return normalized_fen, normalized


def from_lichess(fen, moves):
    """Convert a Lichess puzzle: its first move is the opponent's, so play it first."""
    board = parse_fen(fen)
    try:
        board.push_uci(moves[0])
    except (ValueError, IndexError):
        raise PuzzleError("illegal_solution_move", 0) from None
    return validate_puzzle(board.fen(), moves[1:])


def board_at(task, ply):
    """The board after the first `ply` solution moves."""
    board = chess.Board(task.position_fen)
    for uci in task.solution[:ply]:
        board.push_uci(uci)
    return board


def solution_steps(task):
    """The whole solution move by move: [{"uci", "san", "fen"}], fen = after the move."""
    board = chess.Board(task.position_fen)
    steps = []
    for uci in task.solution:
        move = chess.Move.from_uci(uci)
        san = board.san(move)
        board.push(move)
        steps.append({"uci": uci, "san": san, "fen": board.fen()})
    return steps


def check_move(board, expected_uci, uci):
    """Return the played chess.Move and whether it is correct.

    Raises PuzzleError("illegal_move") for an illegal or malformed move.
    Any move that gives checkmate counts as correct, even if the stored line differs.
    """
    try:
        move = board.parse_uci(uci.strip().lower())
    except ValueError:
        raise PuzzleError("illegal_move") from None
    if move == chess.Move.from_uci(expected_uci):
        return move, True
    board.push(move)
    mates = board.is_checkmate()
    board.pop()
    return move, mates
